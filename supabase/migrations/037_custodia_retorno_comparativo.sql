BEGIN;

-- ============================================================
-- P5.6-D7
-- RETORNO COMPARATIVO DE CUSTODIA
-- ============================================================

ALTER TABLE ciclos_custodia
    ADD COLUMN km_percorrido INTEGER
    CHECK (
        km_percorrido IS NULL
        OR km_percorrido >= 0
    );


ALTER TABLE ocorrencias
    ADD COLUMN custodia_ciclo_id UUID
        REFERENCES ciclos_custodia(id)
        ON DELETE SET NULL,
    ADD COLUMN custodia_movimentacao_id UUID
        REFERENCES custodia_movimentacoes(id)
        ON DELETE SET NULL,
    ADD COLUMN custodia_baseline_id UUID
        REFERENCES custodia_baselines(id)
        ON DELETE SET NULL,
    ADD COLUMN custodia_custodiante_id UUID
        REFERENCES motoristas(id)
        ON DELETE SET NULL,
    ADD COLUMN origem_operacional TEXT;


CREATE INDEX idx_ocorrencias_custodia_ciclo
    ON ocorrencias(custodia_ciclo_id);


CREATE INDEX idx_ocorrencias_custodia_movimento
    ON ocorrencias(custodia_movimentacao_id);


-- ============================================================
-- LISTAR CUSTODIAS ABERTAS
-- ============================================================

CREATE OR REPLACE FUNCTION
listar_custodias_abertas_retorno()

RETURNS TABLE (
    ciclo_id UUID,
    veiculo_id UUID,
    placa TEXT,
    codigo_frota TEXT,
    perfil_codigo TEXT,
    perfil_nome TEXT,
    custodiante_id UUID,
    custodiante_nome TEXT,
    cavalo_id UUID,
    cavalo_placa TEXT,
    km_saida INTEGER,
    aberto_em TIMESTAMPTZ,
    baseline_id UUID
)

LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public

AS $$

BEGIN

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    RETURN QUERY

    SELECT
        cc.id,
        cc.veiculo_id,
        v.placa,
        v.codigo_frota,
        cp.codigo,
        cp.nome,
        cc.custodiante_atual_id,
        m.nome,
        cc.cavalo_atual_id,
        cavalo.placa,
        cc.km_saida,
        cc.aberto_em,
        cc.baseline_atual_id

    FROM ciclos_custodia cc

    JOIN veiculos v
      ON v.id = cc.veiculo_id

    JOIN checklist_perfis cp
      ON cp.id = cc.checklist_perfil_id

    LEFT JOIN motoristas m
      ON m.id = cc.custodiante_atual_id

    LEFT JOIN veiculos cavalo
      ON cavalo.id = cc.cavalo_atual_id

    WHERE cc.status = 'aberto'
      AND cc.baseline_atual_id IS NOT NULL

    ORDER BY cc.aberto_em ASC;

END;

$$;


REVOKE ALL
ON FUNCTION listar_custodias_abertas_retorno()
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION listar_custodias_abertas_retorno()
TO authenticated;


-- ============================================================
-- PREPARAR RETORNO
-- ============================================================

CREATE OR REPLACE FUNCTION
preparar_retorno_custodia(
    p_ciclo_id UUID
)

RETURNS JSONB

LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_ciclo ciclos_custodia%ROWTYPE;
    v_baseline custodia_baselines%ROWTYPE;

    v_perfil_codigo TEXT;
    v_perfil_nome TEXT;

    v_placa TEXT;
    v_codigo_frota TEXT;

    v_custodiante_nome TEXT;
    v_cavalo_placa TEXT;

BEGIN

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    SELECT *
    INTO v_ciclo
    FROM ciclos_custodia
    WHERE id = p_ciclo_id
      AND status = 'aberto';


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Custodia aberta nao encontrada.';
    END IF;


    IF v_ciclo.baseline_atual_id IS NULL THEN
        RAISE EXCEPTION
            'Custodia sem baseline atual.';
    END IF;


    SELECT
        cp.codigo,
        cp.nome,
        v.placa,
        v.codigo_frota,
        motorista.nome,
        cavalo.placa

    INTO
        v_perfil_codigo,
        v_perfil_nome,
        v_placa,
        v_codigo_frota,
        v_custodiante_nome,
        v_cavalo_placa

    FROM checklist_perfis cp

    JOIN veiculos v
      ON v.id = v_ciclo.veiculo_id

    LEFT JOIN motoristas motorista
      ON motorista.id = v_ciclo.custodiante_atual_id

    LEFT JOIN veiculos cavalo
      ON cavalo.id = v_ciclo.cavalo_atual_id

    WHERE cp.id = v_ciclo.checklist_perfil_id;


    SELECT *
    INTO v_baseline
    FROM custodia_baselines
    WHERE id = v_ciclo.baseline_atual_id;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Baseline atual nao localizado.';
    END IF;


    RETURN JSONB_BUILD_OBJECT(
        'ciclo_id',
            v_ciclo.id,
        'veiculo_id',
            v_ciclo.veiculo_id,
        'placa',
            v_placa,
        'codigo_frota',
            v_codigo_frota,
        'perfil_codigo',
            v_perfil_codigo,
        'perfil_nome',
            v_perfil_nome,
        'custodiante_id',
            v_ciclo.custodiante_atual_id,
        'custodiante_nome',
            v_custodiante_nome,
        'cavalo_id',
            v_ciclo.cavalo_atual_id,
        'cavalo_placa',
            v_cavalo_placa,
        'km_saida',
            v_ciclo.km_saida,
        'aberto_em',
            v_ciclo.aberto_em,
        'baseline_id',
            v_baseline.id,
        'baseline_versao',
            v_baseline.versao,
        'baseline_fingerprint',
            v_baseline.fingerprint,
        'exige_km_retorno',
            (
                v_perfil_codigo IN (
                    'veiculo_leve_gol',
                    'veiculo_leve_fiorino'
                )
            ),
        'itens',
            COALESCE(
                v_baseline.snapshot -> 'itens',
                '[]'::JSONB
            ),
        'pendencias_existentes',
            COALESCE(
                v_baseline.snapshot -> 'pendencias_existentes',
                '[]'::JSONB
            )
    );

END;

$$;


REVOKE ALL
ON FUNCTION preparar_retorno_custodia(UUID)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION preparar_retorno_custodia(UUID)
TO authenticated;


-- ============================================================
-- REGISTRAR RETORNO
-- ============================================================

CREATE OR REPLACE FUNCTION
registrar_retorno_custodia(
    p_ciclo_id UUID,
    p_km_retorno INTEGER DEFAULT NULL,
    p_sem_divergencias BOOLEAN DEFAULT TRUE,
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

    v_custodiante_id UUID;
    v_cavalo_id UUID;
    v_aberto_por UUID;

    v_km_saida INTEGER;
    v_km_atual INTEGER;
    v_km_percorrido INTEGER;

    v_baseline_id UUID;
    v_snapshot JSONB;

    v_movimentacao_id UUID;

    v_divergencia JSONB;
    v_item_id UUID;
    v_item_base JSONB;

    v_item_nome TEXT;
    v_condicao_referencia TEXT;
    v_condicao_encontrada TEXT;
    v_observacao_divergencia TEXT;

    v_fotos JSONB;
    v_foto JSONB;

    v_ocorrencia_id UUID;

    v_total_ocorrencias INTEGER := 0;

BEGIN

    v_usuario := auth.uid();


    IF v_usuario IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    p_divergencias :=
        COALESCE(
            p_divergencias,
            '[]'::JSONB
        );


    IF jsonb_typeof(p_divergencias) <> 'array' THEN
        RAISE EXCEPTION
            'Lista de divergencias invalida.';
    END IF;


    SELECT
        cc.veiculo_id,
        cp.codigo,
        cp.controlador_modulo_id,
        modulo.setor_id,
        cc.custodiante_atual_id,
        cc.cavalo_atual_id,
        cc.aberto_por,
        cc.km_saida,
        cc.baseline_atual_id

    INTO
        v_veiculo_id,
        v_perfil_codigo,
        v_modulo_id,
        v_setor_id,
        v_custodiante_id,
        v_cavalo_id,
        v_aberto_por,
        v_km_saida,
        v_baseline_id

    FROM ciclos_custodia cc

    JOIN checklist_perfis cp
      ON cp.id = cc.checklist_perfil_id

    LEFT JOIN modulos modulo
      ON modulo.id = cp.controlador_modulo_id

    WHERE cc.id = p_ciclo_id
      AND cc.status = 'aberto'

    FOR UPDATE OF cc;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Custodia aberta nao encontrada.';
    END IF;


    IF v_baseline_id IS NULL THEN
        RAISE EXCEPTION
            'Custodia sem baseline de referencia.';
    END IF;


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
            'Usuario sem permissao para registrar retorno.';
    END IF;


    SELECT snapshot
    INTO v_snapshot
    FROM custodia_baselines
    WHERE id = v_baseline_id;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Baseline de referencia nao encontrado.';
    END IF;


    -- ========================================================
    -- KM
    -- ========================================================

    IF v_perfil_codigo IN (
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'
    )
    THEN

        IF p_km_retorno IS NULL THEN
            RAISE EXCEPTION
                'KM de retorno e obrigatorio para Gol/Fiorino.';
        END IF;


        IF p_km_retorno < 0 THEN
            RAISE EXCEPTION
                'KM de retorno invalido.';
        END IF;


        IF
            v_km_saida IS NOT NULL
            AND p_km_retorno < v_km_saida
        THEN
            RAISE EXCEPTION
                'KM de retorno nao pode ser menor que o KM de saida.';
        END IF;


        v_km_percorrido :=
            CASE
                WHEN v_km_saida IS NULL
                    THEN NULL
                ELSE
                    p_km_retorno - v_km_saida
            END;

    ELSE

        IF p_km_retorno IS NOT NULL THEN
            RAISE EXCEPTION
                'P4 nao possui hodometro proprio.';
        END IF;


        v_km_percorrido := NULL;

    END IF;


    -- ========================================================
    -- SEM ALTERACOES x COM ALTERACOES
    -- ========================================================

    IF p_sem_divergencias THEN

        IF jsonb_array_length(p_divergencias) > 0 THEN
            RAISE EXCEPTION
                'Retorno sem alteracoes nao pode conter divergencias.';
        END IF;

    ELSE

        IF jsonb_array_length(p_divergencias) = 0 THEN
            RAISE EXCEPTION
                'Selecione ao menos um item alterado.';
        END IF;


        IF EXISTS (
            SELECT 1
            FROM (
                SELECT
                    elemento ->> 'item_id' AS item_id,
                    COUNT(*) AS quantidade
                FROM jsonb_array_elements(
                    p_divergencias
                ) AS elemento
                GROUP BY
                    elemento ->> 'item_id'
            ) AS repetidos
            WHERE repetidos.quantidade > 1
        )
        THEN
            RAISE EXCEPTION
                'O mesmo item foi informado mais de uma vez.';
        END IF;

    END IF;


    -- ========================================================
    -- MOVIMENTACAO
    -- ========================================================

    INSERT INTO custodia_movimentacoes (
        ciclo_id,
        tipo,
        motorista_origem_id,
        cavalo_origem_id,
        km,
        sem_divergencias,
        observacao,
        baseline_referencia_id,
        movimentado_em,
        movimentado_por
    )
    VALUES (
        p_ciclo_id,
        'retorno',
        v_custodiante_id,
        v_cavalo_id,
        p_km_retorno,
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
    -- DIVERGENCIAS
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
                    v_snapshot -> 'itens',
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


            v_condicao_encontrada :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_divergencia ->> 'condicao_encontrada',
                            ''
                        )
                    ),
                    ''
                );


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


            v_fotos :=
                COALESCE(
                    v_divergencia -> 'fotos',
                    '[]'::JSONB
                );


            IF
                v_condicao_encontrada IS NULL
                OR LENGTH(v_condicao_encontrada) < 2
            THEN
                RAISE EXCEPTION
                    'Informe a condicao encontrada no item %.',
                    v_item_nome;
            END IF;


            IF
                v_observacao_divergencia IS NULL
                OR LENGTH(v_observacao_divergencia) < 3
            THEN
                RAISE EXCEPTION
                    'Observacao e obrigatoria no item %.',
                    v_item_nome;
            END IF;


            IF
                jsonb_typeof(v_fotos) <> 'array'
                OR jsonb_array_length(v_fotos) = 0
            THEN
                RAISE EXCEPTION
                    'Foto e obrigatoria no item %.',
                    v_item_nome;
            END IF;


            v_condicao_referencia :=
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

                v_condicao_referencia :=
                    v_condicao_referencia ||
                    ' - ' ||
                    (
                        v_item_base ->> 'observacao'
                    );

            END IF;


            -- =================================================
            -- OCORRENCIA
            --
            -- Responsavel = Frota significa responsavel pela
            -- tratativa, e NAO causador do dano.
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

                'Divergencia de custodia identificada no retorno. ' ||
                'Item: ' ||
                v_item_nome ||
                '. Estado de referencia: ' ||
                v_condicao_referencia ||
                '. Estado encontrado: ' ||
                v_condicao_encontrada ||
                '. Observacao: ' ||
                v_observacao_divergencia ||
                '. O custodiante registrado representa quem estava ' ||
                'com o equipamento no periodo em que a divergencia ' ||
                'foi identificada. Este registro nao atribui ' ||
                'causalidade automaticamente.',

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
                v_custodiante_id,
                'custodia_retorno'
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
                'Ocorrencia criada automaticamente por divergencia identificada no retorno de custodia.',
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
                v_condicao_referencia,
                v_condicao_encontrada,
                v_observacao_divergencia,
                v_fotos,
                v_ocorrencia_id,
                v_baseline_id,
                v_usuario
            );


            -- =================================================
            -- FOTOS DA OCORRENCIA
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
                        'evidencia-retorno'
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
                    'Evidencia de divergencia identificada no retorno de custodia.',
                    v_usuario
                );

            END LOOP;


            v_total_ocorrencias :=
                v_total_ocorrencias + 1;

        END LOOP;

    END IF;


    -- ========================================================
    -- ATUALIZAR KM
    -- ========================================================

    IF p_km_retorno IS NOT NULL THEN

        SELECT km_atual
        INTO v_km_atual
        FROM veiculos
        WHERE id = v_veiculo_id
        FOR UPDATE;


        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Veiculo nao encontrado para atualizar KM.';
        END IF;


        IF
            v_km_atual IS NOT NULL
            AND p_km_retorno < v_km_atual
        THEN
            RAISE EXCEPTION
                'KM de retorno (%) e menor que o KM atual (%).',
                p_km_retorno,
                v_km_atual;
        END IF;


        IF
            v_km_atual IS DISTINCT FROM
            p_km_retorno
        THEN

            UPDATE veiculos
            SET km_atual =
                p_km_retorno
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
                p_km_retorno,
                'custodia_retorno',
                v_movimentacao_id,
                v_usuario
            );

        END IF;

    END IF;


    -- ========================================================
    -- ENCERRAR CICLO
    -- ========================================================

    UPDATE ciclos_custodia
    SET
        status =
            'encerrado',
        km_retorno =
            p_km_retorno,
        km_percorrido =
            v_km_percorrido,
        retorno_sem_divergencias =
            p_sem_divergencias,
        observacao_retorno =
            NULLIF(
                BTRIM(
                    COALESCE(
                        p_observacao,
                        ''
                    )
                ),
                ''
            ),
        encerrado_em =
            NOW(),
        encerrado_por =
            v_usuario,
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
        'custodia_retorno',
        'Retorno de custodia',

        CASE
            WHEN p_sem_divergencias
            THEN
                'Equipamento devolvido sem alteracoes informadas em relacao ao baseline de custodia.'
            ELSE
                'Equipamento devolvido com ' ||
                v_total_ocorrencias::TEXT ||
                ' divergencia(s) registrada(s).'
        END,

        'custodia',
        v_movimentacao_id,
        p_km_retorno,
        v_usuario,
        NOW(),

        JSONB_BUILD_OBJECT(
            'ciclo_id',
                p_ciclo_id,
            'baseline_id',
                v_baseline_id,
            'custodiante_id',
                v_custodiante_id,
            'cavalo_id',
                v_cavalo_id,
            'sem_divergencias',
                p_sem_divergencias,
            'ocorrencias_criadas',
                v_total_ocorrencias,
            'km_saida',
                v_km_saida,
            'km_retorno',
                p_km_retorno,
            'km_percorrido',
                v_km_percorrido
        )
    );


    RETURN JSONB_BUILD_OBJECT(
        'ciclo_id',
            p_ciclo_id,
        'movimentacao_id',
            v_movimentacao_id,
        'sem_divergencias',
            p_sem_divergencias,
        'ocorrencias_criadas',
            v_total_ocorrencias,
        'km_retorno',
            p_km_retorno,
        'km_percorrido',
            v_km_percorrido
    );

END;

$$;


REVOKE ALL
ON FUNCTION registrar_retorno_custodia(
    UUID,
    INTEGER,
    BOOLEAN,
    JSONB,
    TEXT
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION registrar_retorno_custodia(
    UUID,
    INTEGER,
    BOOLEAN,
    JSONB,
    TEXT
)
TO authenticated;


COMMIT;