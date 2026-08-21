BEGIN;

-- Periodicos e operacionais precisam registrar KM e agenda pela identidade do
-- checklist. A RPC permite ao proprio responsavel concluir esse marco, aplica
-- monotonicidade e grava historico idempotente.
CREATE OR REPLACE FUNCTION public.registrar_marco_checklist_continuo(
    p_checklist_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $marco_continuo$
DECLARE
    v_usuario_id UUID;
    v_veiculo_id UUID;
    v_km INTEGER;
    v_data TIMESTAMPTZ;
    v_tipo TEXT;
    v_status TEXT;
    v_responsavel_id UUID;
    v_checklist_perfil_id UUID;
    v_veiculo_perfil_id UUID;
    v_perfil_codigo TEXT;
    v_modulo_controlador_id UUID;
    v_intervalo_dias INTEGER;
    v_km_atual INTEGER;
    v_origem TEXT;
    v_data_proxima DATE;
BEGIN
    v_usuario_id := auth.uid();

    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;

    SELECT
        checklist.veiculo_id,
        checklist.km,
        COALESCE(
            checklist.data_conclusao,
            checklist.data_inicio,
            NOW()
        ),
        checklist.tipo::TEXT,
        checklist.status::TEXT,
        checklist.responsavel_id,
        checklist.checklist_perfil_id,
        veiculo.checklist_perfil_id,
        perfil.codigo,
        perfil.controlador_modulo_id,
        perfil.intervalo_dias
    INTO
        v_veiculo_id,
        v_km,
        v_data,
        v_tipo,
        v_status,
        v_responsavel_id,
        v_checklist_perfil_id,
        v_veiculo_perfil_id,
        v_perfil_codigo,
        v_modulo_controlador_id,
        v_intervalo_dias
    FROM checklists checklist
    JOIN veiculos veiculo
      ON veiculo.id = checklist.veiculo_id
    JOIN checklist_perfis perfil
      ON perfil.id = veiculo.checklist_perfil_id
     AND perfil.ativo = TRUE
    WHERE checklist.id = p_checklist_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Checklist ou perfil do veiculo nao encontrado.';
    END IF;

    IF v_status IS DISTINCT FROM 'concluido' THEN
        RAISE EXCEPTION
            'O checklist precisa estar concluido para registrar KM e agenda.';
    END IF;

    IF v_tipo NOT IN (
        'periodico',
        'operacional'
    ) THEN
        RAISE EXCEPTION
            'Somente checklist periodico/operacional utiliza este marco.';
    END IF;

    IF v_checklist_perfil_id IS DISTINCT FROM v_veiculo_perfil_id THEN
        RAISE EXCEPTION
            'O perfil do checklist nao corresponde ao perfil atual do veiculo.';
    END IF;

    IF
        v_responsavel_id IS DISTINCT FROM v_usuario_id
        AND NOT COALESCE(
            usuario_tem_modulo_id(
                v_modulo_controlador_id,
                'editar'
            ),
            FALSE
        )
    THEN
        RAISE EXCEPTION
            'Usuario sem permissao para registrar o marco deste checklist.';
    END IF;

    IF v_perfil_codigo = 'carreta_p4' THEN
        IF v_km IS NOT NULL THEN
            RAISE EXCEPTION
                'P4 nao possui hodometro proprio.';
        END IF;
    ELSIF v_km IS NULL THEN
        RAISE EXCEPTION
            'KM e obrigatorio para este perfil.';
    END IF;

    v_origem :=
        CASE v_tipo
            WHEN 'periodico'
                THEN 'checklist_periodico'
            ELSE 'checklist_operacional'
        END;

    IF EXISTS (
        SELECT 1
        FROM veiculo_km_historico historico
        WHERE historico.origem = v_origem
          AND historico.origem_id = p_checklist_id
    ) THEN
        SELECT veiculo.data_proxima_auditoria
        INTO v_data_proxima
        FROM veiculos veiculo
        WHERE veiculo.id = v_veiculo_id;

        RETURN JSONB_BUILD_OBJECT(
            'alterado', FALSE,
            'veiculo_id', v_veiculo_id,
            'km', v_km,
            'data_proxima_auditoria', v_data_proxima
        );
    END IF;

    IF v_km IS NOT NULL THEN
        SELECT veiculo.km_atual
        INTO v_km_atual
        FROM veiculos veiculo
        WHERE veiculo.id = v_veiculo_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Veiculo nao encontrado ao registrar KM.';
        END IF;

        IF
            v_km_atual IS NOT NULL
            AND v_km < v_km_atual
        THEN
            RAISE EXCEPTION
                'KM do checklist (%) e menor que o KM atual do veiculo (%).',
                v_km,
                v_km_atual;
        END IF;

        IF v_km_atual IS DISTINCT FROM v_km THEN
            UPDATE veiculos
            SET km_atual = v_km
            WHERE id = v_veiculo_id;
        END IF;

        INSERT INTO veiculo_km_historico (
            veiculo_id,
            km_anterior,
            km_novo,
            origem,
            origem_id,
            registrado_por,
            registrado_em
        )
        VALUES (
            v_veiculo_id,
            v_km_atual,
            v_km,
            v_origem,
            p_checklist_id,
            v_usuario_id,
            NOW()
        );
    END IF;

    IF v_tipo = 'periodico' THEN
        v_data_proxima :=
            v_data::DATE + v_intervalo_dias;

        UPDATE veiculos
        SET data_proxima_auditoria = v_data_proxima
        WHERE id = v_veiculo_id;
    ELSE
        SELECT veiculo.data_proxima_auditoria
        INTO v_data_proxima
        FROM veiculos veiculo
        WHERE veiculo.id = v_veiculo_id;
    END IF;

    RETURN JSONB_BUILD_OBJECT(
        'alterado', TRUE,
        'veiculo_id', v_veiculo_id,
        'km', v_km,
        'origem', v_origem,
        'data_proxima_auditoria', v_data_proxima
    );
END;
$marco_continuo$;

REVOKE ALL
ON FUNCTION public.registrar_marco_checklist_continuo(UUID)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.registrar_marco_checklist_continuo(UUID)
TO authenticated;

COMMIT;
