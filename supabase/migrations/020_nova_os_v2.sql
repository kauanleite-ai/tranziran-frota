BEGIN;

-- ============================================================
-- TRZ FROTA V2
-- M3 - NOVA ORDEM DE SERVICO V2
-- ============================================================


-- ============================================================
-- 1. NOVOS CAMPOS DA OS
-- ============================================================

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS tipo_os TEXT
        NOT NULL
        DEFAULT 'corretiva';

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS execucao_tipo TEXT
        NOT NULL
        DEFAULT 'interna';

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS origem_os_id UUID
        REFERENCES manutencao_origens_os(id)
        ON DELETE SET NULL;

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS area_id UUID
        REFERENCES manutencao_areas(id)
        ON DELETE SET NULL;

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS retorno_previsto TIMESTAMPTZ;

ALTER TABLE ordens_trabalho
    ADD COLUMN IF NOT EXISTS prestador_externo TEXT;


-- ============================================================
-- 2. CONSTRAINT - TIPO DE OS
-- ============================================================

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname =
            'ordens_trabalho_tipo_os_check'
    )
    THEN

        ALTER TABLE ordens_trabalho

        ADD CONSTRAINT
            ordens_trabalho_tipo_os_check

        CHECK (
            tipo_os IN (
                'corretiva',
                'preventiva',
                'inspecao',
                'campanha',
                'socorro'
            )
        );

    END IF;

END
$$;


-- ============================================================
-- 3. CONSTRAINT - EXECUCAO
-- ============================================================

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname =
            'ordens_trabalho_execucao_tipo_check'
    )
    THEN

        ALTER TABLE ordens_trabalho

        ADD CONSTRAINT
            ordens_trabalho_execucao_tipo_check

        CHECK (
            execucao_tipo IN (
                'interna',
                'externa'
            )
        );

    END IF;

END
$$;


-- ============================================================
-- 4. INDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS
    ordens_trabalho_tipo_os_idx
ON ordens_trabalho (
    tipo_os
);

CREATE INDEX IF NOT EXISTS
    ordens_trabalho_area_idx
ON ordens_trabalho (
    area_id
);

CREATE INDEX IF NOT EXISTS
    ordens_trabalho_origem_os_idx
ON ordens_trabalho (
    origem_os_id
);

CREATE INDEX IF NOT EXISTS
    ordens_trabalho_execucao_idx
ON ordens_trabalho (
    execucao_tipo
);


-- ============================================================
-- 5. VINCULAR OS ANTIGAS A ORIGENS EXISTENTES
-- ============================================================

UPDATE ordens_trabalho os

SET origem_os_id =
    origem.id

FROM manutencao_origens_os origem

WHERE os.origem_os_id IS NULL

  AND origem.codigo =
      os.origem_tipo;


-- ============================================================
-- 6. RPC - CRIACAO ATOMICA DA OS
--
-- Tudo ocorre em uma unica transacao:
--
-- OS
--   + item 1
--   + item 2
--   + item N
--
-- Se qualquer item falhar, nada e criado.
-- ============================================================

CREATE OR REPLACE FUNCTION criar_os_manutencao_v2(
    p_veiculo_id UUID,
    p_tipo_os TEXT,
    p_execucao_tipo TEXT,
    p_origem_os_id UUID,
    p_area_id UUID,
    p_prioridade TEXT,
    p_km_abertura INTEGER,
    p_prazo_em TIMESTAMPTZ,
    p_retorno_previsto TIMESTAMPTZ,
    p_responsavel_id UUID,
    p_prestador_externo TEXT,
    p_bloqueia_veiculo BOOLEAN,
    p_itens JSONB
)
RETURNS TABLE (
    id UUID,
    numero BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;

    v_modulo_id UUID;
    v_setor_id UUID;

    v_origem_codigo TEXT;

    v_item JSONB;

    v_grupo_id UUID;
    v_defeito_id UUID;

    v_grupo_nome TEXT;
    v_defeito_nome TEXT;

    v_primeiro_grupo TEXT;
    v_primeiro_defeito TEXT;

    v_defeito_impeditivo BOOLEAN;

    v_tem_impeditivo BOOLEAN :=
        FALSE;

    v_quantidade_itens INTEGER;

    v_titulo TEXT;

    v_os_id UUID;
    v_os_numero BIGINT;

    v_ordem INTEGER :=
        0;
BEGIN

    -- ========================================================
    -- USUARIO
    -- ========================================================

    v_user_id :=
        auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    -- ========================================================
    -- MODULO
    -- ========================================================

    SELECT
        m.id,
        m.setor_id
    INTO
        v_modulo_id,
        v_setor_id

    FROM modulos m

    WHERE m.codigo =
        'manutencao_cavalos'

      AND m.ativo =
        TRUE

    LIMIT 1;


    IF v_modulo_id IS NULL THEN
        RAISE EXCEPTION
            'Modulo de manutencao nao encontrado.';
    END IF;


    -- ========================================================
    -- PERMISSAO
    -- ========================================================

    IF NOT (
        get_user_perfil() =
            'admin'

        OR usuario_pode_modulo_id(
            v_modulo_id,
            'criar'
        )
    )
    THEN
        RAISE EXCEPTION
            'Sem permissao para criar Ordem de Servico.';
    END IF;


    -- ========================================================
    -- VEICULO
    -- ========================================================

    IF NOT EXISTS (
        SELECT 1

        FROM veiculos v

        WHERE v.id =
            p_veiculo_id

          AND v.status =
            'ativo'
    )
    THEN
        RAISE EXCEPTION
            'Veiculo nao encontrado ou inativo.';
    END IF;


    -- ========================================================
    -- TIPO DA OS
    -- ========================================================

    IF p_tipo_os NOT IN (
        'corretiva',
        'preventiva',
        'inspecao',
        'campanha',
        'socorro'
    )
    THEN
        RAISE EXCEPTION
            'Tipo de OS invalido.';
    END IF;


    -- ========================================================
    -- EXECUCAO
    -- ========================================================

    IF p_execucao_tipo NOT IN (
        'interna',
        'externa'
    )
    THEN
        RAISE EXCEPTION
            'Tipo de execucao invalido.';
    END IF;


    IF
        p_execucao_tipo =
            'externa'

        AND NULLIF(
            TRIM(
                COALESCE(
                    p_prestador_externo,
                    ''
                )
            ),
            ''
        ) IS NULL
    THEN
        RAISE EXCEPTION
            'Informe o prestador do servico externo.';
    END IF;


    -- ========================================================
    -- PRIORIDADE
    -- ========================================================

    IF p_prioridade NOT IN (
        'baixa',
        'media',
        'alta',
        'critica'
    )
    THEN
        RAISE EXCEPTION
            'Prioridade invalida.';
    END IF;


    -- ========================================================
    -- ORIGEM
    -- ========================================================

    SELECT
        origem.codigo
    INTO
        v_origem_codigo

    FROM manutencao_origens_os origem

    WHERE origem.id =
        p_origem_os_id

      AND origem.ativo =
        TRUE;


    IF v_origem_codigo IS NULL THEN
        RAISE EXCEPTION
            'Origem da OS invalida.';
    END IF;


    -- ========================================================
    -- AREA
    -- ========================================================

    IF
        p_area_id IS NOT NULL

        AND NOT EXISTS (
            SELECT 1

            FROM manutencao_areas area

            WHERE area.id =
                p_area_id

              AND area.ativo =
                TRUE
        )
    THEN
        RAISE EXCEPTION
            'Area de manutencao invalida.';
    END IF;


    -- ========================================================
    -- RESPONSAVEL
    -- ========================================================

    IF
        p_responsavel_id IS NOT NULL

        AND NOT EXISTS (
            SELECT 1

            FROM usuarios_perfis up

            WHERE up.user_id =
                p_responsavel_id

              AND up.ativo =
                TRUE
        )
    THEN
        RAISE EXCEPTION
            'Responsavel invalido.';
    END IF;


    -- ========================================================
    -- ITENS
    -- ========================================================

    IF
        p_itens IS NULL

        OR jsonb_typeof(
            p_itens
        ) <> 'array'
    THEN
        RAISE EXCEPTION
            'Itens da OS invalidos.';
    END IF;


    v_quantidade_itens :=
        jsonb_array_length(
            p_itens
        );


    IF v_quantidade_itens < 1 THEN
        RAISE EXCEPTION
            'Adicione pelo menos um item a OS.';
    END IF;


    IF v_quantidade_itens > 30 THEN
        RAISE EXCEPTION
            'Quantidade maxima de itens por OS excedida.';
    END IF;


    -- ========================================================
    -- VALIDAR TODOS OS ITENS ANTES DE CRIAR A OS
    -- ========================================================

    v_ordem :=
        0;


    FOR v_item IN
        SELECT value

        FROM jsonb_array_elements(
            p_itens
        )
    LOOP

        v_ordem :=
            v_ordem + 1;


        BEGIN

            v_grupo_id :=
                NULLIF(
                    v_item ->> 'grupo_id',
                    ''
                )::UUID;

            v_defeito_id :=
                NULLIF(
                    v_item ->> 'defeito_id',
                    ''
                )::UUID;

        EXCEPTION
            WHEN invalid_text_representation
            THEN

                RAISE EXCEPTION
                    'Item % possui identificador invalido.',
                    v_ordem;

        END;


        IF
            v_grupo_id IS NULL

            OR v_defeito_id IS NULL
        THEN
            RAISE EXCEPTION
                'Item % incompleto.',
                v_ordem;
        END IF;


        SELECT
            grupo.nome,
            defeito.nome,
            defeito.impeditivo

        INTO
            v_grupo_nome,
            v_defeito_nome,
            v_defeito_impeditivo

        FROM manutencao_grupos grupo

        JOIN manutencao_defeitos defeito
          ON defeito.grupo_id =
             grupo.id

        WHERE grupo.id =
            v_grupo_id

          AND grupo.ativo =
            TRUE

          AND defeito.id =
            v_defeito_id

          AND defeito.ativo =
            TRUE;


        IF v_grupo_nome IS NULL THEN
            RAISE EXCEPTION
                'Grupo ou defeito invalido no item %.',
                v_ordem;
        END IF;


        IF v_ordem = 1 THEN

            v_primeiro_grupo :=
                v_grupo_nome;

            v_primeiro_defeito :=
                v_defeito_nome;

        END IF;


        IF
            COALESCE(
                v_defeito_impeditivo,
                FALSE
            )
        THEN
            v_tem_impeditivo :=
                TRUE;
        END IF;

    END LOOP;


    -- ========================================================
    -- TITULO AUTOMATICO
    -- ========================================================

    v_titulo :=
        v_primeiro_grupo
        || ' - '
        || v_primeiro_defeito;


    IF v_quantidade_itens > 1 THEN

        v_titulo :=
            v_titulo
            || ' + '
            || (
                v_quantidade_itens - 1
            )::TEXT
            || CASE
                WHEN
                    v_quantidade_itens - 1 =
                    1
                THEN ' item'
                ELSE ' itens'
               END;

    END IF;


    -- ========================================================
    -- CRIAR OS
    -- ========================================================

    INSERT INTO ordens_trabalho (
        veiculo_id,
        setor_id,
        modulo_id,

        origem_tipo,
        origem_os_id,

        tipo_os,
        execucao_tipo,

        titulo,

        prioridade,

        status,

        bloqueia_veiculo,

        km_abertura,

        prazo_em,
        retorno_previsto,

        responsavel_id,

        prestador_externo,

        aberta_por,

        metadata
    )
    VALUES (
        p_veiculo_id,
        v_setor_id,
        v_modulo_id,

        v_origem_codigo,
        p_origem_os_id,

        p_tipo_os,
        p_execucao_tipo,

        v_titulo,

        p_prioridade,

        'aberta',

        COALESCE(
            p_bloqueia_veiculo,
            FALSE
        )
        OR v_tem_impeditivo,

        p_km_abertura,

        p_prazo_em,
        p_retorno_previsto,

        p_responsavel_id,

        CASE
            WHEN p_execucao_tipo =
                'externa'
            THEN NULLIF(
                TRIM(
                    p_prestador_externo
                ),
                ''
            )
            ELSE NULL
        END,

        v_user_id,

        jsonb_build_object(
            'criado_por_fluxo',
            'nova_os_v2',

            'quantidade_itens',
            v_quantidade_itens,

            'possui_defeito_impeditivo',
            v_tem_impeditivo
        )
    )
    RETURNING
        ordens_trabalho.id,
        ordens_trabalho.numero

    INTO
        v_os_id,
        v_os_numero;


    -- ========================================================
    -- CRIAR ITENS
    -- ========================================================

    v_ordem :=
        0;


    FOR v_item IN
        SELECT value

        FROM jsonb_array_elements(
            p_itens
        )
    LOOP

        v_ordem :=
            v_ordem + 1;


        v_grupo_id :=
            (
                v_item ->>
                'grupo_id'
            )::UUID;


        v_defeito_id :=
            (
                v_item ->>
                'defeito_id'
            )::UUID;


        INSERT INTO ordem_servico_itens (
            ordem_id,
            grupo_id,
            defeito_id,
            observacao_abertura,
            ordem,
            criado_por
        )
        VALUES (
            v_os_id,
            v_grupo_id,
            v_defeito_id,

            NULLIF(
                TRIM(
                    COALESCE(
                        v_item ->>
                            'observacao',
                        ''
                    )
                ),
                ''
            ),

            v_ordem,

            v_user_id
        );

    END LOOP;


    RETURN QUERY

    SELECT
        v_os_id,
        v_os_numero;

END;
$$;


REVOKE ALL
ON FUNCTION criar_os_manutencao_v2(
    UUID,
    TEXT,
    TEXT,
    UUID,
    UUID,
    TEXT,
    INTEGER,
    TIMESTAMPTZ,
    TIMESTAMPTZ,
    UUID,
    TEXT,
    BOOLEAN,
    JSONB
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION criar_os_manutencao_v2(
    UUID,
    TEXT,
    TEXT,
    UUID,
    UUID,
    TEXT,
    INTEGER,
    TIMESTAMPTZ,
    TIMESTAMPTZ,
    UUID,
    TEXT,
    BOOLEAN,
    JSONB
)
TO authenticated;


COMMIT;