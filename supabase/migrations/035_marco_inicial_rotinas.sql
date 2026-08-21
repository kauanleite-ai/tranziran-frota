-- ============================================================
-- TRZ FROTA
-- MIGRATION 035
-- P5.6-D4-C
-- MARCO INICIAL DAS ROTINAS PREVENTIVAS
--
-- OBJETIVOS:
--
-- 1. Checklist inicial estabelece o primeiro marco confiavel
--    das rotinas do equipamento.
--
-- 2. O proprio responsavel pelo checklist pode estabelecer
--    esse marco sem precisar possuir permissao administrativa
--    de edicao de Frota/Manutencao.
--
-- 3. KM do checklist-base passa pelo historico formal.
--
-- 4. O marco e idempotente:
--    uma segunda chamada nao reinicia os relogios existentes.
--
-- 5. Rotina vencida continua NAO bloqueando equipamento.
--
-- ============================================================


CREATE OR REPLACE FUNCTION
    estabelecer_base_rotinas_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_veiculo_id UUID;

    v_km INTEGER;

    v_data TIMESTAMPTZ;

    v_tipo TEXT;

    v_status TEXT;

    v_responsavel_id UUID;

    v_checklist_perfil_id UUID;

    v_veiculo_perfil_id UUID;

    v_modulo_controlador_id UUID;

    v_intervalo_dias INTEGER;

    v_km_atual INTEGER;

    v_quantidade INTEGER :=
        0;

    v_rotina RECORD;

BEGIN

    -- ========================================================
    -- AUTENTICACAO
    -- ========================================================

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    -- ========================================================
    -- CARREGAR CHECKLIST + VEICULO
    -- ========================================================

    SELECT

        c.veiculo_id,

        c.km,

        COALESCE(
            c.data_conclusao,
            c.data_inicio,
            NOW()
        ),

        c.tipo::TEXT,

        c.status::TEXT,

        c.responsavel_id,

        c.checklist_perfil_id,

        v.checklist_perfil_id

    INTO

        v_veiculo_id,

        v_km,

        v_data,

        v_tipo,

        v_status,

        v_responsavel_id,

        v_checklist_perfil_id,

        v_veiculo_perfil_id

    FROM checklists c

    JOIN veiculos v
      ON v.id =
        c.veiculo_id

    WHERE c.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    -- ========================================================
    -- SOMENTE CHECKLIST FINALIZADO
    -- ========================================================

    IF v_status IS DISTINCT FROM
        'concluido'
    THEN

        RAISE EXCEPTION
            'O checklist precisa estar concluido para estabelecer o marco das rotinas.';

    END IF;


    -- ========================================================
    -- SOMENTE BASE / INICIAL
    -- ========================================================

    IF v_tipo NOT IN (
        'base',
        'inicial'
    ) THEN

        RAISE EXCEPTION
            'Somente checklist base/inicial pode estabelecer o marco das rotinas.';

    END IF;


    -- ========================================================
    -- PERFIL EXPLICITO
    -- ========================================================

    IF v_veiculo_perfil_id IS NULL THEN

        RAISE EXCEPTION
            'Veiculo sem perfil de checklist configurado.';

    END IF;


    IF
        v_checklist_perfil_id IS NOT NULL

        AND v_checklist_perfil_id
            IS DISTINCT FROM
            v_veiculo_perfil_id
    THEN

        RAISE EXCEPTION
            'O perfil do checklist nao corresponde ao perfil atual do veiculo.';

    END IF;


    SELECT

        cp.controlador_modulo_id,

        cp.intervalo_dias

    INTO

        v_modulo_controlador_id,

        v_intervalo_dias

    FROM checklist_perfis cp

    WHERE cp.id =
        v_veiculo_perfil_id

      AND cp.ativo =
        TRUE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Perfil de checklist nao encontrado ou inativo.';

    END IF;


    -- ========================================================
    -- AUTORIZACAO
    --
    -- O responsavel que acabou de concluir o checklist pode
    -- registrar o marco do proprio checklist.
    --
    -- Administrador/controlador com permissao de editar tambem
    -- pode reprocessar o marco de forma idempotente.
    -- ========================================================

    IF
        v_responsavel_id
            IS DISTINCT FROM
            auth.uid()

        AND NOT COALESCE(
            usuario_tem_modulo_id(
                v_modulo_controlador_id,
                'editar'
            ),
            FALSE
        )

    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para estabelecer o marco deste checklist.';

    END IF;


    -- ========================================================
    -- SINCRONIZAR ROTINAS DO PERFIL
    -- ========================================================

    PERFORM sincronizar_rotinas_veiculo(

        v_veiculo_id,

        v_data,

        v_km
    );


    -- ========================================================
    -- BASE IMUTAVEL
    --
    -- COALESCE impede que um novo processamento reinicie
    -- a periodicidade que ja possui base.
    -- ========================================================

    UPDATE rotinas_veiculo

    SET

        base_calculo_em =
            COALESCE(
                base_calculo_em,
                v_data
            ),

        base_calculo_km =
            COALESCE(
                base_calculo_km,
                v_km
            ),

        atualizado_em =
            NOW()

    WHERE veiculo_id =
        v_veiculo_id

      AND ativo =
        TRUE;


    -- ========================================================
    -- RECALCULAR PROXIMAS EXECUCOES
    -- ========================================================

    FOR v_rotina IN

        SELECT rv.id

        FROM rotinas_veiculo rv

        WHERE rv.veiculo_id =
            v_veiculo_id

          AND rv.ativo =
            TRUE

    LOOP

        PERFORM recalcular_rotina_veiculo(
            v_rotina.id
        );


        v_quantidade :=
            v_quantidade +
            1;

    END LOOP;


    -- ========================================================
    -- KM CONFIAVEL DO CHECKLIST-BASE
    --
    -- NAO chama atualizar_km_veiculo(), pois aquela funcao
    -- exige permissao operacional de edicao do modulo.
    --
    -- Aqui a autorizacao esta vinculada ao proprio checklist.
    -- ========================================================

    IF v_km IS NOT NULL THEN

        SELECT v.km_atual

        INTO v_km_atual

        FROM veiculos v

        WHERE v.id =
            v_veiculo_id

        FOR UPDATE;


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'Veiculo nao encontrado ao registrar KM.';

        END IF;


        IF
            v_km_atual IS NOT NULL

            AND v_km <
                v_km_atual
        THEN

            RAISE EXCEPTION
                'KM do checklist (%) e menor que o KM atual do veiculo (%).',
                v_km,
                v_km_atual;

        END IF;


        IF
            v_km_atual IS DISTINCT FROM
            v_km
        THEN

            UPDATE veiculos

            SET km_atual =
                v_km

            WHERE id =
                v_veiculo_id;

        END IF;


        -- ----------------------------------------------------
        -- HISTORICO IMUTAVEL
        --
        -- Um mesmo checklist gera no maximo um marco de KM.
        -- ----------------------------------------------------

        IF NOT EXISTS (

            SELECT 1

            FROM veiculo_km_historico h

            WHERE h.origem =
                'checklist_base'

              AND h.origem_id =
                p_checklist_id

        ) THEN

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

                'checklist_base',

                p_checklist_id,

                auth.uid(),

                NOW()
            );

        END IF;

    END IF;


    -- ========================================================
    -- MARCAR BASE DO VEICULO
    --
    -- Isso acontece SOMENTE depois que rotinas e KM foram
    -- processados dentro desta mesma transacao SQL.
    -- ========================================================

    UPDATE veiculos

    SET

        checklist_base_concluido =
            TRUE,

        data_checklist_base =
            COALESCE(
                data_checklist_base,
                v_data
            ),

        data_proxima_auditoria =
            CASE

                WHEN
                    v_intervalo_dias IS NOT NULL
                    AND v_intervalo_dias > 0

                THEN
                    v_data::DATE +
                    v_intervalo_dias

                ELSE
                    data_proxima_auditoria

            END

    WHERE id =
        v_veiculo_id;


    RETURN v_quantidade;

END;

$$;


REVOKE ALL
ON FUNCTION estabelecer_base_rotinas_checklist(
    UUID
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION estabelecer_base_rotinas_checklist(
    UUID
)
TO authenticated;


-- ============================================================
-- FIM P5.6-D4-C
-- ============================================================