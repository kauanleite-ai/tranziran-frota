BEGIN;


-- ============================================================
-- TRZ FROTA
-- MIGRATION 027
--
-- REPOSICIONAMENTO OPERACIONAL - RASTREAMENTO
--
-- OBJETIVOS:
--
-- 1. criar setor Rastreamento;
-- 2. criar modulo Rastreamento;
-- 3. preservar todas as OS historicas;
-- 4. alterar somente o roteamento FUTURO das NCs
--    de Rastreamento / Telemetria;
-- 5. retirar essas NCs do modulo Frota;
-- 6. manter Equipamentos Obrigatorios em Frota;
-- 7. nao apagar nenhum dado existente.
-- ============================================================


DO $r1c$

DECLARE

    v_setor_rastreamento
        UUID;

    v_modulo_rastreamento
        UUID;

    v_modulo_frota
        UUID;

    v_regras_antes
        INTEGER;

    v_regras_atualizadas
        INTEGER;

    v_regras_restantes_frota
        INTEGER;

    v_regras_destino
        INTEGER;

BEGIN


    -- ========================================================
    -- 1. SETOR RASTREAMENTO
    -- ========================================================

    UPDATE setores

    SET
        nome =
            'Rastreamento',

        descricao =
            'Acompanhamento de rastreadores, telemetria, câmeras, sensores e dispositivos embarcados.',

        ordem =
            25,

        ativo =
            TRUE

    WHERE codigo =
        'rastreamento'

    RETURNING id
    INTO
        v_setor_rastreamento;


    IF v_setor_rastreamento IS NULL THEN

        INSERT INTO setores (
            codigo,
            nome,
            descricao,
            ordem,
            ativo
        )
        VALUES (
            'rastreamento',
            'Rastreamento',
            'Acompanhamento de rastreadores, telemetria, câmeras, sensores e dispositivos embarcados.',
            25,
            TRUE
        )
        RETURNING id
        INTO
            v_setor_rastreamento;

    END IF;


    IF v_setor_rastreamento IS NULL THEN

        RAISE EXCEPTION
            'R1-C: nao foi possivel criar ou localizar o setor Rastreamento.';

    END IF;



    -- ========================================================
    -- 2. MODULO RASTREAMENTO
    -- ========================================================

    UPDATE modulos

    SET
        nome =
            'Rastreamento',

        descricao =
            'Pendências, tratativas e histórico dos dispositivos embarcados.',

        setor_id =
            v_setor_rastreamento,

        rota_base =
            '/rastreamento',

        icone =
            'Search',

        possui_mobile =
            FALSE,

        rota_mobile =
            NULL,

        ordem =
            35,

        ativo =
            TRUE

    WHERE codigo =
        'rastreamento'

    RETURNING id
    INTO
        v_modulo_rastreamento;


    IF v_modulo_rastreamento IS NULL THEN

        INSERT INTO modulos (
            codigo,
            nome,
            descricao,
            setor_id,
            rota_base,
            icone,
            possui_mobile,
            rota_mobile,
            ordem,
            ativo
        )
        VALUES (
            'rastreamento',
            'Rastreamento',
            'Pendências, tratativas e histórico dos dispositivos embarcados.',
            v_setor_rastreamento,
            '/rastreamento',
            'Search',
            FALSE,
            NULL,
            35,
            TRUE
        )
        RETURNING id
        INTO
            v_modulo_rastreamento;

    END IF;


    IF v_modulo_rastreamento IS NULL THEN

        RAISE EXCEPTION
            'R1-C: nao foi possivel criar ou localizar o modulo Rastreamento.';

    END IF;



    -- ========================================================
    -- 3. LOCALIZAR FROTA
    -- ========================================================

    SELECT
        id

    INTO
        v_modulo_frota

    FROM modulos

    WHERE codigo =
        'frota'

      AND ativo =
        TRUE;


    IF v_modulo_frota IS NULL THEN

        RAISE EXCEPTION
            'R1-C: modulo Frota ativo nao encontrado.';

    END IF;



    -- ========================================================
    -- 4. CONTAR REGRAS ATUAIS
    --
    -- Somente:
    --
    -- Rastreamento
    -- Telemetria
    --
    -- que atualmente estejam indo para Frota.
    --
    -- Equipamentos obrigatorios NAO entram aqui.
    -- ========================================================

    SELECT
        COUNT(
            DISTINCT regra.id
        )

    INTO
        v_regras_antes

    FROM regras_roteamento regra

    WHERE
        regra.modulo_id =
            v_modulo_frota

      AND regra.ativo =
            TRUE

      AND regra.resposta_gatilho =
            'nao_ok'::resposta_item

      AND EXISTS (

          SELECT
              1

          FROM checklist_item_defeitos vinculo

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                vinculo.defeito_id

          JOIN manutencao_grupos grupo
            ON grupo.id =
                defeito.grupo_id

          WHERE
              vinculo.item_id =
                  regra.item_id

            AND (

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%rastreamento%'

                OR

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%telemetria%'
            )
      );


    IF v_regras_antes = 0 THEN

        RAISE EXCEPTION
            'R1-C: nenhuma regra ativa de Rastreamento/Telemetria atualmente direcionada para Frota foi encontrada. Alteracao cancelada para evitar roteamento incorreto.';

    END IF;



    -- ========================================================
    -- 5. ALTERAR DESTINO
    --
    -- IMPORTANTE:
    --
    -- Estamos alterando regras_roteamento.
    --
    -- NAO estamos alterando:
    --
    -- ordens_trabalho antigas;
    -- eventos_vida antigos;
    -- checklists antigos;
    -- notificacoes antigas.
    -- ========================================================

    UPDATE regras_roteamento regra

    SET
        modulo_id =
            v_modulo_rastreamento,

        setor_id =
            v_setor_rastreamento,

        enviar_email =
            TRUE,

        atualizado_em =
            NOW()

    WHERE
        regra.modulo_id =
            v_modulo_frota

      AND regra.ativo =
            TRUE

      AND regra.resposta_gatilho =
            'nao_ok'::resposta_item

      AND EXISTS (

          SELECT
              1

          FROM checklist_item_defeitos vinculo

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                vinculo.defeito_id

          JOIN manutencao_grupos grupo
            ON grupo.id =
                defeito.grupo_id

          WHERE
              vinculo.item_id =
                  regra.item_id

            AND (

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%rastreamento%'

                OR

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%telemetria%'
            )
      );


    GET DIAGNOSTICS
        v_regras_atualizadas =
            ROW_COUNT;


    IF v_regras_atualizadas <> v_regras_antes THEN

        RAISE EXCEPTION
            'R1-C: quantidade de regras atualizadas (%) difere da quantidade previamente identificada (%).',
            v_regras_atualizadas,
            v_regras_antes;

    END IF;



    -- ========================================================
    -- 6. VALIDAR QUE NAO SOBROU RASTREAMENTO EM FROTA
    -- ========================================================

    SELECT
        COUNT(
            DISTINCT regra.id
        )

    INTO
        v_regras_restantes_frota

    FROM regras_roteamento regra

    WHERE
        regra.modulo_id =
            v_modulo_frota

      AND regra.ativo =
            TRUE

      AND regra.resposta_gatilho =
            'nao_ok'::resposta_item

      AND EXISTS (

          SELECT
              1

          FROM checklist_item_defeitos vinculo

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                vinculo.defeito_id

          JOIN manutencao_grupos grupo
            ON grupo.id =
                defeito.grupo_id

          WHERE
              vinculo.item_id =
                  regra.item_id

            AND (

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%rastreamento%'

                OR

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%telemetria%'
            )
      );


    IF v_regras_restantes_frota <> 0 THEN

        RAISE EXCEPTION
            'R1-C: ainda existem % regras de Rastreamento/Telemetria direcionadas para Frota.',
            v_regras_restantes_frota;

    END IF;



    -- ========================================================
    -- 7. VALIDAR DESTINO RASTREAMENTO
    -- ========================================================

    SELECT
        COUNT(
            DISTINCT regra.id
        )

    INTO
        v_regras_destino

    FROM regras_roteamento regra

    WHERE
        regra.modulo_id =
            v_modulo_rastreamento

      AND regra.setor_id =
            v_setor_rastreamento

      AND regra.ativo =
            TRUE

      AND regra.resposta_gatilho =
            'nao_ok'::resposta_item

      AND EXISTS (

          SELECT
              1

          FROM checklist_item_defeitos vinculo

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                vinculo.defeito_id

          JOIN manutencao_grupos grupo
            ON grupo.id =
                defeito.grupo_id

          WHERE
              vinculo.item_id =
                  regra.item_id

            AND (

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%rastreamento%'

                OR

                LOWER(
                    TRIM(
                        grupo.nome
                    )
                ) LIKE
                    '%telemetria%'
            )
      );


    IF v_regras_destino < v_regras_atualizadas THEN

        RAISE EXCEPTION
            'R1-C: validacao final inconsistente. Esperadas ao menos % regras em Rastreamento, encontradas %.',
            v_regras_atualizadas,
            v_regras_destino;

    END IF;



    -- ========================================================
    -- 8. LOG DA MIGRATION
    -- ========================================================

    RAISE NOTICE
        'R1-C concluida: % regra(s) movida(s) de Frota para Rastreamento.',
        v_regras_atualizadas;


END

$r1c$;


COMMIT;