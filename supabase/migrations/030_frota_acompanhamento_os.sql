BEGIN;


-- ============================================================
-- TRZ FROTA - MIGRATION 030
--
-- FROTA:
--   acompanhamento / cobranca
--
-- SETORES EXECUTORES:
--   tratativa tecnica / conclusao
--
-- Nenhum historico existente e apagado.
-- ============================================================


-- ============================================================
-- 1. REMOVER EVENTUAL GERADOR LEGADO OT
-- ============================================================

DO $cleanup$

DECLARE
    v_trigger RECORD;

BEGIN

    FOR v_trigger IN

        SELECT
            t.tgname

        FROM pg_trigger t

        JOIN pg_proc p
          ON p.oid = t.tgfoid

        JOIN pg_class c
          ON c.oid = t.tgrelid

        JOIN pg_namespace n
          ON n.oid = c.relnamespace

        WHERE n.nspname = 'public'
          AND c.relname = 'ordens_trabalho'
          AND p.proname = 'trg_ordem_trabalho_evento_vida'
          AND NOT t.tgisinternal

    LOOP

        EXECUTE format(
            'DROP TRIGGER IF EXISTS %I ON public.ordens_trabalho',
            v_trigger.tgname
        );

    END LOOP;

END

$cleanup$;


-- ============================================================
-- 2. TRATATIVA TECNICA
-- ============================================================

CREATE OR REPLACE FUNCTION
registrar_tratativa_os(
    p_ordem_id UUID,
    p_status TEXT,
    p_tratativa TEXT,
    p_solucao TEXT DEFAULT NULL
)
RETURNS TABLE (
    ordem_id UUID,
    status_atual TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $r2c$

DECLARE

    v_usuario UUID;

    v_os ordens_trabalho%ROWTYPE;

    v_modulo_codigo TEXT;

    v_tratativa TEXT;

    v_solucao TEXT;

BEGIN


    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN
        RAISE EXCEPTION
            'Usuário não autenticado.';
    END IF;


    v_tratativa :=
        NULLIF(
            BTRIM(
                COALESCE(
                    p_tratativa,
                    ''
                )
            ),
            ''
        );


    v_solucao :=
        NULLIF(
            BTRIM(
                COALESCE(
                    p_solucao,
                    ''
                )
            ),
            ''
        );


    IF v_tratativa IS NULL
       OR LENGTH(v_tratativa) < 3
    THEN

        RAISE EXCEPTION
            'Informe a tratativa realizada.';

    END IF;


    IF p_status NOT IN (
        'aberta',
        'triagem',
        'em_execucao',
        'aguardando_peca',
        'aguardando_terceiro',
        'aguardando_validacao',
        'concluida'
    )
    THEN

        RAISE EXCEPTION
            'Status inválido para tratativa.';

    END IF;


    IF p_status = 'concluida'
       AND (
           v_solucao IS NULL
           OR LENGTH(v_solucao) < 3
       )
    THEN

        RAISE EXCEPTION
            'Informe a solução antes de concluir a OS.';

    END IF;


    SELECT
        *

    INTO
        v_os

    FROM ordens_trabalho

    WHERE id =
        p_ordem_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Ordem de Serviço não encontrada.';

    END IF;


    SELECT
        m.codigo

    INTO
        v_modulo_codigo

    FROM modulos m

    WHERE m.id =
        v_os.modulo_id;


    -- Frota nao executa servico tecnico
    IF v_modulo_codigo = 'frota' THEN

        RAISE EXCEPTION
            'A Frota não executa tratativa técnica. Registre acompanhamento ou cobrança.';

    END IF;


    IF get_user_perfil() <> 'admin'
       AND NOT usuario_pode_modulo_id(
           v_os.modulo_id,
           'editar'
       )
    THEN

        RAISE EXCEPTION
            'Sem permissão para tratar esta Ordem de Serviço.';

    END IF;


    IF v_os.status IN (
        'concluida',
        'cancelada'
    )
    THEN

        RAISE EXCEPTION
            'Esta Ordem de Serviço já está encerrada.';

    END IF;


    UPDATE ordens_trabalho

    SET
        status =
            p_status,

        responsavel_id =
            COALESCE(
                responsavel_id,
                v_usuario
            ),

        data_inicio =
            CASE
                WHEN data_inicio IS NULL
                     AND p_status <> 'aberta'
                THEN NOW()
                ELSE data_inicio
            END,

        concluida_por =
            CASE
                WHEN p_status = 'concluida'
                THEN v_usuario
                ELSE concluida_por
            END,

        data_conclusao =
            CASE
                WHEN p_status = 'concluida'
                THEN NOW()
                ELSE data_conclusao
            END,

        observacao_final =
            CASE
                WHEN p_status = 'concluida'
                THEN v_solucao
                ELSE observacao_final
            END,

        atualizado_em =
            NOW()

    WHERE id =
        p_ordem_id;


    INSERT INTO ordem_trabalho_historico (
        ordem_id,
        status_anterior,
        status_novo,
        observacao,
        usuario_id,
        metadata
    )
    VALUES (
        p_ordem_id,
        v_os.status,
        p_status,
        v_tratativa,
        v_usuario,
        jsonb_build_object(
            'tipo',
            'tratativa',

            'solucao',
            v_solucao,

            'status_anterior',
            v_os.status,

            'status_novo',
            p_status
        )
    );


    INSERT INTO eventos_vida (
        veiculo_id,
        setor_id,
        modulo_id,
        tipo_evento,
        titulo,
        descricao,
        origem_tipo,
        origem_id,
        km,
        usuario_id,
        data_evento,
        metadata
    )
    VALUES (
        v_os.veiculo_id,
        v_os.setor_id,
        v_os.modulo_id,
        'ordem_servico_tratativa',
        'OS #' ||
            v_os.numero::TEXT ||
            ' - tratativa registrada',
        v_tratativa,
        'ordem_servico',
        v_os.id,
        v_os.km_abertura,
        v_usuario,
        NOW(),
        jsonb_build_object(
            'numero',
            v_os.numero,

            'status_anterior',
            v_os.status,

            'status_novo',
            p_status,

            'solucao',
            v_solucao
        )
    );


    RETURN QUERY
    SELECT
        p_ordem_id,
        p_status;

END

$r2c$;


-- ============================================================
-- 3. ACOMPANHAMENTO DA FROTA
-- ============================================================

CREATE OR REPLACE FUNCTION
registrar_acompanhamento_frota_os(
    p_ordem_id UUID,
    p_observacao TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $acomp$

DECLARE

    v_usuario UUID;

    v_os ordens_trabalho%ROWTYPE;

    v_modulo_codigo TEXT;

    v_observacao TEXT;

BEGIN


    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN
        RAISE EXCEPTION
            'Usuário não autenticado.';
    END IF;


    v_observacao :=
        NULLIF(
            BTRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        );


    IF v_observacao IS NULL
       OR LENGTH(v_observacao) < 3
    THEN

        RAISE EXCEPTION
            'Informe o acompanhamento realizado.';

    END IF;


    SELECT
        *

    INTO
        v_os

    FROM ordens_trabalho

    WHERE id =
        p_ordem_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Ordem de Serviço não encontrada.';

    END IF;


    SELECT
        m.codigo

    INTO
        v_modulo_codigo

    FROM modulos m

    WHERE m.id =
        v_os.modulo_id;


    IF v_modulo_codigo <> 'frota' THEN

        RAISE EXCEPTION
            'Acompanhamento da Frota só pode ser registrado em OS do módulo Frota.';

    END IF;


    IF get_user_perfil() <> 'admin'
       AND NOT usuario_pode_modulo_id(
           v_os.modulo_id,
           'editar'
       )
    THEN

        RAISE EXCEPTION
            'Sem permissão para acompanhar esta Ordem de Serviço.';

    END IF;


    IF v_os.status IN (
        'concluida',
        'cancelada'
    )
    THEN

        RAISE EXCEPTION
            'Esta Ordem de Serviço já está encerrada.';

    END IF;


    INSERT INTO ordem_trabalho_historico (
        ordem_id,
        status_anterior,
        status_novo,
        observacao,
        usuario_id,
        metadata
    )
    VALUES (
        v_os.id,
        v_os.status,
        v_os.status,
        v_observacao,
        v_usuario,
        jsonb_build_object(
            'tipo',
            'acompanhamento_frota',

            'acao',
            'cobranca_acompanhamento'
        )
    );


    INSERT INTO eventos_vida (
        veiculo_id,
        setor_id,
        modulo_id,
        tipo_evento,
        titulo,
        descricao,
        origem_tipo,
        origem_id,
        km,
        usuario_id,
        data_evento,
        metadata
    )
    VALUES (
        v_os.veiculo_id,
        v_os.setor_id,
        v_os.modulo_id,
        'ordem_servico_acompanhamento',
        'OS #' ||
            v_os.numero::TEXT ||
            ' - acompanhamento da Frota',
        v_observacao,
        'ordem_servico',
        v_os.id,
        v_os.km_abertura,
        v_usuario,
        NOW(),
        jsonb_build_object(
            'numero',
            v_os.numero,

            'status',
            v_os.status,

            'tipo',
            'acompanhamento_frota'
        )
    );


    RETURN TRUE;

END

$acomp$;


REVOKE ALL
ON FUNCTION registrar_acompanhamento_frota_os(
    UUID,
    TEXT
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION registrar_acompanhamento_frota_os(
    UUID,
    TEXT
)
TO authenticated;


COMMIT;