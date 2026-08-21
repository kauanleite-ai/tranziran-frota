BEGIN;


-- ============================================================
-- TRZ FROTA
-- MIGRATION 029
--
-- OS UNIVERSAL + TRATATIVA OPERACIONAL
--
-- Objetivos:
--
-- 1. eliminar trigger legado duplicado de histórico;
-- 2. preservar todos os registros históricos existentes;
-- 3. criar uma RPC única para tratativas;
-- 4. permitir que qualquer módulo trate suas próprias OS;
-- 5. registrar tratativa no histórico;
-- 6. alimentar o Registro de Vida;
-- 7. manter a OS como estrutura genérica.
-- ============================================================


-- ============================================================
-- 1. REMOVER APENAS O TRIGGER LEGADO DUPLICADO
--
-- A função antiga é preservada por segurança/rollback.
-- Nenhum histórico existente é apagado.
-- ============================================================

DROP TRIGGER IF EXISTS
    auto_ordem_trabalho_historico
ON ordens_trabalho;


-- O trigger atual da migration 018 permanece:
--
-- auto_historico_ordem_servico
--
-- Ele continuará registrando mudança de STATUS.
--
-- A RPC abaixo registra a TRATATIVA em registro separado.


-- ============================================================
-- 2. RPC UNIVERSAL DE TRATATIVA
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
AS $r2b$

DECLARE

    v_usuario UUID;

    v_os ordens_trabalho%ROWTYPE;

    v_tratativa TEXT;

    v_solucao TEXT;

BEGIN


    -- ========================================================
    -- USUARIO
    -- ========================================================

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuário não autenticado.';

    END IF;


    -- ========================================================
    -- VALIDAR ENTRADA
    -- ========================================================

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


    -- ========================================================
    -- BLOQUEAR E CARREGAR OS
    -- ========================================================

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


    -- ========================================================
    -- PERMISSAO
    -- ========================================================

    IF get_user_perfil() <> 'admin'
       AND NOT usuario_pode_modulo_id(
           v_os.modulo_id,
           'editar'
       )
    THEN

        RAISE EXCEPTION
            'Sem permissão para tratar esta Ordem de Serviço.';

    END IF;


    -- ========================================================
    -- ESTADOS FINAIS
    -- ========================================================

    IF v_os.status IN (
        'concluida',
        'cancelada'
    )
    THEN

        RAISE EXCEPTION
            'Esta Ordem de Serviço já está encerrada.';

    END IF;


    -- ========================================================
    -- ATUALIZAR OS
    -- ========================================================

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


    -- ========================================================
    -- HISTORICO DA TRATATIVA
    --
    -- Mudança de status continua sendo registrada pelo trigger.
    -- Esta linha representa a ação operacional realizada.
    -- ========================================================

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


    -- ========================================================
    -- REGISTRO DE VIDA
    -- ========================================================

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


    -- ========================================================
    -- RETORNO
    -- ========================================================

    RETURN QUERY

    SELECT
        p_ordem_id,
        p_status;

END

$r2b$;


-- ============================================================
-- 3. PERMISSAO DA RPC
-- ============================================================

REVOKE ALL

ON FUNCTION registrar_tratativa_os(
    UUID,
    TEXT,
    TEXT,
    TEXT
)

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION registrar_tratativa_os(
    UUID,
    TEXT,
    TEXT,
    TEXT
)

TO authenticated;


COMMIT;