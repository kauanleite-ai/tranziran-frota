BEGIN;


-- ============================================================
-- M4 - CHECKLIST -> ROTEAMENTO -> OS
--
-- PRINCIPIOS:
--
-- 1. reutiliza regras_roteamento
-- 2. uma OS por checklist + modulo
-- 3. varios defeitos ficam como itens da mesma OS
-- 4. pneus preservam posicao estruturada
-- 5. fotos permanecem vinculadas ao item
-- 6. processamento idempotente
-- ============================================================



-- ============================================================
-- 1. RASTREABILIDADE DO ITEM DA OS
-- ============================================================

ALTER TABLE ordem_servico_itens

    ADD COLUMN IF NOT EXISTS
        checklist_resposta_id UUID
        REFERENCES checklist_respostas(id)
        ON DELETE SET NULL,

    ADD COLUMN IF NOT EXISTS
        metadata JSONB NOT NULL
        DEFAULT '{}'::JSONB;



CREATE INDEX IF NOT EXISTS
    ordem_servico_itens_checklist_resposta_idx

ON ordem_servico_itens (
    checklist_resposta_id
);



CREATE UNIQUE INDEX IF NOT EXISTS
    ordem_servico_itens_checklist_defeito_unico_idx

ON ordem_servico_itens (
    ordem_id,
    checklist_resposta_id,
    defeito_id
)

WHERE checklist_resposta_id IS NOT NULL
  AND defeito_id IS NOT NULL;



-- ============================================================
-- 2. UMA OS POR CHECKLIST + MODULO
-- ============================================================

CREATE UNIQUE INDEX IF NOT EXISTS
    ordens_trabalho_checklist_modulo_unica_idx

ON ordens_trabalho (
    checklist_id,
    modulo_id
)

WHERE checklist_id IS NOT NULL
  AND origem_tipo = 'checklist';



-- ============================================================
-- 3. ORIGEM AUTOMATICA CHECKLIST
-- ============================================================

DO $m4$

BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM manutencao_origens_os
        WHERE codigo = 'checklist'
    )
    THEN

        INSERT INTO manutencao_origens_os (
            codigo,
            nome,
            descricao,
            automatico,
            ativo
        )
        VALUES (
            'checklist',
            'Checklist',
            'OS criada automaticamente a partir de não conformidade do checklist.',
            TRUE,
            TRUE
        );

    ELSE

        UPDATE manutencao_origens_os

        SET
            nome = 'Checklist',
            descricao =
                'OS criada automaticamente a partir de não conformidade do checklist.',
            automatico = TRUE,
            ativo = TRUE

        WHERE codigo = 'checklist';

    END IF;

END

$m4$;



-- ============================================================
-- 4. VALIDAR MODULOS DESTINO
-- ============================================================

DO $m4$

DECLARE

    v_erro TEXT;

BEGIN

    SELECT
        STRING_AGG(
            codigos.codigo,
            ', '
            ORDER BY codigos.codigo
        )

    INTO
        v_erro

    FROM (
        VALUES
            ('manutencao_cavalos'),
            ('borracharia'),
            ('lavagem'),
            ('frota')
    ) AS codigos(codigo)

    LEFT JOIN modulos modulo
      ON modulo.codigo =
            codigos.codigo

     AND modulo.ativo =
            TRUE

     AND modulo.setor_id
            IS NOT NULL

    WHERE modulo.id
            IS NULL;


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'M4: modulos de destino ausentes/inativos: %',
            v_erro;

    END IF;

END

$m4$;



-- ============================================================
-- 5. DESTINO POR GRUPO TECNICO
--
-- O grupo continua sendo a classificacao tecnica.
--
-- Excecoes operacionais:
--
-- Pneus
--      -> Borracharia
--
-- Conservacao/Limpeza
--      -> Lavagem
--
-- Rastreamento/Telemetria
--      -> Frota
--
-- Equipamentos obrigatorios
--      -> Frota
--
-- Demais grupos do checklist de cavalo
--      -> Manutencao de Cavalos
--
-- A tabela final usada operacionalmente continua sendo
-- regras_roteamento, que trabalha por ITEM.
-- ============================================================

CREATE TEMP TABLE
    tmp_m4_grupo_destino

ON COMMIT DROP

AS

SELECT DISTINCT

    grupo.id
        AS grupo_id,

    grupo.nome
        AS grupo_nome,

    CASE

        WHEN LOWER(TRIM(grupo.nome)) =
            'pneus'

            THEN 'borracharia'


        WHEN LOWER(grupo.nome)
            LIKE '%limpeza%'

            THEN 'lavagem'


        WHEN LOWER(grupo.nome)
            LIKE '%rastreamento%'

          OR LOWER(grupo.nome)
            LIKE '%telemetria%'

            THEN 'frota'


        WHEN LOWER(grupo.nome)
            LIKE 'equipamentos obrigat%'

            THEN 'frota'


        ELSE
            'manutencao_cavalos'

    END
        AS modulo_codigo,


    CASE

        WHEN LOWER(grupo.nome)
            LIKE '%limpeza%'

            THEN 'baixa'

        ELSE
            'media'

    END
        AS prioridade


FROM checklist_categorias categoria

JOIN checklist_items item
  ON item.categoria_id =
        categoria.id

 AND item.ativo =
        TRUE


JOIN checklist_item_defeitos relacao
  ON relacao.item_id =
        item.id

 AND relacao.ativo =
        TRUE


JOIN manutencao_defeitos defeito
  ON defeito.id =
        relacao.defeito_id

 AND defeito.ativo =
        TRUE


JOIN manutencao_grupos grupo
  ON grupo.id =
        defeito.grupo_id

 AND grupo.ativo =
        TRUE


WHERE categoria.template_version_id =
    '00000000-0000-0000-0002-000000000002'

  AND COALESCE(
        item.tipo_detalhamento,
        'padrao'
      ) <> 'foto_evidencia';



ALTER TABLE
    tmp_m4_grupo_destino

ADD PRIMARY KEY (
    grupo_id
);



-- ============================================================
-- 6. VALIDACAO FORTE DA MATRIZ V2
--
-- Nao permitimos publicar roteamento silenciosamente
-- se existir item operacional sem defeito cadastrado.
-- ============================================================

DO $m4$

DECLARE

    v_erro TEXT;

BEGIN

    SELECT
        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_categorias categoria

    JOIN checklist_items item
      ON item.categoria_id =
            categoria.id

     AND item.ativo =
            TRUE

    WHERE categoria.template_version_id =
        '00000000-0000-0000-0002-000000000002'

      AND COALESCE(
            item.tipo_detalhamento,
            'padrao'
          ) <> 'foto_evidencia'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_item_defeitos relacao

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                relacao.defeito_id

           AND defeito.ativo =
                TRUE

          WHERE relacao.item_id =
                item.id

            AND relacao.ativo =
                TRUE
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'M4: itens V2 sem matriz de defeitos: %',
            v_erro;

    END IF;

END

$m4$;



-- ============================================================
-- 7. UM ITEM NAO PODE APONTAR PARA DOIS MODULOS
--
-- Ex:
--
-- item X
--   defeito A -> manutencao
--   defeito B -> borracharia
--
-- Isso seria ambiguo na regra atual baseada em item.
-- Se acontecer, migration PARA em vez de rotear errado.
-- ============================================================

DO $m4$

DECLARE

    v_erro TEXT;

BEGIN

    SELECT
        STRING_AGG(
            conflito.nome,
            ', '
            ORDER BY conflito.nome
        )

    INTO
        v_erro

    FROM (

        SELECT
            item.id,
            item.nome

        FROM checklist_categorias categoria

        JOIN checklist_items item
          ON item.categoria_id =
                categoria.id

         AND item.ativo =
                TRUE


        JOIN checklist_item_defeitos relacao
          ON relacao.item_id =
                item.id

         AND relacao.ativo =
                TRUE


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                relacao.defeito_id

         AND defeito.ativo =
                TRUE


        JOIN tmp_m4_grupo_destino destino
          ON destino.grupo_id =
                defeito.grupo_id


        WHERE categoria.template_version_id =
            '00000000-0000-0000-0002-000000000002'

          AND COALESCE(
                item.tipo_detalhamento,
                'padrao'
              ) <> 'foto_evidencia'


        GROUP BY
            item.id,
            item.nome


        HAVING COUNT(
            DISTINCT destino.modulo_codigo
        ) <> 1

    ) conflito;


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'M4: itens com destinos ambiguos: %',
            v_erro;

    END IF;

END

$m4$;



-- ============================================================
-- 8. DESATIVAR REGRAS ANTIGAS DO CHECKLIST V2
--
-- Nao apagamos historico/configuracao.
-- ============================================================

UPDATE regras_roteamento regra

SET
    ativo =
        FALSE,

    atualizado_em =
        NOW()

WHERE regra.resposta_gatilho =
        'nao_ok'

  AND regra.item_id IN (

      SELECT item.id

      FROM checklist_categorias categoria

      JOIN checklist_items item
        ON item.categoria_id =
            categoria.id

      WHERE categoria.template_version_id =
        '00000000-0000-0000-0002-000000000002'

        AND item.ativo =
            TRUE

        AND COALESCE(
              item.tipo_detalhamento,
              'padrao'
            ) <> 'foto_evidencia'
  );



-- ============================================================
-- 9. GERAR REGRAS DE ROTEAMENTO DO V2
-- ============================================================

WITH destino_item AS (

    SELECT

        item.id
            AS item_id,

        item.nome
            AS item_nome,

        item.exige_foto,

        modulo.id
            AS modulo_id,

        modulo.setor_id,

        CASE
            MAX(
                CASE destino.prioridade
                    WHEN 'critica' THEN 4
                    WHEN 'alta'    THEN 3
                    WHEN 'media'   THEN 2
                    ELSE 1
                END
            )

            WHEN 4 THEN 'critica'
            WHEN 3 THEN 'alta'
            WHEN 2 THEN 'media'
            ELSE 'baixa'
        END
            AS prioridade


    FROM checklist_categorias categoria

    JOIN checklist_items item
      ON item.categoria_id =
            categoria.id

     AND item.ativo =
            TRUE


    JOIN checklist_item_defeitos relacao
      ON relacao.item_id =
            item.id

     AND relacao.ativo =
            TRUE


    JOIN manutencao_defeitos defeito
      ON defeito.id =
            relacao.defeito_id

     AND defeito.ativo =
            TRUE


    JOIN tmp_m4_grupo_destino destino
      ON destino.grupo_id =
            defeito.grupo_id


    JOIN modulos modulo
      ON modulo.codigo =
            destino.modulo_codigo

     AND modulo.ativo =
            TRUE


    WHERE categoria.template_version_id =
        '00000000-0000-0000-0002-000000000002'

      AND COALESCE(
            item.tipo_detalhamento,
            'padrao'
          ) <> 'foto_evidencia'


    GROUP BY

        item.id,
        item.nome,
        item.exige_foto,
        modulo.id,
        modulo.setor_id
)


INSERT INTO regras_roteamento (

    item_id,
    setor_id,
    modulo_id,

    resposta_gatilho,

    gerar_ordem,

    prioridade,

    bloqueia_veiculo,

    exige_foto,
    exige_observacao,

    enviar_email,

    sla_minutos,

    titulo_ordem,

    ativo
)

SELECT

    destino.item_id,

    destino.setor_id,

    destino.modulo_id,

    'nao_ok',

    TRUE,

    destino.prioridade,

    FALSE,

    destino.exige_foto,

    TRUE,

    FALSE,

    NULL,

    'Não conformidade - ' ||
        destino.item_nome,

    TRUE

FROM destino_item destino


ON CONFLICT (
    item_id,
    setor_id,
    resposta_gatilho
)

DO UPDATE SET

    modulo_id =
        EXCLUDED.modulo_id,

    gerar_ordem =
        EXCLUDED.gerar_ordem,

    prioridade =
        EXCLUDED.prioridade,

    bloqueia_veiculo =
        EXCLUDED.bloqueia_veiculo,

    exige_foto =
        EXCLUDED.exige_foto,

    exige_observacao =
        EXCLUDED.exige_observacao,

    enviar_email =
        EXCLUDED.enviar_email,

    sla_minutos =
        EXCLUDED.sla_minutos,

    titulo_ordem =
        EXCLUDED.titulo_ordem,

    ativo =
        TRUE,

    atualizado_em =
        NOW();



-- ============================================================
-- 10. RPC GENERICA
--
-- processar_roteamento_checklist()
--
-- Ela NAO e a mesma funcao da abertura manual.
--
-- A abertura manual continua especifica para Manutencao.
-- Esta funcao trabalha com QUALQUER modulo configurado
-- em regras_roteamento.
-- ============================================================

CREATE OR REPLACE FUNCTION
    processar_roteamento_checklist(
        p_checklist_id UUID
    )

RETURNS TABLE (

    ordem_id UUID,

    numero BIGINT,

    modulo_codigo TEXT,

    quantidade_itens BIGINT
)

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $m4$

DECLARE

    v_usuario UUID;

    v_checklist RECORD;

    v_origem_id UUID;

    v_destino RECORD;

    v_ordem_id UUID;

    v_numero BIGINT;

    v_ordem_criada BOOLEAN;

    v_prazo TIMESTAMPTZ;

    v_erro TEXT;

BEGIN

    -- ========================================================
    -- USUARIO
    -- ========================================================

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;



    -- ========================================================
    -- CHECKLIST
    -- ========================================================

    SELECT

        checklist.id,

        checklist.veiculo_id,

        checklist.km,

        checklist.responsavel_id

    INTO
        v_checklist

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;



    -- Quem finalizou o checklist pode acionar
    -- automaticamente os setores destino.

    IF
        v_checklist.responsavel_id
            IS DISTINCT FROM
                v_usuario

        AND get_user_perfil() <>
            'admin'

    THEN

        RAISE EXCEPTION
            'Sem permissao para processar este checklist.';

    END IF;



    -- ========================================================
    -- TODA NC PRECISA TER DEFEITO
    -- ========================================================

    SELECT
        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
        p_checklist_id

      AND resposta.resposta =
        'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_resposta_defeitos relacao

          WHERE relacao.resposta_id =
            resposta.id
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem defeito selecionado: %',
            v_erro;

    END IF;



    -- ========================================================
    -- DEFEITO SELECIONADO PRECISA PERTENCER AO ITEM
    -- ========================================================

    SELECT
        STRING_AGG(
            item.nome ||
            ' -> ' ||
            defeito.nome,
            '; '
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    JOIN checklist_resposta_defeitos selecionado
      ON selecionado.resposta_id =
            resposta.id

    JOIN manutencao_defeitos defeito
      ON defeito.id =
            selecionado.defeito_id

    WHERE resposta.checklist_id =
        p_checklist_id

      AND resposta.resposta =
        'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_item_defeitos permitido

          WHERE permitido.item_id =
                resposta.item_id

            AND permitido.defeito_id =
                selecionado.defeito_id

            AND permitido.ativo =
                TRUE
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Defeitos fora da matriz do checklist: %',
            v_erro;

    END IF;



    -- ========================================================
    -- TODA NC PRECISA TER EXATAMENTE UMA REGRA ATIVA
    -- ========================================================

    SELECT
        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
        p_checklist_id

      AND resposta.resposta =
        'nao_ok'

      AND (

          SELECT COUNT(*)

          FROM regras_roteamento regra

          JOIN modulos modulo
            ON modulo.id =
                regra.modulo_id

           AND modulo.ativo =
                TRUE

           AND modulo.setor_id =
                regra.setor_id

          WHERE regra.item_id =
                resposta.item_id

            AND regra.resposta_gatilho =
                resposta.resposta

            AND regra.gerar_ordem =
                TRUE

            AND regra.ativo =
                TRUE

      ) <> 1;


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem rota unica: %',
            v_erro;

    END IF;



    -- ========================================================
    -- ORIGEM
    -- ========================================================

    SELECT
        origem.id

    INTO
        v_origem_id

    FROM manutencao_origens_os origem

    WHERE origem.codigo =
        'checklist'

      AND origem.ativo =
        TRUE

    LIMIT 1;


    IF v_origem_id IS NULL THEN

        RAISE EXCEPTION
            'Origem de OS "checklist" nao encontrada.';

    END IF;



    -- ========================================================
    -- AGRUPAR POR MODULO DESTINO
    -- ========================================================

    FOR v_destino IN

        SELECT

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo
                AS modulo_codigo,

            modulo.nome
                AS modulo_nome,


            CASE

                WHEN BOOL_OR(
                    COALESCE(
                        defeito.impeditivo,
                        FALSE
                    )
                )

                THEN 'critica'


                ELSE

                    CASE MAX(

                        CASE regra.prioridade

                            WHEN 'critica'
                                THEN 4

                            WHEN 'alta'
                                THEN 3

                            WHEN 'media'
                                THEN 2

                            ELSE 1

                        END
                    )

                        WHEN 4
                            THEN 'critica'

                        WHEN 3
                            THEN 'alta'

                        WHEN 2
                            THEN 'media'

                        ELSE 'baixa'

                    END

            END
                AS prioridade,


            BOOL_OR(

                regra.bloqueia_veiculo

                OR COALESCE(
                    defeito.impeditivo,
                    FALSE
                )
            )
                AS bloqueia_veiculo,


            MIN(
                regra.sla_minutos
            )
                AS sla_minutos


        FROM checklist_respostas resposta

        JOIN regras_roteamento regra
          ON regra.item_id =
                resposta.item_id

         AND regra.resposta_gatilho =
                resposta.resposta

         AND regra.gerar_ordem =
                TRUE

         AND regra.ativo =
                TRUE


        JOIN modulos modulo
          ON modulo.id =
                regra.modulo_id

         AND modulo.ativo =
                TRUE


        JOIN checklist_resposta_defeitos selecionado
          ON selecionado.resposta_id =
                resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id


        WHERE resposta.checklist_id =
            p_checklist_id

          AND resposta.resposta =
            'nao_ok'


        GROUP BY

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo,

            modulo.nome


        ORDER BY
            modulo.codigo

    LOOP


        -- ====================================================
        -- PRAZO
        -- ====================================================

        v_prazo :=
            NULL;


        IF v_destino.sla_minutos
            IS NOT NULL
        THEN

            v_prazo :=
                NOW() +
                MAKE_INTERVAL(
                    mins =>
                        v_destino.sla_minutos
                );

        END IF;



        -- ====================================================
        -- UMA OS POR CHECKLIST + MODULO
        -- ====================================================

        v_ordem_id :=
            NULL;

        v_numero :=
            NULL;

        v_ordem_criada :=
            FALSE;


        INSERT INTO ordens_trabalho (

            veiculo_id,

            setor_id,

            modulo_id,

            checklist_id,

            item_id,

            origem_tipo,

            titulo,

            descricao,

            prioridade,

            status,

            bloqueia_veiculo,

            km_abertura,

            prazo_em,

            aberta_por,

            metadata,

            tipo_os,

            execucao_tipo,

            origem_os_id,

            area_id,

            retorno_previsto,

            prestador_externo
        )

        VALUES (

            v_checklist.veiculo_id,

            v_destino.setor_id,

            v_destino.modulo_id,

            p_checklist_id,

            NULL,

            'checklist',

            'Checklist - ' ||
                v_destino.modulo_nome,

            'OS criada automaticamente a partir das não conformidades identificadas no checklist.',

            v_destino.prioridade,

            'aberta',

            v_destino.bloqueia_veiculo,

            v_checklist.km,

            v_prazo,

            v_usuario,

            JSONB_BUILD_OBJECT(

                'origem',
                    'checklist_automatico',

                'checklist_id',
                    p_checklist_id,

                'modulo_codigo',
                    v_destino.modulo_codigo
            ),

            'corretiva',

            'interna',

            v_origem_id,

            NULL,

            NULL,

            NULL
        )

        ON CONFLICT
        DO NOTHING

        RETURNING
            id,
            ordens_trabalho.numero

        INTO
            v_ordem_id,
            v_numero;



        IF v_ordem_id IS NOT NULL THEN

            v_ordem_criada :=
                TRUE;

        ELSE

            SELECT

                ordem.id,

                ordem.numero

            INTO
                v_ordem_id,
                v_numero

            FROM ordens_trabalho ordem

            WHERE ordem.checklist_id =
                p_checklist_id

              AND ordem.modulo_id =
                v_destino.modulo_id

              AND ordem.origem_tipo =
                'checklist'

            ORDER BY
                ordem.criado_em

            LIMIT 1;

        END IF;



        IF v_ordem_id IS NULL THEN

            RAISE EXCEPTION
                'Nao foi possivel criar/localizar OS para modulo %.',
                v_destino.modulo_codigo;

        END IF;



        -- ====================================================
        -- ITENS DA OS
        --
        -- Uma linha por defeito selecionado.
        --
        -- Fotos ficam no metadata.
        -- Pneus ficam no metadata estruturado.
        -- ====================================================

        INSERT INTO ordem_servico_itens (

            ordem_id,

            grupo_id,

            defeito_id,

            observacao_abertura,

            ordem,

            criado_por,

            checklist_resposta_id,

            metadata
        )


        SELECT

            v_ordem_id,

            defeito.grupo_id,

            defeito.id,

            NULLIF(
                TRIM(
                    COALESCE(
                        resposta.observacao,
                        ''
                    )
                ),
                ''
            ),

            ROW_NUMBER() OVER (

                ORDER BY

                    item.nome,

                    defeito.nome

            )::INTEGER,

            v_usuario,

            resposta.id,


            JSONB_BUILD_OBJECT(

                'checklist_id',
                    p_checklist_id,

                'resposta_id',
                    resposta.id,

                'item_id',
                    item.id,

                'item_nome',
                    item.nome,

                'defeito_nome',
                    defeito.nome,


                'fotos',

                COALESCE(

                    (

                        SELECT
                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'id',
                                        foto.id,

                                    'storage_path',
                                        foto.storage_path,

                                    'nome_original',
                                        foto.nome_original

                                )
                            )

                        FROM checklist_fotos foto

                        WHERE foto.resposta_id =
                            resposta.id

                    ),

                    '[]'::JSONB
                ),


                'pneus',

                COALESCE(

                    (

                        SELECT
                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'lado',
                                        pneu.lado,

                                    'eixo',
                                        pneu.eixo,

                                    'posicao',
                                        pneu.posicao,

                                    'ordem',
                                        pneu.ordem

                                )

                                ORDER BY
                                    pneu.ordem
                            )

                        FROM checklist_resposta_pneus pneu

                        WHERE pneu.resposta_id =
                            resposta.id

                          AND pneu.defeito_id =
                            defeito.id

                    ),

                    '[]'::JSONB
                )
            )


        FROM checklist_respostas resposta

        JOIN checklist_items item
          ON item.id =
            resposta.item_id


        JOIN regras_roteamento regra
          ON regra.item_id =
            resposta.item_id

         AND regra.resposta_gatilho =
            resposta.resposta

         AND regra.gerar_ordem =
            TRUE

         AND regra.ativo =
            TRUE

         AND regra.modulo_id =
            v_destino.modulo_id


        JOIN checklist_resposta_defeitos selecionado
          ON selecionado.resposta_id =
            resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
            selecionado.defeito_id


        WHERE resposta.checklist_id =
            p_checklist_id

          AND resposta.resposta =
            'nao_ok'


        ON CONFLICT
        DO NOTHING;



        -- ====================================================
        -- HISTORICO DA OS
        -- ====================================================

        IF v_ordem_criada THEN

            INSERT INTO ordem_trabalho_historico (

                ordem_id,

                status_anterior,

                status_novo,

                observacao,

                usuario_id,

                metadata
            )

            VALUES (

                v_ordem_id,

                NULL,

                'aberta',

                'OS criada automaticamente pelo motor de roteamento do checklist.',

                v_usuario,

                JSONB_BUILD_OBJECT(

                    'checklist_id',
                        p_checklist_id,

                    'modulo_codigo',
                        v_destino.modulo_codigo
                )
            );

        END IF;



        -- ====================================================
        -- RETORNO
        -- ====================================================

        RETURN QUERY

        SELECT

            v_ordem_id,

            v_numero,

            v_destino.modulo_codigo::TEXT,

            (
                SELECT
                    COUNT(*)::BIGINT

                FROM ordem_servico_itens item_os

                WHERE item_os.ordem_id =
                    v_ordem_id
            );

    END LOOP;


    RETURN;

END

$m4$;



-- ============================================================
-- 11. PERMISSAO DA RPC
-- ============================================================

REVOKE ALL

ON FUNCTION
    processar_roteamento_checklist(UUID)

FROM PUBLIC;



GRANT EXECUTE

ON FUNCTION
    processar_roteamento_checklist(UUID)

TO authenticated;



COMMIT;