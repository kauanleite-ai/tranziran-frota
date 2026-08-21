BEGIN;

-- ============================================================
-- TRZ FROTA
-- P5.6-D10
--
-- CONFIGURACAO EXPLICITA DE PERFIS
--
-- PRINCIPIOS:
--
-- - nenhuma inferencia por tipo, marca ou modelo;
-- - somente admin altera perfil do veiculo;
-- - associacao fica auditada;
-- - troca de perfil invalida a base anterior;
-- - novo perfil exige novo checklist inicial;
-- - troca de perfil reconcilia rotinas preventivas;
-- - custodia aberta impede troca;
-- - checklist em andamento impede troca;
-- - historico concluido permanece intacto.
-- ============================================================


-- ============================================================
-- 1. HISTORICO DE PERFIL DO VEICULO
-- ============================================================

CREATE TABLE veiculo_checklist_perfil_historico (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    veiculo_id UUID
        NOT NULL
        REFERENCES veiculos(id)
        ON DELETE CASCADE,

    perfil_anterior_id UUID
        REFERENCES checklist_perfis(id)
        ON DELETE SET NULL,

    perfil_novo_id UUID
        REFERENCES checklist_perfis(id)
        ON DELETE SET NULL,

    motivo TEXT,

    alterado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    alterado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    CHECK (
        perfil_anterior_id IS DISTINCT FROM
        perfil_novo_id
    )
);


CREATE INDEX
    idx_veiculo_perfil_hist_veiculo

ON veiculo_checklist_perfil_historico(
    veiculo_id,
    alterado_em DESC
);


CREATE INDEX
    idx_veiculo_perfil_hist_data

ON veiculo_checklist_perfil_historico(
    alterado_em DESC
);


-- ============================================================
-- 2. RLS DO HISTORICO
-- ============================================================

ALTER TABLE
    veiculo_checklist_perfil_historico

ENABLE ROW LEVEL SECURITY;


CREATE POLICY
    veiculo_checklist_perfil_historico_admin_select

ON veiculo_checklist_perfil_historico

FOR SELECT

TO authenticated

USING (
    get_user_perfil() =
        'admin'
);


GRANT SELECT
ON veiculo_checklist_perfil_historico
TO authenticated;


REVOKE
    INSERT,
    UPDATE,
    DELETE

ON veiculo_checklist_perfil_historico

FROM authenticated;


-- ============================================================
-- 3. ATRIBUIR PERFIL EXPLICITO AO VEICULO
-- ============================================================

CREATE OR REPLACE FUNCTION
atribuir_perfil_checklist_veiculo(

    p_veiculo_id UUID,

    p_perfil_id UUID DEFAULT NULL,

    p_motivo TEXT DEFAULT NULL
)

RETURNS JSONB

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_usuario UUID;

    v_perfil_anterior_id UUID;

    v_perfil_novo_codigo TEXT;

    v_template_id UUID;

    v_controlador_id UUID;

    v_layout_mobile TEXT;

    v_contextos INTEGER;

    v_rotinas_sincronizadas INTEGER :=
        0;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    IF get_user_perfil() <>
        'admin'
    THEN

        RAISE EXCEPTION
            'Somente administrador pode alterar perfil de checklist.';

    END IF;


    -- --------------------------------------------------------
    -- VEICULO
    -- --------------------------------------------------------

    SELECT
        checklist_perfil_id

    INTO
        v_perfil_anterior_id

    FROM veiculos

    WHERE id =
        p_veiculo_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo nao encontrado.';

    END IF;


    IF
        v_perfil_anterior_id
            IS NOT DISTINCT FROM
        p_perfil_id
    THEN

        RETURN JSONB_BUILD_OBJECT(
            'alterado',
                FALSE,

            'veiculo_id',
                p_veiculo_id,

            'perfil_id',
                p_perfil_id
        );

    END IF;


    -- --------------------------------------------------------
    -- NAO ALTERAR PERFIL DURANTE CUSTODIA
    -- --------------------------------------------------------

    IF EXISTS (

        SELECT 1

        FROM ciclos_custodia

        WHERE veiculo_id =
            p_veiculo_id

          AND status =
            'aberto'

    ) THEN

        RAISE EXCEPTION
            'Nao e possivel alterar o perfil enquanto existir custodia aberta.';

    END IF;


    -- --------------------------------------------------------
    -- NAO ALTERAR PERFIL DURANTE CHECKLIST EM ANDAMENTO
    -- --------------------------------------------------------

    IF EXISTS (

        SELECT 1

        FROM checklists

        WHERE veiculo_id =
            p_veiculo_id

          AND status =
            'em_andamento'

    ) THEN

        RAISE EXCEPTION
            'Nao e possivel alterar o perfil com checklist em andamento.';

    END IF;


    -- --------------------------------------------------------
    -- VALIDAR PERFIL NOVO
    -- --------------------------------------------------------

    IF p_perfil_id IS NOT NULL THEN

        SELECT

            perfil.codigo,

            perfil.template_id,

            perfil.controlador_modulo_id,

            perfil.layout_mobile

        INTO

            v_perfil_novo_codigo,

            v_template_id,

            v_controlador_id,

            v_layout_mobile

        FROM checklist_perfis perfil

        JOIN checklist_templates template
          ON template.id =
                perfil.template_id

         AND template.ativo =
                TRUE

        JOIN checklist_template_versions versao
          ON versao.id =
                template.versao_atual_id

         AND versao.publicado =
                TRUE

        JOIN modulos controlador
          ON controlador.id =
                perfil.controlador_modulo_id

         AND controlador.ativo =
                TRUE

        WHERE perfil.id =
            p_perfil_id

          AND perfil.ativo =
            TRUE

          AND perfil.codigo IN (
                'cavalo',
                'carreta_p4',
                'veiculo_leve_gol',
                'veiculo_leve_fiorino'
              );


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'Perfil invalido, incompleto ou fora do nucleo operacional V2.';

        END IF;


        IF v_template_id IS NULL THEN

            RAISE EXCEPTION
                'Perfil sem template configurado.';

        END IF;


        IF v_controlador_id IS NULL THEN

            RAISE EXCEPTION
                'Perfil sem modulo controlador.';

        END IF;


        IF v_layout_mobile IS NULL THEN

            RAISE EXCEPTION
                'Perfil sem layout mobile.';

        END IF;


        SELECT
            COUNT(*)

        INTO
            v_contextos

        FROM checklist_perfil_contextos

        WHERE perfil_id =
            p_perfil_id

          AND ativo =
            TRUE

          AND natureza IN (
                'inicial',
                'periodico',
                'operacional'
              );


        IF v_contextos = 0 THEN

            RAISE EXCEPTION
                'Perfil nao possui contextos ativos configurados.';

        END IF;

    END IF;


    -- ========================================================
    -- DESATIVAR ROTINAS DO PERFIL ANTERIOR
    --
    -- Nunca apagamos historico.
    -- Apenas deixam de ser rotinas ativas do veiculo.
    -- ========================================================

    UPDATE rotinas_veiculo rotina_veiculo

    SET

        ativo =
            FALSE,

        atualizado_em =
            NOW()

    FROM rotinas_preventivas rotina

    WHERE rotina_veiculo.rotina_id =
            rotina.id

      AND rotina_veiculo.veiculo_id =
            p_veiculo_id

      AND rotina.checklist_perfil_id
            IS NOT NULL

      AND (
            p_perfil_id IS NULL

            OR rotina.checklist_perfil_id <>
                p_perfil_id
          );


    -- ========================================================
    -- ALTERAR PERFIL
    --
    -- A BASE DO PERFIL ANTIGO NAO VALE PARA O NOVO PERFIL.
    -- ========================================================

    UPDATE veiculos

    SET

        checklist_perfil_id =
            p_perfil_id,

        checklist_base_concluido =
            FALSE,

        data_checklist_base =
            NULL,

        data_proxima_auditoria =
            NULL

    WHERE id =
        p_veiculo_id;


    -- ========================================================
    -- SINCRONIZAR ROTINAS DO NOVO PERFIL
    --
    -- Sem inventar marco de data/KM.
    --
    -- O marco real sera criado no checklist inicial.
    -- ========================================================

    IF p_perfil_id IS NOT NULL THEN

        v_rotinas_sincronizadas :=
            sincronizar_rotinas_veiculo(
                p_veiculo_id,
                NULL,
                NULL
            );


        -- A funcao de sincronizacao preserva registros existentes.
        -- Se o veiculo ja utilizou este perfil no passado,
        -- reativamos somente as rotinas pertencentes ao perfil novo.

        UPDATE rotinas_veiculo rotina_veiculo

        SET

            ativo =
                TRUE,

            atualizado_em =
                NOW()

        FROM rotinas_preventivas rotina

        WHERE rotina_veiculo.rotina_id =
                rotina.id

          AND rotina_veiculo.veiculo_id =
                p_veiculo_id

          AND rotina.checklist_perfil_id =
                p_perfil_id

          AND rotina.ativo =
                TRUE;

    END IF;


    -- ========================================================
    -- AUDITORIA
    -- ========================================================

    INSERT INTO
        veiculo_checklist_perfil_historico (

            veiculo_id,

            perfil_anterior_id,

            perfil_novo_id,

            motivo,

            alterado_por
        )

    VALUES (

        p_veiculo_id,

        v_perfil_anterior_id,

        p_perfil_id,

        NULLIF(
            BTRIM(
                COALESCE(
                    p_motivo,
                    ''
                )
            ),
            ''
        ),

        v_usuario
    );


    RETURN JSONB_BUILD_OBJECT(

        'alterado',
            TRUE,

        'veiculo_id',
            p_veiculo_id,

        'perfil_anterior_id',
            v_perfil_anterior_id,

        'perfil_novo_id',
            p_perfil_id,

        'perfil_novo_codigo',
            v_perfil_novo_codigo,

        'base_invalidada',
            TRUE,

        'rotinas_sincronizadas',
            v_rotinas_sincronizadas
    );

END;

$$;


REVOKE ALL
ON FUNCTION atribuir_perfil_checklist_veiculo(
    UUID,
    UUID,
    TEXT
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION atribuir_perfil_checklist_veiculo(
    UUID,
    UUID,
    TEXT
)
TO authenticated;


-- ============================================================
-- 4. DIAGNOSTICO DOS 4 PERFIS PRINCIPAIS
-- ============================================================

CREATE OR REPLACE FUNCTION
diagnosticar_configuracao_perfis_checklist()

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_perfis JSONB;

    v_sem_perfil INTEGER;

    v_fora_nucleo INTEGER;

    v_ok INTEGER;

BEGIN

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    IF get_user_perfil() <>
        'admin'
    THEN

        RAISE EXCEPTION
            'Somente administrador pode acessar a configuracao de perfis.';

    END IF;


    WITH esperados (
        codigo,
        template_codigo,
        controlador_codigo,
        layout_mobile
    )
    AS (

        VALUES

        (
            'cavalo',
            'REG.047',
            'frota',
            'cavalo'
        ),

        (
            'carreta_p4',
            'REG.048',
            'manutencao_carretas',
            'carreta'
        ),

        (
            'veiculo_leve_gol',
            'REG.002',
            'abastecimento',
            'veiculo_leve'
        ),

        (
            'veiculo_leve_fiorino',
            'REG.003',
            'abastecimento',
            'utilitario'
        )

    )

    SELECT

        JSONB_AGG(

            JSONB_BUILD_OBJECT(

                'codigo',
                    esperado.codigo,

                'perfil_id',
                    perfil.id,

                'perfil_nome',
                    perfil.nome,

                'ativo',
                    COALESCE(
                        perfil.ativo,
                        FALSE
                    ),

                'intervalo_dias',
                    perfil.intervalo_dias,

                'exige_inicial',
                    perfil.exige_inicial,

                'permite_operacional',
                    perfil.permite_operacional,

                'template_id',
                    template.id,

                'template_codigo',
                    template.codigo_registro,

                'template_nome',
                    template.nome,

                'template_revisao',
                    template.revisao_documento,

                'template_esperado',
                    esperado.template_codigo,

                'versao_publicada',
                    COALESCE(
                        versao.publicado,
                        FALSE
                    ),

                'controlador_id',
                    controlador.id,

                'controlador_codigo',
                    controlador.codigo,

                'controlador_nome',
                    controlador.nome,

                'controlador_esperado',
                    esperado.controlador_codigo,

                'layout_mobile',
                    perfil.layout_mobile,

                'layout_esperado',
                    esperado.layout_mobile,

                'contextos_ativos',
                    (

                        SELECT COUNT(*)

                        FROM checklist_perfil_contextos regra

                        WHERE regra.perfil_id =
                                perfil.id

                          AND regra.ativo =
                                TRUE

                          AND regra.natureza IN (
                                'inicial',
                                'periodico',
                                'operacional'
                              )
                    ),

                'veiculos_ativos',
                    (

                        SELECT COUNT(*)

                        FROM veiculos veiculo

                        WHERE veiculo.checklist_perfil_id =
                                perfil.id

                          AND veiculo.status =
                                'ativo'
                    ),

                'ok',
                    COALESCE(

                        perfil.id IS NOT NULL

                        AND perfil.ativo =
                            TRUE

                        AND template.codigo_registro =
                            esperado.template_codigo

                        AND template.ativo =
                            TRUE

                        AND versao.publicado =
                            TRUE

                        AND controlador.codigo =
                            esperado.controlador_codigo

                        AND controlador.ativo =
                            TRUE

                        AND perfil.layout_mobile =
                            esperado.layout_mobile

                        AND (

                            SELECT COUNT(*)

                            FROM checklist_perfil_contextos regra

                            WHERE regra.perfil_id =
                                    perfil.id

                              AND regra.ativo =
                                    TRUE

                              AND regra.natureza IN (
                                    'inicial',
                                    'periodico',
                                    'operacional'
                                  )

                        ) > 0,

                        FALSE
                    )
            )

            ORDER BY
                esperado.codigo
        )

    INTO
        v_perfis

    FROM esperados esperado

    LEFT JOIN checklist_perfis perfil
      ON perfil.codigo =
            esperado.codigo

    LEFT JOIN checklist_templates template
      ON template.id =
            perfil.template_id

    LEFT JOIN checklist_template_versions versao
      ON versao.id =
            template.versao_atual_id

    LEFT JOIN modulos controlador
      ON controlador.id =
            perfil.controlador_modulo_id;


    SELECT
        COUNT(*)

    INTO
        v_sem_perfil

    FROM veiculos

    WHERE status =
        'ativo'

      AND checklist_perfil_id
            IS NULL;


    SELECT
        COUNT(*)

    INTO
        v_fora_nucleo

    FROM veiculos veiculo

    JOIN checklist_perfis perfil
      ON perfil.id =
            veiculo.checklist_perfil_id

    WHERE veiculo.status =
            'ativo'

      AND perfil.codigo NOT IN (
            'cavalo',
            'carreta_p4',
            'veiculo_leve_gol',
            'veiculo_leve_fiorino'
          );


    SELECT
        COUNT(*)

    INTO
        v_ok

    FROM JSONB_ARRAY_ELEMENTS(
        COALESCE(
            v_perfis,
            '[]'::JSONB
        )
    ) item

    WHERE COALESCE(
        (
            item ->> 'ok'
        )::BOOLEAN,
        FALSE
    ) =
        TRUE;


    RETURN JSONB_BUILD_OBJECT(

        'perfis',
            COALESCE(
                v_perfis,
                '[]'::JSONB
            ),

        'perfis_ok',
            v_ok,

        'total_perfis_nucleo',
            4,

        'estrutura_pronta',
            (
                v_ok = 4
            ),

        'veiculos_ativos_sem_perfil',
            COALESCE(
                v_sem_perfil,
                0
            ),

        'veiculos_ativos_perfil_fora_nucleo',
            COALESCE(
                v_fora_nucleo,
                0
            )
    );

END;

$$;


REVOKE ALL
ON FUNCTION diagnosticar_configuracao_perfis_checklist()
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION diagnosticar_configuracao_perfis_checklist()
TO authenticated;


COMMIT;