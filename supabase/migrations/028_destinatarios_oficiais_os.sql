BEGIN;


-- ============================================================
-- TRZ FROTA
-- MIGRATION 028
--
-- DESTINATARIOS OFICIAIS DAS OS
--
-- Regra operacional:
--
-- MODULO + EVENTO -> DESTINATARIOS
--
-- Empresa e unidade NAO filtram comunicacao.
--
-- Esta migration:
--
-- - nao altera OS;
-- - nao altera checklist;
-- - nao altera regras de roteamento;
-- - nao remove destinatarios existentes;
-- - cadastra ou atualiza apenas os e-mails oficiais abaixo.
-- ============================================================


DO $r1d$

DECLARE

    v_registro
        RECORD;

    v_modulo_id
        UUID;

    v_existentes
        INTEGER;

    v_processados
        INTEGER :=
            0;

BEGIN


    FOR v_registro IN

        SELECT
            *

        FROM jsonb_to_recordset(
            '[
              {
                "modulo": "frota",
                "nome": "Setor de Frota",
                "email": "frota@tranziran.com.br"
              },
              {
                "modulo": "manutencao_cavalos",
                "nome": "Setor de Manutenção",
                "email": "manutencao@tranziran.com.br"
              },
              {
                "modulo": "borracharia",
                "nome": "Yago Marcilio - Pneus",
                "email": "yago.marcilio@tranziran.com.br"
              },
              {
                "modulo": "borracharia",
                "nome": "Alessandro Santos - Pneus",
                "email": "alessandro.santos@tranziran.com"
              },
              {
                "modulo": "lavagem",
                "nome": "Yago Marcilio - Lavagem",
                "email": "yago.marcilio@tranziran.com.br"
              },
              {
                "modulo": "rastreamento",
                "nome": "Setor de Rastreamento",
                "email": "rastreamento@tranziran.com"
              },
              {
                "modulo": "manutencao_carretas",
                "nome": "Paulo Carvalho - Carretas",
                "email": "paulo.carvalho@tranziran.com"
              }
            ]'::jsonb
        )

        AS destinatario(
            modulo TEXT,
            nome TEXT,
            email TEXT
        )

    LOOP


        -- ====================================================
        -- LOCALIZAR MODULO
        -- ====================================================

        SELECT
            id

        INTO
            v_modulo_id

        FROM modulos

        WHERE codigo =
            v_registro.modulo

          AND ativo =
            TRUE

        LIMIT 1;


        IF v_modulo_id IS NULL THEN

            RAISE EXCEPTION
                'R1-D: modulo ativo "%" nao encontrado.',
                v_registro.modulo;

        END IF;



        -- ====================================================
        -- EVITAR DUPLICIDADE
        -- ====================================================

        SELECT
            COUNT(*)

        INTO
            v_existentes

        FROM notificacao_destinatarios

        WHERE modulo_id =
            v_modulo_id

          AND evento =
            'os_criada'

          AND LOWER(
                TRIM(email)
              ) =
              LOWER(
                TRIM(v_registro.email)
              );


        IF v_existentes > 1 THEN

            RAISE EXCEPTION
                'R1-D: existem % destinatarios duplicados para modulo "%" e email "%". Migration cancelada.',
                v_existentes,
                v_registro.modulo,
                v_registro.email;

        END IF;



        -- ====================================================
        -- ATUALIZAR SE JA EXISTE
        -- ====================================================

        IF v_existentes = 1 THEN

            UPDATE notificacao_destinatarios

            SET
                empresa_id =
                    NULL,

                unidade_id =
                    NULL,

                nome =
                    v_registro.nome,

                email =
                    LOWER(
                        TRIM(
                            v_registro.email
                        )
                    ),

                tipo =
                    'to',

                ativo =
                    TRUE

            WHERE modulo_id =
                v_modulo_id

              AND evento =
                'os_criada'

              AND LOWER(
                    TRIM(email)
                  ) =
                  LOWER(
                    TRIM(v_registro.email)
                  );


        -- ====================================================
        -- INSERIR SE NAO EXISTE
        -- ====================================================

        ELSE

            INSERT INTO notificacao_destinatarios (
                modulo_id,
                empresa_id,
                unidade_id,
                evento,
                nome,
                email,
                tipo,
                ativo
            )
            VALUES (
                v_modulo_id,
                NULL,
                NULL,
                'os_criada',
                v_registro.nome,
                LOWER(
                    TRIM(
                        v_registro.email
                    )
                ),
                'to',
                TRUE
            );

        END IF;


        v_processados :=
            v_processados + 1;


        -- ====================================================
        -- VALIDAR CADA REGISTRO
        -- ====================================================

        IF NOT EXISTS (

            SELECT
                1

            FROM notificacao_destinatarios

            WHERE modulo_id =
                v_modulo_id

              AND evento =
                'os_criada'

              AND LOWER(
                    TRIM(email)
                  ) =
                  LOWER(
                    TRIM(v_registro.email)
                  )

              AND tipo =
                'to'

              AND ativo =
                TRUE

              AND empresa_id IS NULL

              AND unidade_id IS NULL
        ) THEN

            RAISE EXCEPTION
                'R1-D: falha ao validar destinatario "%" do modulo "%".',
                v_registro.email,
                v_registro.modulo;

        END IF;


        v_modulo_id :=
            NULL;


    END LOOP;



    -- ========================================================
    -- VALIDACAO FINAL
    -- ========================================================

    IF v_processados <> 7 THEN

        RAISE EXCEPTION
            'R1-D: quantidade inesperada de destinatarios processados: %. Esperado: 7.',
            v_processados;

    END IF;


    RAISE NOTICE
        'R1-D concluida: % destinatarios oficiais cadastrados/atualizados.',
        v_processados;


END

$r1d$;


COMMIT;