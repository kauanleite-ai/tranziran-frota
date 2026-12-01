BEGIN;

DROP INDEX public.ordens_trabalho_checklist_modulo_unica_idx;
CREATE UNIQUE INDEX ordens_trabalho_checklist_modulo_legado_idx
    ON public.ordens_trabalho(checklist_id, modulo_id)
    WHERE checklist_id IS NOT NULL AND origem_tipo = 'checklist' AND item_id IS NULL;
CREATE UNIQUE INDEX ordens_trabalho_checklist_item_modulo_idx
    ON public.ordens_trabalho(checklist_id, item_id, modulo_id)
    WHERE checklist_id IS NOT NULL AND origem_tipo = 'checklist' AND item_id IS NOT NULL;

CREATE OR REPLACE FUNCTION
    public.processar_roteamento_checklist(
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

AS $p55c_roteamento$

DECLARE

    v_usuario UUID;

    v_checklist RECORD;

    v_origem_id UUID;

    v_destino RECORD;

    v_ordem_id UUID;

    v_numero BIGINT;

    v_prazo TIMESTAMPTZ;

    v_erro TEXT;

BEGIN

    -- --------------------------------------------------------
    -- USUARIO
    -- --------------------------------------------------------

    v_usuario :=
        auth.uid();

    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;

    -- --------------------------------------------------------
    -- CHECKLIST
    -- --------------------------------------------------------

    SELECT

        checklist.id,

        checklist.veiculo_id,

        checklist.km,

        checklist.responsavel_id,
        checklist.checklist_perfil_id,
        checklist.status

    INTO
        v_checklist

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;

    IF NOT (coalesce(get_user_perfil() = 'admin', false) OR (
        v_checklist.responsavel_id = v_usuario
        AND public.usuario_tem_acesso_perfil_checklist(v_checklist.checklist_perfil_id)
    )) OR v_checklist.status <> 'concluido' THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sem permissão para processar este checklist.';
    END IF;
    PERFORM 1 FROM public.veiculos WHERE id = v_checklist.veiculo_id FOR UPDATE;

    -- Preserve OS legadas já agrupadas. O novo roteamento só cria OS de inspeções ainda não processadas.
    IF EXISTS (
        SELECT 1 FROM public.ordens_trabalho o
        WHERE o.checklist_id = p_checklist_id AND o.origem_tipo = 'checklist'
    ) THEN
        RETURN QUERY SELECT o.id, o.numero, m.codigo::text,
            (SELECT count(*) FROM public.ordem_servico_itens i WHERE i.ordem_id = o.id)
        FROM public.ordens_trabalho o JOIN public.modulos m ON m.id = o.modulo_id
        WHERE o.checklist_id = p_checklist_id AND o.origem_tipo = 'checklist'
        ORDER BY o.numero;
        RETURN;
    END IF;

    -- --------------------------------------------------------
    -- NC PRECISA TER DEFEITO
    -- --------------------------------------------------------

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

          FROM checklist_resposta_defeitos
              relacao

          WHERE relacao.resposta_id =
                resposta.id
      );

    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem defeito selecionado: %',
            v_erro;

    END IF;

    -- --------------------------------------------------------
    -- DEFEITO PRECISA PERTENCER AO ITEM
    -- --------------------------------------------------------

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

    JOIN checklist_resposta_defeitos
        selecionado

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

          FROM checklist_item_defeitos
              permitido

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

    -- --------------------------------------------------------
    -- ROTA UNICA
    -- --------------------------------------------------------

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

    -- --------------------------------------------------------
    -- ORIGEM
    -- --------------------------------------------------------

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

    -- --------------------------------------------------------
    -- SNAPSHOT ANTES DE CRIAR QUALQUER NOVA OS
    -- --------------------------------------------------------

    PERFORM
        registrar_snapshot_pendencias_checklist(
            p_checklist_id
        );

    -- --------------------------------------------------------
    -- SOMENTE PROBLEMAS NOVOS
    -- --------------------------------------------------------

    FOR v_destino IN

        SELECT

            resposta.item_id,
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

                THEN
                    'critica'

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

                        ELSE
                            'baixa'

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

        JOIN checklist_resposta_defeitos
            selecionado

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

              FROM checklist_pendencias_herdadas
                  herdada

              WHERE herdada.checklist_id =
                        p_checklist_id

                AND herdada.resposta_id
                        IS NULL

                AND herdada.item_id =
                        resposta.item_id

                AND herdada.defeito_id =
                        selecionado.defeito_id

                AND herdada.contexto_chave =
                        contexto_tecnico_resposta_defeito(
                            resposta.id,
                            selecionado.defeito_id
                        )
          )

        GROUP BY

            resposta.item_id,
            regra.modulo_id,

            regra.setor_id,

            modulo.codigo,

            modulo.nome

        ORDER BY
            modulo.codigo, resposta.item_id

    LOOP

        -- ----------------------------------------------------
        -- PRAZO
        -- ----------------------------------------------------

        v_prazo :=
            NULL;

        IF
            v_destino.sla_minutos
                IS NOT NULL
        THEN

            v_prazo :=
                NOW() +
                MAKE_INTERVAL(
                    mins =>
                        v_destino.sla_minutos
                );

        END IF;

        -- ----------------------------------------------------
        -- OS NOVA DO CHECKLIST ATUAL
        -- ----------------------------------------------------

        v_ordem_id :=
            NULL;

        v_numero :=
            NULL;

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

            v_destino.item_id,

            'checklist',

            'Checklist - ' ||
                v_destino.modulo_nome,

            'OS criada automaticamente a partir de novas não conformidades identificadas no checklist.',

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
                    v_destino.modulo_codigo,

                'motor',
                    'p55_continuo'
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

        IF v_ordem_id IS NULL THEN

            SELECT

                ordem.id,

                ordem.numero

            INTO

                v_ordem_id,

                v_numero

            FROM ordens_trabalho ordem

            WHERE ordem.checklist_id =
                    p_checklist_id

              AND ordem.modulo_id = v_destino.modulo_id
              AND ordem.item_id = v_destino.item_id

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

        -- ----------------------------------------------------
        -- SOMENTE ITENS NOVOS
        -- ----------------------------------------------------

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

                'contexto_operacional',
                    contexto_tecnico_resposta_defeito(
                        resposta.id,
                        defeito.id
                    ),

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

                        FROM checklist_resposta_pneus
                            pneu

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

         AND regra.modulo_id = v_destino.modulo_id
         AND regra.setor_id IS NOT DISTINCT FROM v_destino.setor_id

        JOIN checklist_resposta_defeitos
            selecionado

          ON selecionado.resposta_id =
                resposta.id

        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id

        WHERE resposta.checklist_id =
                p_checklist_id
          AND resposta.item_id = v_destino.item_id

          AND resposta.resposta =
                'nao_ok'

          AND NOT EXISTS (

              SELECT 1

              FROM checklist_pendencias_herdadas
                  herdada

              WHERE herdada.checklist_id =
                        p_checklist_id

                AND herdada.resposta_id
                        IS NULL

                AND herdada.item_id =
                        resposta.item_id

                AND herdada.defeito_id =
                        selecionado.defeito_id

                AND herdada.contexto_chave =
                        contexto_tecnico_resposta_defeito(
                            resposta.id,
                            selecionado.defeito_id
                        )
          )

        ON CONFLICT
        DO NOTHING;

        -- O histórico de abertura é gravado pelo trigger da OS.
        RETURN QUERY

        SELECT

            v_ordem_id,

            v_numero,

            v_destino.modulo_codigo::TEXT,

            (

                SELECT
                    COUNT(*)::BIGINT

                FROM ordem_servico_itens
                    item_os

                WHERE item_os.ordem_id =
                        v_ordem_id
            );

    END LOOP;

    PERFORM
        recalcular_status_operacional_veiculo(
            v_checklist.veiculo_id
        );

    RETURN;

END

$p55c_roteamento$;

REVOKE EXECUTE ON FUNCTION public.processar_roteamento_checklist(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.processar_roteamento_checklist(uuid) TO authenticated;
COMMIT;
