BEGIN;

-- ============================================================
-- TRZ FROTA
-- P5.6-D8
--
-- TRANSFERENCIA COMPARATIVA DE CUSTODIA
--
-- - nao encerra ciclo;
-- - compara contra baseline_atual;
-- - fecha periodo do custodiante anterior;
-- - registra somente deltas;
-- - gera ocorrencia para divergencias;
-- - cria baseline N+1 imutavel;
-- - baseline anterior permanece intacto;
-- - novo baseline vira baseline_atual;
-- - Gol/Fiorino registram KM da transferencia;
-- - P4 exige cavalo explicito;
-- - pendencia tecnica existente nao e encerrada.
-- ============================================================


-- ============================================================
-- 1. PREPARAR TRANSFERENCIA
-- ============================================================

CREATE OR REPLACE FUNCTION
preparar_transferencia_custodia(
    p_ciclo_id UUID
)

RETURNS JSONB

LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_retorno JSONB;

BEGIN

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    v_retorno :=
        preparar_retorno_custodia(
            p_ciclo_id
        );


    RETURN
        v_retorno ||
        JSONB_BUILD_OBJECT(
            'tipo_operacao',
            'transferencia'
        );

END;

$$;


REVOKE ALL
ON FUNCTION preparar_transferencia_custodia(UUID)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION preparar_transferencia_custodia(UUID)
TO authenticated;


-- ============================================================
-- 2. GERAR NOVO SNAPSHOT
--
-- O snapshot anterior nunca e alterado.
--
-- Apenas os itens presentes em p_divergencias recebem novo
-- estado. Os demais sao copiados exatamente do baseline anterior.
-- ============================================================

CREATE OR REPLACE FUNCTION
gerar_snapshot_transferencia_custodia(
    p_baseline_id UUID,
    p_divergencias JSONB,
    p_movimentacao_id UUID,
    p_novo_motorista_id UUID,
    p_novo_cavalo_id UUID,
    p_km INTEGER
)

RETURNS JSONB

LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_snapshot JSONB;

    v_itens_novos JSONB :=
        '[]'::JSONB;

    v_item JSONB;
    v_divergencia JSONB;

    v_resposta_atual TEXT;
    v_condicao TEXT;
    v_observacao TEXT;

BEGIN

    SELECT snapshot
    INTO v_snapshot
    FROM custodia_baselines
    WHERE id = p_baseline_id;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Baseline de referencia nao encontrado.';
    END IF;


    p_divergencias :=
        COALESCE(
            p_divergencias,
            '[]'::JSONB
        );


    FOR v_item IN
        SELECT value
        FROM jsonb_array_elements(
            COALESCE(
                v_snapshot -> 'itens',
                '[]'::JSONB
            )
        )
    LOOP

        v_divergencia :=
            NULL;


        SELECT value
        INTO v_divergencia
        FROM jsonb_array_elements(
            p_divergencias
        )
        WHERE value ->> 'item_id' =
            v_item ->> 'item_id'
        LIMIT 1;


        IF v_divergencia IS NOT NULL THEN

            v_resposta_atual :=
                v_divergencia ->> 'resposta_atual';


            v_condicao :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'condicao_encontrada',
                            ''
                        )
                    ),
                    ''
                );


            v_observacao :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'observacao',
                            ''
                        )
                    ),
                    ''
                );


            v_item :=
                v_item ||
                JSONB_BUILD_OBJECT(
                    'resposta',
                        v_resposta_atual,
                    'observacao',
                        CONCAT_WS(
                            ' - ',
                            v_condicao,
                            v_observacao
                        ),
                    'estado_custodia',
                        JSONB_BUILD_OBJECT(
                            'movimentacao_id',
                                p_movimentacao_id,
                            'resposta',
                                v_resposta_atual,
                            'condicao',
                                v_condicao,
                            'observacao',
                                v_observacao,
                            'registrado_em',
                                NOW()
                        )
                );

        END IF;


        v_itens_novos :=
            v_itens_novos ||
            JSONB_BUILD_ARRAY(
                v_item
            );

    END LOOP;


    v_snapshot :=
        JSONB_SET(
            v_snapshot,
            '{itens}',
            v_itens_novos,
            TRUE
        );


    v_snapshot :=
        JSONB_SET(
            v_snapshot,
            '{custodia_ultima_transferencia}',
            JSONB_BUILD_OBJECT(
                'movimentacao_id',
                    p_movimentacao_id,
                'novo_custodiante_id',
                    p_novo_motorista_id,
                'novo_cavalo_id',
                    p_novo_cavalo_id,
                'km',
                    p_km,
                'registrado_em',
                    NOW()
            ),
            TRUE
        );


    RETURN v_snapshot;

END;

$$;


REVOKE ALL
ON FUNCTION gerar_snapshot_transferencia_custodia(
    UUID,
    JSONB,
    UUID,
    UUID,
    UUID,
    INTEGER
)
FROM PUBLIC;


-- ============================================================
-- 3. MOTOR COMPARATIVO
-- ============================================================

CREATE OR REPLACE FUNCTION
transferir_ciclo_custodia_comparativo(
    p_ciclo_id UUID,
    p_novo_motorista_id UUID,
    p_novo_cavalo_id UUID DEFAULT NULL,
    p_sem_divergencias BOOLEAN DEFAULT TRUE,
    p_km INTEGER DEFAULT NULL,
    p_divergencias JSONB DEFAULT '[]'::JSONB,
    p_observacao TEXT DEFAULT NULL
)

RETURNS JSONB

LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_usuario UUID;

    v_veiculo_id UUID;
    v_perfil_codigo TEXT;
    v_modulo_id UUID;
    v_setor_id UUID;

    v_motorista_anterior UUID;
    v_cavalo_anterior UUID;
    v_aberto_por UUID;

    v_baseline_id UUID;
    v_baseline custodia_baselines%ROWTYPE;

    v_movimentacao_id UUID;
    v_novo_baseline_id UUID;

    v_nova_versao INTEGER;
    v_snapshot_novo JSONB;

    v_fingerprint_payload JSONB;
    v_fingerprint TEXT;

    v_divergencia JSONB;
    v_item_id UUID;
    v_item_base JSONB;

    v_item_nome TEXT;
    v_referencia TEXT;

    v_resposta_atual TEXT;
    v_condicao TEXT;
    v_observacao_divergencia TEXT;

    v_fotos JSONB;
    v_foto JSONB;

    v_ocorrencia_id UUID;
    v_total_ocorrencias INTEGER :=
        0;

    v_km_atual INTEGER;

    v_perfil_cavalo TEXT;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    p_divergencias :=
        COALESCE(
            p_divergencias,
            '[]'::JSONB
        );


    IF jsonb_typeof(
        p_divergencias
    ) <> 'array'
    THEN
        RAISE EXCEPTION
            'Lista de divergencias invalida.';
    END IF;


    -- ========================================================
    -- CICLO
    -- ========================================================

    SELECT
        cc.veiculo_id,
        cp.codigo,
        cp.controlador_modulo_id,
        modulo.setor_id,
        cc.custodiante_atual_id,
        cc.cavalo_atual_id,
        cc.aberto_por,
        cc.baseline_atual_id

    INTO
        v_veiculo_id,
        v_perfil_codigo,
        v_modulo_id,
        v_setor_id,
        v_motorista_anterior,
        v_cavalo_anterior,
        v_aberto_por,
        v_baseline_id

    FROM ciclos_custodia cc

    JOIN checklist_perfis cp
      ON cp.id =
        cc.checklist_perfil_id

    LEFT JOIN modulos modulo
      ON modulo.id =
        cp.controlador_modulo_id

    WHERE cc.id =
        p_ciclo_id

      AND cc.status =
        'aberto'

    FOR UPDATE OF cc;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Custodia aberta nao encontrada.';
    END IF;


    IF v_baseline_id IS NULL THEN
        RAISE EXCEPTION
            'Custodia sem baseline atual.';
    END IF;


    -- ========================================================
    -- PERMISSAO
    -- ========================================================

    IF
        v_aberto_por IS DISTINCT FROM v_usuario

        AND NOT COALESCE(
            usuario_tem_modulo_id(
                v_modulo_id,
                'criar'
            ),
            FALSE
        )

        AND NOT COALESCE(
            usuario_tem_modulo_id(
                v_modulo_id,
                'editar'
            ),
            FALSE
        )
    THEN
        RAISE EXCEPTION
            'Usuario sem permissao para transferir custodia.';
    END IF;


    -- ========================================================
    -- NOVO CUSTODIANTE
    -- ========================================================

    IF p_novo_motorista_id IS NULL THEN
        RAISE EXCEPTION
            'Novo custodiante e obrigatorio.';
    END IF;


    IF
        p_novo_motorista_id =
        v_motorista_anterior
    THEN
        RAISE EXCEPTION
            'Selecione um custodiante diferente do atual.';
    END IF;


    IF NOT EXISTS (
        SELECT 1
        FROM motoristas
        WHERE id =
            p_novo_motorista_id

          AND status =
            'ativo'
    )
    THEN
        RAISE EXCEPTION
            'Novo custodiante nao esta ativo ou nao foi encontrado.';
    END IF;


    -- ========================================================
    -- REGRA DE PERFIL
    -- ========================================================

    IF v_perfil_codigo =
        'carreta_p4'
    THEN

        IF p_novo_cavalo_id IS NULL THEN
            RAISE EXCEPTION
                'Selecione o cavalo que recebera a P4.';
        END IF;


        SELECT
            cp.codigo

        INTO
            v_perfil_cavalo

        FROM veiculos v

        JOIN checklist_perfis cp
          ON cp.id =
            v.checklist_perfil_id

        WHERE v.id =
            p_novo_cavalo_id

          AND v.status =
            'ativo';


        IF
            v_perfil_cavalo
                IS DISTINCT FROM
                'cavalo'
        THEN
            RAISE EXCEPTION
                'Veiculo selecionado nao possui perfil Cavalo.';
        END IF;


        IF p_km IS NOT NULL THEN
            RAISE EXCEPTION
                'P4 nao possui hodometro proprio.';
        END IF;

    ELSE

        IF v_perfil_codigo NOT IN (
            'veiculo_leve_gol',
            'veiculo_leve_fiorino'
        )
        THEN
            RAISE EXCEPTION
                'Este perfil nao utiliza transferencia de custodia.';
        END IF;


        IF p_novo_cavalo_id IS NOT NULL THEN
            RAISE EXCEPTION
                'Gol/Fiorino nao utilizam cavalo associado.';
        END IF;


        IF p_km IS NULL THEN
            RAISE EXCEPTION
                'KM e obrigatorio no momento da transferencia.';
        END IF;


        IF p_km < 0 THEN
            RAISE EXCEPTION
                'KM informado e invalido.';
        END IF;

    END IF;


    -- ========================================================
    -- BASELINE ATUAL
    -- ========================================================

    SELECT *
    INTO v_baseline
    FROM custodia_baselines
    WHERE id =
        v_baseline_id;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Baseline atual nao localizado.';
    END IF;


    -- ========================================================
    -- FAST PATH / DIVERGENCIAS
    -- ========================================================

    IF p_sem_divergencias THEN

        IF jsonb_array_length(
            p_divergencias
        ) > 0
        THEN
            RAISE EXCEPTION
                'Transferencia sem alteracoes nao pode conter divergencias.';
        END IF;

    ELSE

        IF jsonb_array_length(
            p_divergencias
        ) = 0
        THEN
            RAISE EXCEPTION
                'Selecione ao menos um item alterado.';
        END IF;


        IF EXISTS (
            SELECT 1
            FROM (
                SELECT
                    elemento ->> 'item_id'
                        AS item_id,
                    COUNT(*) AS quantidade

                FROM jsonb_array_elements(
                    p_divergencias
                ) AS elemento

                GROUP BY
                    elemento ->> 'item_id'
            ) AS repetidos

            WHERE repetidos.quantidade >
                1
        )
        THEN
            RAISE EXCEPTION
                'O mesmo item foi informado mais de uma vez.';
        END IF;

    END IF;


    -- ========================================================
    -- VALIDAR TODAS AS DIVERGENCIAS ANTES DE GRAVAR
    -- ========================================================

    IF NOT p_sem_divergencias THEN

        FOR v_divergencia IN
            SELECT value
            FROM jsonb_array_elements(
                p_divergencias
            )
        LOOP

            BEGIN
                v_item_id :=
                    (
                        v_divergencia ->> 'item_id'
                    )::UUID;
            EXCEPTION
                WHEN OTHERS THEN
                    RAISE EXCEPTION
                        'Item de divergencia invalido.';
            END;


            SELECT elemento
            INTO v_item_base
            FROM jsonb_array_elements(
                COALESCE(
                    v_baseline.snapshot -> 'itens',
                    '[]'::JSONB
                )
            ) AS elemento
            WHERE elemento ->> 'item_id' =
                v_item_id::TEXT
            LIMIT 1;


            IF v_item_base IS NULL THEN
                RAISE EXCEPTION
                    'Item informado nao pertence ao baseline atual.';
            END IF;


            v_item_nome :=
                COALESCE(
                    v_item_base ->> 'item',
                    'Item'
                );


            v_resposta_atual :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'resposta_atual',
                            ''
                        )
                    ),
                    ''
                );


            IF v_resposta_atual NOT IN (
                'ok',
                'nao_ok',
                'nao_se_aplica'
            )
            THEN
                RAISE EXCEPTION
                    'Informe o estado atual do item %.',
                    v_item_nome;
            END IF;


            v_condicao :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'condicao_encontrada',
                            ''
                        )
                    ),
                    ''
                );


            IF
                v_condicao IS NULL
                OR LENGTH(v_condicao) < 2
            THEN
                RAISE EXCEPTION
                    'Informe a condicao encontrada no item %.',
                    v_item_nome;
            END IF;


            v_observacao_divergencia :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'observacao',
                            ''
                        )
                    ),
                    ''
                );


            IF
                v_observacao_divergencia IS NULL
                OR LENGTH(
                    v_observacao_divergencia
                ) < 3
            THEN
                RAISE EXCEPTION
                    'Observacao e obrigatoria no item %.',
                    v_item_nome;
            END IF;


            v_fotos :=
                COALESCE(
                    v_divergencia -> 'fotos',
                    '[]'::JSONB
                );


            IF
                jsonb_typeof(v_fotos) <> 'array'
                OR jsonb_array_length(v_fotos) = 0
            THEN
                RAISE EXCEPTION
                    'Foto e obrigatoria no item %.',
                    v_item_nome;
            END IF;

        END LOOP;

    END IF;


    -- ========================================================
    -- MOVIMENTO
    -- ========================================================

    INSERT INTO custodia_movimentacoes (
        ciclo_id,
        tipo,

        motorista_origem_id,
        motorista_destino_id,

        cavalo_origem_id,
        cavalo_destino_id,

        km,

        sem_divergencias,
        observacao,

        baseline_referencia_id,

        movimentado_em,
        movimentado_por
    )
    VALUES (
        p_ciclo_id,
        'transferencia',

        v_motorista_anterior,
        p_novo_motorista_id,

        v_cavalo_anterior,
        p_novo_cavalo_id,

        p_km,

        p_sem_divergencias,

        NULLIF(
            BTRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        ),

        v_baseline_id,

        NOW(),
        v_usuario
    )
    RETURNING id
    INTO v_movimentacao_id;


    -- ========================================================
    -- DIVERGENCIAS DO PERIODO ANTERIOR
    -- ========================================================

    IF NOT p_sem_divergencias THEN

        FOR v_divergencia IN
            SELECT value
            FROM jsonb_array_elements(
                p_divergencias
            )
        LOOP

            v_item_id :=
                (
                    v_divergencia ->> 'item_id'
                )::UUID;


            SELECT elemento
            INTO v_item_base
            FROM jsonb_array_elements(
                COALESCE(
                    v_baseline.snapshot -> 'itens',
                    '[]'::JSONB
                )
            ) AS elemento
            WHERE elemento ->> 'item_id' =
                v_item_id::TEXT
            LIMIT 1;


            v_item_nome :=
                COALESCE(
                    v_item_base ->> 'item',
                    'Item'
                );


            v_resposta_atual :=
                v_divergencia ->> 'resposta_atual';


            v_condicao :=
                BTRIM(
                    v_divergencia ->> 'condicao_encontrada'
                );


            v_observacao_divergencia :=
                BTRIM(
                    v_divergencia ->> 'observacao'
                );


            v_fotos :=
                v_divergencia -> 'fotos';


            v_referencia :=
                COALESCE(
                    v_item_base ->> 'resposta',
                    'sem registro'
                );


            IF
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_item_base ->> 'observacao',
                            ''
                        )
                    ),
                    ''
                )
                IS NOT NULL
            THEN

                v_referencia :=
                    v_referencia ||
                    ' - ' ||
                    (
                        v_item_base ->> 'observacao'
                    );

            END IF;


            -- =================================================
            -- OCORRENCIA NAO BLOQUEANTE
            --
            -- Custodiante vinculado = custodiante ANTERIOR.
            -- Ele representa o periodo em que a diferenca foi
            -- identificada, nao causalidade automatica.
            -- =================================================

            INSERT INTO ocorrencias (
                veiculo_id,
                item_id,

                descricao,

                gravidade,
                responsavel,

                status,
                bloqueante,
                status_tratativa,
                email_status,

                aberta_por,

                custodia_ciclo_id,
                custodia_movimentacao_id,
                custodia_baseline_id,
                custodia_custodiante_id,

                origem_operacional
            )
            VALUES (
                v_veiculo_id,
                v_item_id,

                'Divergencia identificada na transferencia de custodia. ' ||
                'Item: ' ||
                v_item_nome ||
                '. Estado de referencia: ' ||
                v_referencia ||
                '. Estado atual informado: ' ||
                v_resposta_atual ||
                '. Condicao encontrada: ' ||
                v_condicao ||
                '. Observacao: ' ||
                v_observacao_divergencia ||
                '. O custodiante vinculado representa quem estava com ' ||
                'o equipamento no periodo em que a divergencia foi ' ||
                'identificada. Este registro nao atribui causalidade ' ||
                'automaticamente.',

                'media',
                'frota',

                'aberta',
                FALSE,
                'nao_conformidade_aberta',
                'nao_enviado',

                v_usuario,

                p_ciclo_id,
                v_movimentacao_id,
                v_baseline_id,
                v_motorista_anterior,

                'custodia_transferencia'
            )
            RETURNING id
            INTO v_ocorrencia_id;


            INSERT INTO ocorrencia_historico (
                ocorrencia_id,
                status_anterior,
                status_novo,
                observacao,
                feito_por
            )
            VALUES (
                v_ocorrencia_id,
                NULL,
                'aberta',

                'Ocorrencia criada automaticamente por divergencia identificada na transferencia de custodia.',

                v_usuario
            );


            INSERT INTO custodia_divergencias (
                ciclo_id,
                movimentacao_id,

                item_id,
                defeito_id,

                condicao_referencia,
                condicao_encontrada,
                observacao,

                fotos,

                ocorrencia_id,
                baseline_referencia_id,

                registrado_por
            )
            VALUES (
                p_ciclo_id,
                v_movimentacao_id,

                v_item_id,
                NULL,

                v_referencia,
                v_condicao,
                v_observacao_divergencia,

                v_fotos,

                v_ocorrencia_id,
                v_baseline_id,

                v_usuario
            );


            -- =================================================
            -- EVIDENCIAS
            -- =================================================

            FOR v_foto IN
                SELECT value
                FROM jsonb_array_elements(
                    v_fotos
                )
            LOOP

                IF
                    NULLIF(
                        BTRIM(
                            COALESCE(
                                v_foto ->> 'storage_path',
                                ''
                            )
                        ),
                        ''
                    )
                    IS NULL
                THEN
                    RAISE EXCEPTION
                        'Foto invalida no item %.',
                        v_item_nome;
                END IF;


                INSERT INTO checklist_fotos (
                    checklist_id,
                    resposta_id,
                    ocorrencia_id,

                    storage_path,
                    nome_original,
                    tamanho_bytes,
                    mime_type,

                    descricao,
                    enviado_por
                )
                VALUES (
                    NULL,
                    NULL,
                    v_ocorrencia_id,

                    v_foto ->> 'storage_path',

                    COALESCE(
                        NULLIF(
                            v_foto ->> 'nome_original',
                            ''
                        ),
                        'evidencia-transferencia'
                    ),

                    CASE
                        WHEN COALESCE(
                            v_foto ->> 'tamanho_bytes',
                            ''
                        ) ~ '^[0-9]+$'
                        THEN
                            (
                                v_foto ->> 'tamanho_bytes'
                            )::BIGINT
                        ELSE
                            NULL
                    END,

                    NULLIF(
                        v_foto ->> 'mime_type',
                        ''
                    ),

                    'Evidencia de divergencia identificada na transferencia de custodia.',

                    v_usuario
                );

            END LOOP;


            v_total_ocorrencias :=
                v_total_ocorrencias + 1;

        END LOOP;

    END IF;


    -- ========================================================
    -- KM GOL / FIORINO
    -- ========================================================

    IF p_km IS NOT NULL THEN

        SELECT km_atual
        INTO v_km_atual
        FROM veiculos
        WHERE id =
            v_veiculo_id
        FOR UPDATE;


        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Veiculo nao encontrado para atualizar KM.';
        END IF;


        IF
            v_km_atual IS NOT NULL
            AND p_km < v_km_atual
        THEN
            RAISE EXCEPTION
                'KM da transferencia (%) e menor que o KM atual (%).',
                p_km,
                v_km_atual;
        END IF;


        IF
            v_km_atual IS DISTINCT FROM
            p_km
        THEN

            UPDATE veiculos
            SET km_atual =
                p_km
            WHERE id =
                v_veiculo_id;


            INSERT INTO veiculo_km_historico (
                veiculo_id,
                km_anterior,
                km_novo,
                origem,
                origem_id,
                registrado_por
            )
            VALUES (
                v_veiculo_id,
                v_km_atual,
                p_km,
                'custodia_transferencia',
                v_movimentacao_id,
                v_usuario
            );

        END IF;

    END IF;


    -- ========================================================
    -- GERAR NOVO SNAPSHOT
    -- ========================================================

    v_snapshot_novo :=
        gerar_snapshot_transferencia_custodia(
            v_baseline_id,
            p_divergencias,
            v_movimentacao_id,
            p_novo_motorista_id,
            p_novo_cavalo_id,
            p_km
        );


    v_nova_versao :=
        v_baseline.versao + 1;


    v_fingerprint_payload :=
        JSONB_BUILD_OBJECT(
            'versao',
                v_nova_versao,
            'tipo',
                'transferencia',
            'baseline_anterior_id',
                v_baseline_id,
            'custodiante_id',
                p_novo_motorista_id,
            'cavalo_id',
                p_novo_cavalo_id,
            'km',
                p_km,
            'snapshot',
                v_snapshot_novo
        );


    v_fingerprint :=
        ENCODE(
            DIGEST(
                CONVERT_TO(
                    v_fingerprint_payload::TEXT,
                    'UTF8'
                ),
                'sha256'
            ),
            'hex'
        );


    -- ========================================================
    -- BASELINE N+1
    -- ========================================================

    INSERT INTO custodia_baselines (
        ciclo_id,
        movimentacao_id,
        checklist_id,

        baseline_anterior_id,

        versao,
        tipo,

        custodiante_id,
        cavalo_id,
        km,

        snapshot,
        fingerprint,

        criado_por
    )
    VALUES (
        p_ciclo_id,
        v_movimentacao_id,
        NULL,

        v_baseline_id,

        v_nova_versao,
        'transferencia',

        p_novo_motorista_id,
        p_novo_cavalo_id,
        p_km,

        v_snapshot_novo,
        v_fingerprint,

        v_usuario
    )
    RETURNING id
    INTO v_novo_baseline_id;


    -- ========================================================
    -- MOVIMENTO PASSA A APONTAR PARA OS DOIS BASELINES
    -- ========================================================

    UPDATE custodia_movimentacoes
    SET
        baseline_referencia_id =
            v_baseline_id,

        baseline_gerado_id =
            v_novo_baseline_id
    WHERE id =
        v_movimentacao_id;


    -- ========================================================
    -- CICLO CONTINUA ABERTO
    -- ========================================================

    UPDATE ciclos_custodia
    SET
        custodiante_atual_id =
            p_novo_motorista_id,

        cavalo_atual_id =
            p_novo_cavalo_id,

        baseline_atual_id =
            v_novo_baseline_id,

        atualizado_em =
            NOW()

    WHERE id =
        p_ciclo_id;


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
        v_veiculo_id,
        v_setor_id,
        v_modulo_id,

        'custodia_transferencia',
        'Transferencia de custodia',

        CASE
            WHEN p_sem_divergencias
            THEN
                'Custodia transferida sem alteracoes informadas em relacao ao baseline anterior.'
            ELSE
                'Custodia transferida com ' ||
                v_total_ocorrencias::TEXT ||
                ' divergencia(s) registrada(s).'
        END,

        'custodia',
        v_movimentacao_id,

        p_km,
        v_usuario,
        NOW(),

        JSONB_BUILD_OBJECT(
            'ciclo_id',
                p_ciclo_id,

            'baseline_anterior_id',
                v_baseline_id,

            'baseline_novo_id',
                v_novo_baseline_id,

            'baseline_versao',
                v_nova_versao,

            'custodiante_anterior_id',
                v_motorista_anterior,

            'custodiante_novo_id',
                p_novo_motorista_id,

            'cavalo_anterior_id',
                v_cavalo_anterior,

            'cavalo_novo_id',
                p_novo_cavalo_id,

            'sem_divergencias',
                p_sem_divergencias,

            'ocorrencias_criadas',
                v_total_ocorrencias
        )
    );


    RETURN JSONB_BUILD_OBJECT(
        'ciclo_id',
            p_ciclo_id,

        'movimentacao_id',
            v_movimentacao_id,

        'baseline_anterior_id',
            v_baseline_id,

        'baseline_novo_id',
            v_novo_baseline_id,

        'baseline_versao',
            v_nova_versao,

        'novo_custodiante_id',
            p_novo_motorista_id,

        'novo_cavalo_id',
            p_novo_cavalo_id,

        'km',
            p_km,

        'sem_divergencias',
            p_sem_divergencias,

        'ocorrencias_criadas',
            v_total_ocorrencias
    );

END;

$$;


REVOKE ALL
ON FUNCTION transferir_ciclo_custodia_comparativo(
    UUID,
    UUID,
    UUID,
    BOOLEAN,
    INTEGER,
    JSONB,
    TEXT
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION transferir_ciclo_custodia_comparativo(
    UUID,
    UUID,
    UUID,
    BOOLEAN,
    INTEGER,
    JSONB,
    TEXT
)
TO authenticated;


-- ============================================================
-- 4. COMPATIBILIDADE COM A ACTION ANTIGA
--
-- A assinatura antiga continua existindo.
--
-- Entretanto:
-- - sem divergencias => usa o novo motor e cria baseline;
-- - com divergencias sem detalhes => bloqueia.
--
-- Assim nao existe mais transferencia que deixe o baseline antigo
-- como baseline atual.
-- ============================================================

CREATE OR REPLACE FUNCTION
transferir_ciclo_custodia(
    p_ciclo_id UUID,
    p_novo_motorista_id UUID,
    p_novo_cavalo_id UUID DEFAULT NULL,
    p_sem_divergencias BOOLEAN DEFAULT TRUE,
    p_km INTEGER DEFAULT NULL,
    p_observacao TEXT DEFAULT NULL
)

RETURNS UUID

LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_resultado JSONB;

BEGIN

    IF NOT p_sem_divergencias THEN
        RAISE EXCEPTION
            'Transferencia com divergencias exige o fluxo comparativo.';
    END IF;


    v_resultado :=
        transferir_ciclo_custodia_comparativo(
            p_ciclo_id,
            p_novo_motorista_id,
            p_novo_cavalo_id,
            TRUE,
            p_km,
            '[]'::JSONB,
            p_observacao
        );


    RETURN
        (
            v_resultado ->> 'movimentacao_id'
        )::UUID;

END;

$$;


REVOKE ALL
ON FUNCTION transferir_ciclo_custodia(
    UUID,
    UUID,
    UUID,
    BOOLEAN,
    INTEGER,
    TEXT
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION transferir_ciclo_custodia(
    UUID,
    UUID,
    UUID,
    BOOLEAN,
    INTEGER,
    TEXT
)
TO authenticated;


COMMIT;