BEGIN;

-- ============================================================
-- TRZ FROTA V2
-- MANUTENCAO M1
--
-- Na interface: OS = Ordem de Servico
-- No banco: ordens_trabalho permanece como motor generico.
-- ============================================================


-- ============================================================
-- 1. RLS - LEITURA DAS ORDENS
--
-- Perfil nao concede acesso operacional.
-- Acesso vem de usuario_modulos.
-- Admin continua com bypass global.
-- ============================================================

DROP POLICY IF EXISTS "ordens_trabalho_select"
    ON ordens_trabalho;

CREATE POLICY "ordens_trabalho_select"
ON ordens_trabalho
FOR SELECT
TO authenticated
USING (
    get_user_perfil() = 'admin'

    OR usuario_pode_modulo_id(
        modulo_id,
        'visualizar'
    )
);


-- ============================================================
-- 2. RLS - HISTORICO
-- ============================================================

DROP POLICY IF EXISTS "ordem_trabalho_historico_select"
    ON ordem_trabalho_historico;

CREATE POLICY "ordem_trabalho_historico_select"
ON ordem_trabalho_historico
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1

        FROM ordens_trabalho os

        WHERE os.id = ordem_id

          AND (
              get_user_perfil() = 'admin'

              OR usuario_pode_modulo_id(
                  os.modulo_id,
                  'visualizar'
              )
          )
    )
);


-- ============================================================
-- 3. HISTORICO + REGISTRO DE VIDA AUTOMATICOS
-- ============================================================

CREATE OR REPLACE FUNCTION registrar_historico_ordem_servico()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_usuario UUID;
BEGIN

    v_usuario := COALESCE(
        auth.uid(),
        NEW.concluida_por,
        NEW.responsavel_id,
        NEW.aberta_por
    );

    -- ========================================================
    -- ABERTURA
    -- ========================================================

    IF TG_OP = 'INSERT' THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            observacao,
            usuario_id,
            metadata
        )
        VALUES (
            NEW.id,
            NULL,
            NEW.status,
            'OS aberta.',
            v_usuario,
            jsonb_build_object(
                'origem_tipo',
                NEW.origem_tipo,
                'prioridade',
                NEW.prioridade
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
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            'ordem_servico_aberta',
            'OS #' || NEW.numero::TEXT || ' - ' || NEW.titulo,
            NEW.descricao,
            'ordem_servico',
            NEW.id,
            NEW.km_abertura,
            v_usuario,
            NOW(),
            jsonb_build_object(
                'numero',
                NEW.numero,
                'status',
                NEW.status,
                'prioridade',
                NEW.prioridade,
                'origem_tipo',
                NEW.origem_tipo
            )
        );

        RETURN NEW;
    END IF;


    -- ========================================================
    -- ALTERACAO DE STATUS
    -- ========================================================

    IF OLD.status IS DISTINCT FROM NEW.status THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            observacao,
            usuario_id,
            metadata
        )
        VALUES (
            NEW.id,
            OLD.status,
            NEW.status,
            'Status da OS alterado.',
            v_usuario,
            jsonb_build_object(
                'status_anterior',
                OLD.status,
                'status_novo',
                NEW.status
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
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            'ordem_servico_status',
            'OS #' || NEW.numero::TEXT || ' - status atualizado',
            NEW.titulo,
            'ordem_servico',
            NEW.id,
            NEW.km_abertura,
            v_usuario,
            NOW(),
            jsonb_build_object(
                'numero',
                NEW.numero,
                'status_anterior',
                OLD.status,
                'status_novo',
                NEW.status
            )
        );

    END IF;

    RETURN NEW;
END;
$$;


DROP TRIGGER IF EXISTS auto_historico_ordem_servico
    ON ordens_trabalho;

CREATE TRIGGER auto_historico_ordem_servico
AFTER INSERT OR UPDATE OF status
ON ordens_trabalho
FOR EACH ROW
EXECUTE FUNCTION registrar_historico_ordem_servico();


COMMIT;