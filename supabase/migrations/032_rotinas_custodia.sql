-- ============================================================
-- TRZ FROTA
-- MIGRATION 032
-- ROTINAS PREVENTIVAS + CUSTODIA OPERACIONAL
--
-- DEPENDE DA 031.
--
-- PRINCIPIOS:
--
-- CHECKLIST
--   inspeciona o estado do equipamento.
--
-- ROTINA
--   administra o que precisa ser feito e quando.
--
-- CUSTODIA
--   registra quem esta com o equipamento.
--
-- OS
--   trata tecnicamente os problemas.
--
-- REGISTRO DE VIDA
--   consolida o historico.
--
-- IMPORTANTE:
-- rotina vencida NAO bloqueia automaticamente o veiculo.
-- ============================================================


-- ============================================================
-- 1. PERMISSAO POR MODULO
-- ============================================================

CREATE OR REPLACE FUNCTION usuario_tem_modulo_id(
    p_modulo_id UUID,
    p_acao TEXT DEFAULT 'visualizar'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN

    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;


    IF EXISTS (
        SELECT 1
        FROM usuarios_perfis up
        WHERE up.user_id = auth.uid()
          AND up.ativo = TRUE
          AND up.perfil = 'admin'
    ) THEN
        RETURN TRUE;
    END IF;


    RETURN EXISTS (
        SELECT 1

        FROM usuario_modulos um

        WHERE um.user_id = auth.uid()
          AND um.modulo_id = p_modulo_id
          AND um.ativo = TRUE
          AND um.pode_visualizar = TRUE

          AND CASE p_acao

              WHEN 'criar'
                  THEN um.pode_criar

              WHEN 'editar'
                  THEN um.pode_editar

              WHEN 'aprovar'
                  THEN um.pode_aprovar

              WHEN 'excluir'
                  THEN um.pode_excluir

              ELSE TRUE
          END
    );

END;
$$;


CREATE OR REPLACE FUNCTION usuario_tem_modulo_codigo(
    p_codigo TEXT,
    p_acao TEXT DEFAULT 'visualizar'
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$

    SELECT usuario_tem_modulo_id(
        (
            SELECT m.id
            FROM modulos m
            WHERE m.codigo = p_codigo
              AND m.ativo = TRUE
            LIMIT 1
        ),
        p_acao
    );

$$;


-- ============================================================
-- 2. DEFINICAO DE ROTINAS
-- ============================================================

CREATE TABLE rotinas_preventivas (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo TEXT
        NOT NULL
        UNIQUE,

    nome TEXT
        NOT NULL,

    descricao TEXT,

    checklist_perfil_id UUID
        NOT NULL
        REFERENCES checklist_perfis(id)
        ON DELETE CASCADE,

    -- modulo que administra a rotina na tela
    modulo_gestor_id UUID
        NOT NULL
        REFERENCES modulos(id),

    -- modulo que normalmente executa a atividade
    modulo_executor_id UUID
        REFERENCES modulos(id),

    periodicidade_tipo TEXT
        NOT NULL
        CHECK (
            periodicidade_tipo IN (
                'dias',
                'km'
            )
        ),

    intervalo_dias INTEGER
        CHECK (
            intervalo_dias IS NULL
            OR intervalo_dias > 0
        ),

    intervalo_km INTEGER
        CHECK (
            intervalo_km IS NULL
            OR intervalo_km > 0
        ),

    exige_intervalo_individual BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    antecedencia_alerta_dias INTEGER
        NOT NULL
        DEFAULT 3
        CHECK (
            antecedencia_alerta_dias >= 0
        ),

    antecedencia_alerta_km INTEGER
        NOT NULL
        DEFAULT 2000
        CHECK (
            antecedencia_alerta_km >= 0
        ),

    exige_evidencia BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    ativo BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    CHECK (

        (
            periodicidade_tipo = 'dias'

            AND (
                intervalo_dias IS NOT NULL
                OR exige_intervalo_individual = TRUE
            )
        )

        OR

        (
            periodicidade_tipo = 'km'

            AND (
                intervalo_km IS NOT NULL
                OR exige_intervalo_individual = TRUE
            )
        )
    )
);


CREATE INDEX idx_rotinas_preventivas_perfil
    ON rotinas_preventivas(
        checklist_perfil_id
    );


CREATE INDEX idx_rotinas_preventivas_gestor
    ON rotinas_preventivas(
        modulo_gestor_id
    );


CREATE INDEX idx_rotinas_preventivas_executor
    ON rotinas_preventivas(
        modulo_executor_id
    );


-- ============================================================
-- 3. RELOGIO DA ROTINA POR VEICULO
-- ============================================================

CREATE TABLE rotinas_veiculo (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    veiculo_id UUID
        NOT NULL
        REFERENCES veiculos(id)
        ON DELETE CASCADE,

    rotina_id UUID
        NOT NULL
        REFERENCES rotinas_preventivas(id)
        ON DELETE CASCADE,

    ativo BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    -- permite ajustar um veiculo especifico
    intervalo_dias_override INTEGER
        CHECK (
            intervalo_dias_override IS NULL
            OR intervalo_dias_override > 0
        ),

    intervalo_km_override INTEGER
        CHECK (
            intervalo_km_override IS NULL
            OR intervalo_km_override > 0
        ),

    -- primeiro marco confiavel
    base_calculo_em TIMESTAMPTZ,

    base_calculo_km INTEGER
        CHECK (
            base_calculo_km IS NULL
            OR base_calculo_km >= 0
        ),

    ultima_execucao_em TIMESTAMPTZ,

    ultima_execucao_km INTEGER
        CHECK (
            ultima_execucao_km IS NULL
            OR ultima_execucao_km >= 0
        ),

    proxima_execucao_em TIMESTAMPTZ,

    proxima_execucao_km INTEGER
        CHECK (
            proxima_execucao_km IS NULL
            OR proxima_execucao_km >= 0
        ),

    observacao TEXT,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        veiculo_id,
        rotina_id
    )
);


CREATE INDEX idx_rotinas_veiculo_veiculo
    ON rotinas_veiculo(
        veiculo_id
    );


CREATE INDEX idx_rotinas_veiculo_proxima_data
    ON rotinas_veiculo(
        proxima_execucao_em
    );


CREATE INDEX idx_rotinas_veiculo_proximo_km
    ON rotinas_veiculo(
        proxima_execucao_km
    );


-- ============================================================
-- 4. HISTORICO DE EXECUCOES
-- ============================================================

CREATE TABLE rotina_execucoes (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    rotina_veiculo_id UUID
        NOT NULL
        REFERENCES rotinas_veiculo(id)
        ON DELETE RESTRICT,

    veiculo_id UUID
        NOT NULL
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    rotina_id UUID
        NOT NULL
        REFERENCES rotinas_preventivas(id)
        ON DELETE RESTRICT,

    executado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    km INTEGER
        CHECK (
            km IS NULL
            OR km >= 0
        ),

    resultado TEXT
        NOT NULL
        DEFAULT 'concluida'
        CHECK (
            resultado IN (
                'concluida',
                'concluida_com_observacao'
            )
        ),

    observacao TEXT,

    evidencias JSONB
        NOT NULL
        DEFAULT '[]'::JSONB
        CHECK (
            jsonb_typeof(evidencias) = 'array'
        ),

    executado_por UUID
        DEFAULT auth.uid(),

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX idx_rotina_execucoes_veiculo
    ON rotina_execucoes(
        veiculo_id,
        executado_em DESC
    );


CREATE INDEX idx_rotina_execucoes_rotina
    ON rotina_execucoes(
        rotina_id,
        executado_em DESC
    );


-- ============================================================
-- 5. HISTORICO DE KM
-- ============================================================

CREATE TABLE veiculo_km_historico (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    veiculo_id UUID
        NOT NULL
        REFERENCES veiculos(id)
        ON DELETE CASCADE,

    km_anterior INTEGER,

    km_novo INTEGER
        NOT NULL
        CHECK (
            km_novo >= 0
        ),

    origem TEXT
        NOT NULL
        CHECK (
            origem IN (
                'checklist_base',
                'checklist_periodico',
                'checklist_operacional',
                'custodia_saida',
                'custodia_transferencia',
                'custodia_retorno',
                'rotina',
                'manutencao',
                'manual'
            )
        ),

    origem_id UUID,

    registrado_por UUID
        DEFAULT auth.uid(),

    registrado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX idx_veiculo_km_historico
    ON veiculo_km_historico(
        veiculo_id,
        registrado_em DESC
    );


-- ============================================================
-- 6. CICLO DE CUSTODIA
-- ============================================================

CREATE TABLE ciclos_custodia (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    veiculo_id UUID
        NOT NULL
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    checklist_perfil_id UUID
        NOT NULL
        REFERENCES checklist_perfis(id)
        ON DELETE RESTRICT,

    -- snapshot imutavel de como saiu
    checklist_saida_id UUID
        NOT NULL
        REFERENCES checklists(id)
        ON DELETE RESTRICT,

    status TEXT
        NOT NULL
        DEFAULT 'aberto'
        CHECK (
            status IN (
                'aberto',
                'encerrado'
            )
        ),

    custodiante_atual_id UUID
        REFERENCES motoristas(id)
        ON DELETE RESTRICT,

    -- importante para carretas
    cavalo_atual_id UUID
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    km_saida INTEGER
        CHECK (
            km_saida IS NULL
            OR km_saida >= 0
        ),

    km_retorno INTEGER
        CHECK (
            km_retorno IS NULL
            OR km_retorno >= 0
        ),

    retorno_sem_divergencias BOOLEAN,

    observacao_saida TEXT,

    observacao_retorno TEXT,

    aberto_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    aberto_por UUID
        DEFAULT auth.uid(),

    encerrado_em TIMESTAMPTZ,

    encerrado_por UUID,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE UNIQUE INDEX ux_ciclo_custodia_aberto_veiculo
    ON ciclos_custodia(
        veiculo_id
    )
    WHERE status = 'aberto';


CREATE INDEX idx_ciclos_custodia_custodiante
    ON ciclos_custodia(
        custodiante_atual_id
    )
    WHERE status = 'aberto';


CREATE INDEX idx_ciclos_custodia_cavalo
    ON ciclos_custodia(
        cavalo_atual_id
    )
    WHERE status = 'aberto';


-- ============================================================
-- 7. MOVIMENTACOES DE CUSTODIA
-- ============================================================

CREATE TABLE custodia_movimentacoes (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    ciclo_id UUID
        NOT NULL
        REFERENCES ciclos_custodia(id)
        ON DELETE CASCADE,

    tipo TEXT
        NOT NULL
        CHECK (
            tipo IN (
                'saida',
                'transferencia',
                'retorno'
            )
        ),

    motorista_origem_id UUID
        REFERENCES motoristas(id)
        ON DELETE RESTRICT,

    motorista_destino_id UUID
        REFERENCES motoristas(id)
        ON DELETE RESTRICT,

    cavalo_origem_id UUID
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    cavalo_destino_id UUID
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    km INTEGER
        CHECK (
            km IS NULL
            OR km >= 0
        ),

    sem_divergencias BOOLEAN,

    observacao TEXT,

    movimentado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    movimentado_por UUID
        DEFAULT auth.uid()
);


CREATE INDEX idx_custodia_movimentacoes_ciclo
    ON custodia_movimentacoes(
        ciclo_id,
        movimentado_em
    );


-- ============================================================
-- 8. DIVERGENCIAS
-- ============================================================

CREATE TABLE custodia_divergencias (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    ciclo_id UUID
        NOT NULL
        REFERENCES ciclos_custodia(id)
        ON DELETE CASCADE,

    movimentacao_id UUID
        NOT NULL
        REFERENCES custodia_movimentacoes(id)
        ON DELETE CASCADE,

    item_id UUID
        NOT NULL
        REFERENCES checklist_items(id)
        ON DELETE RESTRICT,

    defeito_id UUID,

    condicao_referencia TEXT,

    condicao_encontrada TEXT
        NOT NULL,

    observacao TEXT,

    fotos JSONB
        NOT NULL
        DEFAULT '[]'::JSONB
        CHECK (
            jsonb_typeof(fotos) = 'array'
        ),

    -- sera ligado ao motor de ocorrencia na etapa D6
    ocorrencia_id UUID,

    registrado_por UUID
        DEFAULT auth.uid(),

    registrado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX idx_custodia_divergencias_ciclo
    ON custodia_divergencias(
        ciclo_id
    );


-- ============================================================
-- 9. FUNCAO CENTRAL DE KM
-- ============================================================

CREATE OR REPLACE FUNCTION atualizar_km_veiculo(
    p_veiculo_id UUID,
    p_km_novo INTEGER,
    p_origem TEXT,
    p_origem_id UUID DEFAULT NULL,
    p_permitir_reducao BOOLEAN DEFAULT FALSE
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_km_atual INTEGER;

BEGIN

    IF p_km_novo IS NULL
       OR p_km_novo < 0
    THEN

        RAISE EXCEPTION
            'KM informado e invalido.';

    END IF;


    IF NOT (
        usuario_tem_modulo_codigo(
            'frota',
            'editar'
        )

        OR usuario_tem_modulo_codigo(
            'manutencao_cavalos',
            'editar'
        )

        OR usuario_tem_modulo_codigo(
            'manutencao_carretas',
            'editar'
        )

        OR usuario_tem_modulo_codigo(
            'abastecimento',
            'editar'
        )

        OR usuario_tem_modulo_codigo(
            'borracharia',
            'editar'
        )

        OR usuario_tem_modulo_codigo(
            'lavagem',
            'editar'
        )
    )
    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para atualizar KM.';

    END IF;


    SELECT v.km_atual

    INTO v_km_atual

    FROM veiculos v

    WHERE v.id =
        p_veiculo_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo nao encontrado.';

    END IF;


    IF
        v_km_atual IS NOT NULL

        AND p_km_novo <
            v_km_atual

        AND p_permitir_reducao =
            FALSE

    THEN

        RAISE EXCEPTION
            'KM novo (%) e menor que o KM atual (%).',
            p_km_novo,
            v_km_atual;

    END IF;


    IF v_km_atual IS DISTINCT FROM p_km_novo THEN

        UPDATE veiculos

        SET km_atual =
            p_km_novo

        WHERE id =
            p_veiculo_id;


        INSERT INTO veiculo_km_historico (
            veiculo_id,
            km_anterior,
            km_novo,
            origem,
            origem_id,
            registrado_por
        )
        VALUES (
            p_veiculo_id,
            v_km_atual,
            p_km_novo,
            p_origem,
            p_origem_id,
            auth.uid()
        );

    END IF;


    RETURN p_km_novo;

END;
$$;


-- ============================================================
-- 10. SINCRONIZAR ROTINAS DO PERFIL COM O VEICULO
-- ============================================================

CREATE OR REPLACE FUNCTION sincronizar_rotinas_veiculo(
    p_veiculo_id UUID,
    p_data_base TIMESTAMPTZ DEFAULT NULL,
    p_km_base INTEGER DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_perfil_id UUID;

    v_quantidade INTEGER :=
        0;

BEGIN

    SELECT v.checklist_perfil_id

    INTO v_perfil_id

    FROM veiculos v

    WHERE v.id =
        p_veiculo_id;


    IF v_perfil_id IS NULL THEN

        RAISE EXCEPTION
            'Veiculo sem perfil de checklist configurado.';

    END IF;


    INSERT INTO rotinas_veiculo (

        veiculo_id,
        rotina_id,

        base_calculo_em,
        base_calculo_km,

        proxima_execucao_em,
        proxima_execucao_km
    )

    SELECT

        p_veiculo_id,

        rp.id,

        p_data_base,

        p_km_base,

        CASE

            WHEN
                rp.periodicidade_tipo = 'dias'
                AND rp.intervalo_dias IS NOT NULL
                AND p_data_base IS NOT NULL

            THEN
                p_data_base +
                make_interval(
                    days =>
                        rp.intervalo_dias
                )

            ELSE NULL

        END,

        CASE

            WHEN
                rp.periodicidade_tipo = 'km'
                AND rp.intervalo_km IS NOT NULL
                AND p_km_base IS NOT NULL

            THEN
                p_km_base +
                rp.intervalo_km

            ELSE NULL

        END

    FROM rotinas_preventivas rp

    WHERE rp.checklist_perfil_id =
        v_perfil_id

      AND rp.ativo =
        TRUE

    ON CONFLICT (
        veiculo_id,
        rotina_id
    )
    DO UPDATE SET

        base_calculo_em =
            COALESCE(
                rotinas_veiculo.base_calculo_em,
                EXCLUDED.base_calculo_em
            ),

        base_calculo_km =
            COALESCE(
                rotinas_veiculo.base_calculo_km,
                EXCLUDED.base_calculo_km
            ),

        proxima_execucao_em =
            COALESCE(
                rotinas_veiculo.proxima_execucao_em,
                EXCLUDED.proxima_execucao_em
            ),

        proxima_execucao_km =
            COALESCE(
                rotinas_veiculo.proxima_execucao_km,
                EXCLUDED.proxima_execucao_km
            );


    GET DIAGNOSTICS
        v_quantidade =
        ROW_COUNT;


    RETURN v_quantidade;

END;
$$;


-- ============================================================
-- 11. RECALCULAR UMA ROTINA
-- ============================================================

CREATE OR REPLACE FUNCTION recalcular_rotina_veiculo(
    p_rotina_veiculo_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_tipo TEXT;

    v_intervalo_dias INTEGER;

    v_intervalo_km INTEGER;

    v_base_data TIMESTAMPTZ;

    v_base_km INTEGER;

BEGIN

    SELECT

        rp.periodicidade_tipo,

        COALESCE(
            rv.intervalo_dias_override,
            rp.intervalo_dias
        ),

        COALESCE(
            rv.intervalo_km_override,
            rp.intervalo_km
        ),

        COALESCE(
            rv.ultima_execucao_em,
            rv.base_calculo_em
        ),

        COALESCE(
            rv.ultima_execucao_km,
            rv.base_calculo_km
        )

    INTO

        v_tipo,
        v_intervalo_dias,
        v_intervalo_km,
        v_base_data,
        v_base_km

    FROM rotinas_veiculo rv

    JOIN rotinas_preventivas rp
      ON rp.id =
        rv.rotina_id

    WHERE rv.id =
        p_rotina_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Rotina do veiculo nao encontrada.';

    END IF;


    IF v_tipo = 'dias' THEN

        UPDATE rotinas_veiculo

        SET

            proxima_execucao_em =
                CASE

                    WHEN
                        v_intervalo_dias IS NOT NULL
                        AND v_base_data IS NOT NULL

                    THEN
                        v_base_data +
                        make_interval(
                            days =>
                                v_intervalo_dias
                        )

                    ELSE NULL

                END,

            proxima_execucao_km =
                NULL,

            atualizado_em =
                NOW()

        WHERE id =
            p_rotina_veiculo_id;

    ELSE

        UPDATE rotinas_veiculo

        SET

            proxima_execucao_km =
                CASE

                    WHEN
                        v_intervalo_km IS NOT NULL
                        AND v_base_km IS NOT NULL

                    THEN
                        v_base_km +
                        v_intervalo_km

                    ELSE NULL

                END,

            proxima_execucao_em =
                NULL,

            atualizado_em =
                NOW()

        WHERE id =
            p_rotina_veiculo_id;

    END IF;

END;
$$;


-- ============================================================
-- 12. REGISTRAR EXECUCAO DE ROTINA
-- ============================================================

CREATE OR REPLACE FUNCTION registrar_execucao_rotina(
    p_rotina_veiculo_id UUID,
    p_km INTEGER DEFAULT NULL,
    p_observacao TEXT DEFAULT NULL,
    p_evidencias JSONB DEFAULT '[]'::JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_veiculo_id UUID;

    v_rotina_id UUID;

    v_modulo_gestor UUID;

    v_modulo_executor UUID;

    v_execucao_id UUID;

BEGIN

    SELECT

        rv.veiculo_id,
        rv.rotina_id,
        rp.modulo_gestor_id,
        rp.modulo_executor_id

    INTO

        v_veiculo_id,
        v_rotina_id,
        v_modulo_gestor,
        v_modulo_executor

    FROM rotinas_veiculo rv

    JOIN rotinas_preventivas rp
      ON rp.id =
        rv.rotina_id

    WHERE rv.id =
        p_rotina_veiculo_id

      AND rv.ativo =
        TRUE

      AND rp.ativo =
        TRUE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Rotina ativa nao encontrada.';

    END IF;


    IF NOT (

        usuario_tem_modulo_id(
            v_modulo_gestor,
            'editar'
        )

        OR

        (
            v_modulo_executor IS NOT NULL

            AND usuario_tem_modulo_id(
                v_modulo_executor,
                'editar'
            )
        )

    )
    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para executar esta rotina.';

    END IF;


    INSERT INTO rotina_execucoes (

        rotina_veiculo_id,
        veiculo_id,
        rotina_id,
        km,
        resultado,
        observacao,
        evidencias,
        executado_por

    )
    VALUES (

        p_rotina_veiculo_id,
        v_veiculo_id,
        v_rotina_id,
        p_km,

        CASE

            WHEN NULLIF(
                TRIM(
                    COALESCE(
                        p_observacao,
                        ''
                    )
                ),
                ''
            ) IS NULL

            THEN
                'concluida'

            ELSE
                'concluida_com_observacao'

        END,

        NULLIF(
            TRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        ),

        COALESCE(
            p_evidencias,
            '[]'::JSONB
        ),

        auth.uid()
    )

    RETURNING id
    INTO v_execucao_id;


    UPDATE rotinas_veiculo

    SET

        ultima_execucao_em =
            NOW(),

        ultima_execucao_km =
            COALESCE(
                p_km,
                ultima_execucao_km
            ),

        atualizado_em =
            NOW()

    WHERE id =
        p_rotina_veiculo_id;


    IF p_km IS NOT NULL THEN

        PERFORM atualizar_km_veiculo(

            v_veiculo_id,
            p_km,
            'rotina',
            v_execucao_id,
            FALSE
        );

    END IF;


    PERFORM recalcular_rotina_veiculo(
        p_rotina_veiculo_id
    );


    RETURN v_execucao_id;

END;
$$;


-- ============================================================
-- 13. ABRIR CUSTODIA
-- ============================================================

CREATE OR REPLACE FUNCTION abrir_ciclo_custodia(
    p_veiculo_id UUID,
    p_checklist_saida_id UUID,
    p_motorista_id UUID,
    p_cavalo_id UUID DEFAULT NULL,
    p_km_saida INTEGER DEFAULT NULL,
    p_observacao TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_perfil_id UUID;

    v_perfil_codigo TEXT;

    v_modulo_controlador UUID;

    v_ciclo_id UUID;

BEGIN

    IF p_motorista_id IS NULL THEN

        RAISE EXCEPTION
            'Custodiante e obrigatorio.';

    END IF;


    SELECT

        v.checklist_perfil_id,
        cp.codigo,
        cp.controlador_modulo_id

    INTO

        v_perfil_id,
        v_perfil_codigo,
        v_modulo_controlador

    FROM veiculos v

    JOIN checklist_perfis cp
      ON cp.id =
        v.checklist_perfil_id

    WHERE v.id =
        p_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo ou perfil nao encontrado.';

    END IF;


    IF v_perfil_codigo NOT IN (

        'carreta_p4',
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'

    ) THEN

        RAISE EXCEPTION
            'Este perfil nao utiliza ciclo de custodia.';

    END IF;


    IF NOT usuario_tem_modulo_id(
        v_modulo_controlador,
        'criar'
    ) THEN

        RAISE EXCEPTION
            'Usuario sem permissao para abrir custodia.';

    END IF;


    IF EXISTS (

        SELECT 1

        FROM ciclos_custodia cc

        WHERE cc.veiculo_id =
            p_veiculo_id

          AND cc.status =
            'aberto'

    ) THEN

        RAISE EXCEPTION
            'Este equipamento ja possui custodia aberta.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM checklists c

        WHERE c.id =
            p_checklist_saida_id

          AND c.veiculo_id =
            p_veiculo_id

          AND c.checklist_perfil_id =
            v_perfil_id

    ) THEN

        RAISE EXCEPTION
            'Checklist de saida invalido para este equipamento.';

    END IF;


    IF v_perfil_codigo IN (
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'
    )
    AND p_km_saida IS NULL
    THEN

        RAISE EXCEPTION
            'KM de saida e obrigatorio para veiculo leve.';

    END IF;


    INSERT INTO ciclos_custodia (

        veiculo_id,
        checklist_perfil_id,
        checklist_saida_id,

        status,

        custodiante_atual_id,
        cavalo_atual_id,

        km_saida,

        observacao_saida,

        aberto_em,
        aberto_por

    )
    VALUES (

        p_veiculo_id,
        v_perfil_id,
        p_checklist_saida_id,

        'aberto',

        p_motorista_id,
        p_cavalo_id,

        p_km_saida,

        NULLIF(
            TRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        ),

        NOW(),
        auth.uid()
    )

    RETURNING id
    INTO v_ciclo_id;


    INSERT INTO custodia_movimentacoes (

        ciclo_id,
        tipo,

        motorista_destino_id,
        cavalo_destino_id,

        km,

        sem_divergencias,

        observacao,

        movimentado_em,
        movimentado_por

    )
    VALUES (

        v_ciclo_id,
        'saida',

        p_motorista_id,
        p_cavalo_id,

        p_km_saida,

        TRUE,

        p_observacao,

        NOW(),
        auth.uid()
    );


    IF p_km_saida IS NOT NULL THEN

        PERFORM atualizar_km_veiculo(

            p_veiculo_id,
            p_km_saida,
            'custodia_saida',
            v_ciclo_id,
            FALSE
        );

    END IF;


    RETURN v_ciclo_id;

END;
$$;


-- ============================================================
-- 14. TRANSFERIR CUSTODIA
-- ============================================================

CREATE OR REPLACE FUNCTION transferir_ciclo_custodia(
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

    v_veiculo_id UUID;

    v_motorista_anterior UUID;

    v_cavalo_anterior UUID;

    v_modulo_controlador UUID;

    v_movimentacao_id UUID;

BEGIN

    SELECT

        cc.veiculo_id,
        cc.custodiante_atual_id,
        cc.cavalo_atual_id,
        cp.controlador_modulo_id

    INTO

        v_veiculo_id,
        v_motorista_anterior,
        v_cavalo_anterior,
        v_modulo_controlador

    FROM ciclos_custodia cc

    JOIN checklist_perfis cp
      ON cp.id =
        cc.checklist_perfil_id

    WHERE cc.id =
        p_ciclo_id

      AND cc.status =
        'aberto'

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Custodia aberta nao encontrada.';

    END IF;


    IF NOT usuario_tem_modulo_id(
        v_modulo_controlador,
        'editar'
    ) THEN

        RAISE EXCEPTION
            'Usuario sem permissao para transferir custodia.';

    END IF;


    IF p_novo_motorista_id IS NULL THEN

        RAISE EXCEPTION
            'Novo custodiante e obrigatorio.';

    END IF;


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
        p_observacao,

        NOW(),
        auth.uid()
    )

    RETURNING id
    INTO v_movimentacao_id;


    UPDATE ciclos_custodia

    SET

        custodiante_atual_id =
            p_novo_motorista_id,

        cavalo_atual_id =
            p_novo_cavalo_id,

        atualizado_em =
            NOW()

    WHERE id =
        p_ciclo_id;


    IF p_km IS NOT NULL THEN

        PERFORM atualizar_km_veiculo(

            v_veiculo_id,
            p_km,
            'custodia_transferencia',
            v_movimentacao_id,
            FALSE
        );

    END IF;


    RETURN v_movimentacao_id;

END;
$$;


-- ============================================================
-- 15. ENCERRAR CUSTODIA
-- ============================================================

CREATE OR REPLACE FUNCTION encerrar_ciclo_custodia(
    p_ciclo_id UUID,
    p_km_retorno INTEGER DEFAULT NULL,
    p_sem_divergencias BOOLEAN DEFAULT TRUE,
    p_observacao TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_veiculo_id UUID;

    v_perfil_codigo TEXT;

    v_motorista_atual UUID;

    v_cavalo_atual UUID;

    v_modulo_controlador UUID;

    v_movimentacao_id UUID;

BEGIN

    SELECT

        cc.veiculo_id,
        cp.codigo,
        cc.custodiante_atual_id,
        cc.cavalo_atual_id,
        cp.controlador_modulo_id

    INTO

        v_veiculo_id,
        v_perfil_codigo,
        v_motorista_atual,
        v_cavalo_atual,
        v_modulo_controlador

    FROM ciclos_custodia cc

    JOIN checklist_perfis cp
      ON cp.id =
        cc.checklist_perfil_id

    WHERE cc.id =
        p_ciclo_id

      AND cc.status =
        'aberto'

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Custodia aberta nao encontrada.';

    END IF;


    IF NOT usuario_tem_modulo_id(
        v_modulo_controlador,
        'editar'
    ) THEN

        RAISE EXCEPTION
            'Usuario sem permissao para encerrar custodia.';

    END IF;


    IF v_perfil_codigo IN (
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'
    )
    AND p_km_retorno IS NULL
    THEN

        RAISE EXCEPTION
            'KM de retorno e obrigatorio para veiculo leve.';

    END IF;


    INSERT INTO custodia_movimentacoes (

        ciclo_id,
        tipo,

        motorista_origem_id,
        cavalo_origem_id,

        km,
        sem_divergencias,
        observacao,

        movimentado_em,
        movimentado_por

    )
    VALUES (

        p_ciclo_id,
        'retorno',

        v_motorista_atual,
        v_cavalo_atual,

        p_km_retorno,
        p_sem_divergencias,
        p_observacao,

        NOW(),
        auth.uid()
    )

    RETURNING id
    INTO v_movimentacao_id;


    UPDATE ciclos_custodia

    SET

        status =
            'encerrado',

        km_retorno =
            p_km_retorno,

        retorno_sem_divergencias =
            p_sem_divergencias,

        observacao_retorno =
            NULLIF(
                TRIM(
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
            auth.uid(),

        atualizado_em =
            NOW()

    WHERE id =
        p_ciclo_id;


    IF p_km_retorno IS NOT NULL THEN

        PERFORM atualizar_km_veiculo(

            v_veiculo_id,
            p_km_retorno,
            'custodia_retorno',
            v_movimentacao_id,
            FALSE
        );

    END IF;


    RETURN v_movimentacao_id;

END;
$$;


-- ============================================================
-- 16. VIEW OPERACIONAL DAS ROTINAS
-- ============================================================

CREATE OR REPLACE VIEW vw_rotinas_veiculo_status
WITH (
    security_invoker = TRUE
)
AS

SELECT

    rv.id AS rotina_veiculo_id,

    rv.veiculo_id,

    v.placa,
    v.codigo_frota,
    v.fabricante,
    v.modelo,
    v.km_atual,

    rp.id AS rotina_id,
    rp.codigo AS rotina_codigo,
    rp.nome AS rotina_nome,

    rp.periodicidade_tipo,

    cp.id AS perfil_id,
    cp.codigo AS perfil_codigo,
    cp.nome AS perfil_nome,

    mg.id AS modulo_gestor_id,
    mg.codigo AS modulo_gestor_codigo,
    mg.nome AS modulo_gestor_nome,

    me.id AS modulo_executor_id,
    me.codigo AS modulo_executor_codigo,
    me.nome AS modulo_executor_nome,

    COALESCE(
        rv.intervalo_dias_override,
        rp.intervalo_dias
    ) AS intervalo_dias,

    COALESCE(
        rv.intervalo_km_override,
        rp.intervalo_km
    ) AS intervalo_km,

    rv.base_calculo_em,
    rv.base_calculo_km,

    rv.ultima_execucao_em,
    rv.ultima_execucao_km,

    rv.proxima_execucao_em,
    rv.proxima_execucao_km,

    CASE

        WHEN rv.ativo = FALSE
          OR rp.ativo = FALSE
        THEN
            'inativa'

        WHEN rp.periodicidade_tipo = 'dias'
         AND rv.proxima_execucao_em IS NULL
        THEN
            'sem_base'

        WHEN rp.periodicidade_tipo = 'km'
         AND rv.proxima_execucao_km IS NULL
        THEN
            'sem_base'

        WHEN rp.periodicidade_tipo = 'dias'
         AND rv.proxima_execucao_em < NOW()
        THEN
            'vencida'

        WHEN rp.periodicidade_tipo = 'dias'
         AND rv.proxima_execucao_em <=
             NOW() +
             make_interval(
                 days =>
                     rp.antecedencia_alerta_dias
             )
        THEN
            'proxima'

        WHEN rp.periodicidade_tipo = 'km'
         AND COALESCE(
             v.km_atual,
             0
         ) >= rv.proxima_execucao_km
        THEN
            'vencida'

        WHEN rp.periodicidade_tipo = 'km'
         AND COALESCE(
             v.km_atual,
             0
         ) >=
             rv.proxima_execucao_km -
             rp.antecedencia_alerta_km
        THEN
            'proxima'

        ELSE
            'em_dia'

    END AS status_calculado,

    CASE

        WHEN
            rp.periodicidade_tipo = 'km'
            AND rv.proxima_execucao_km IS NOT NULL

        THEN
            rv.proxima_execucao_km -
            COALESCE(
                v.km_atual,
                0
            )

        ELSE NULL

    END AS km_restantes,

    CASE

        WHEN
            rp.periodicidade_tipo = 'dias'
            AND rv.proxima_execucao_em IS NOT NULL

        THEN
            FLOOR(
                EXTRACT(
                    EPOCH FROM (
                        rv.proxima_execucao_em -
                        NOW()
                    )
                ) /
                86400
            )::INTEGER

        ELSE NULL

    END AS dias_restantes

FROM rotinas_veiculo rv

JOIN rotinas_preventivas rp
  ON rp.id =
    rv.rotina_id

JOIN veiculos v
  ON v.id =
    rv.veiculo_id

JOIN checklist_perfis cp
  ON cp.id =
    rp.checklist_perfil_id

JOIN modulos mg
  ON mg.id =
    rp.modulo_gestor_id

LEFT JOIN modulos me
  ON me.id =
    rp.modulo_executor_id;


-- ============================================================
-- 17. SEEDS DE ROTINA
-- ============================================================

-- ------------------------------------------------------------
-- CAVALO
-- ------------------------------------------------------------

INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,

    antecedencia_alerta_dias

)
SELECT

    'cavalo_calibragem',

    'Calibragem de pneus',

    'Calibragem semanal dos pneus do cavalo.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    7,

    1

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo = 'frota'

JOIN modulos me
  ON me.codigo = 'borracharia'

WHERE cp.codigo =
    'cavalo'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,

    antecedencia_alerta_dias

)
SELECT

    'cavalo_lubrificacao',

    'Lubrificação',

    'Lubrificação quinzenal do cavalo.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    15,

    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo = 'frota'

JOIN modulos me
  ON me.codigo = 'lavagem'

WHERE cp.codigo =
    'cavalo'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,

    exige_intervalo_individual,

    antecedencia_alerta_dias

)
SELECT

    'cavalo_lavagem',

    'Lavagem',

    'Rotina de lavagem do cavalo. Intervalo configurável.',

    cp.id,

    mg.id,
    me.id,

    'dias',

    TRUE,

    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo = 'frota'

JOIN modulos me
  ON me.codigo = 'lavagem'

WHERE cp.codigo =
    'cavalo'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,

    exige_intervalo_individual,

    antecedencia_alerta_km

)
SELECT

    'cavalo_revisao_preventiva',

    'Revisão preventiva',

    'Revisão programada por quilometragem conforme plano do veículo.',

    cp.id,

    mg.id,
    me.id,

    'km',

    TRUE,

    2000

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo = 'frota'

JOIN modulos me
  ON me.codigo = 'manutencao_cavalos'

WHERE cp.codigo =
    'cavalo'

ON CONFLICT (codigo)
DO NOTHING;


-- ------------------------------------------------------------
-- CARRETA P4
-- ------------------------------------------------------------

INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'carreta_calibragem',

    'Calibragem de pneus',

    'Calibragem semanal dos pneus da carreta.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    7,
    1

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'manutencao_carretas'

JOIN modulos me
  ON me.codigo =
    'borracharia'

WHERE cp.codigo =
    'carreta_p4'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'carreta_lubrificacao',

    'Lubrificação',

    'Lubrificação quinzenal da carreta.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    15,
    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'manutencao_carretas'

JOIN modulos me
  ON me.codigo =
    'lavagem'

WHERE cp.codigo =
    'carreta_p4'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,

    periodicidade_tipo,

    exige_intervalo_individual,

    antecedencia_alerta_dias

)
SELECT

    'carreta_preventiva',

    'Preventiva da carreta',

    'Inspeção preventiva técnica da carreta. Intervalo configurável.',

    cp.id,

    mg.id,

    'dias',

    TRUE,

    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'manutencao_carretas'

WHERE cp.codigo =
    'carreta_p4'

ON CONFLICT (codigo)
DO NOTHING;


-- ------------------------------------------------------------
-- GOL
-- ------------------------------------------------------------

INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'gol_calibragem',

    'Calibragem de pneus',

    'Calibragem semanal dos pneus do Gol.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    7,
    1

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'abastecimento'

JOIN modulos me
  ON me.codigo =
    'borracharia'

WHERE cp.codigo =
    'veiculo_leve_gol'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'gol_lavagem',

    'Lavagem',

    'Lavagem quinzenal do Gol.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    15,
    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'abastecimento'

JOIN modulos me
  ON me.codigo =
    'lavagem'

WHERE cp.codigo =
    'veiculo_leve_gol'

ON CONFLICT (codigo)
DO NOTHING;


-- ------------------------------------------------------------
-- FIORINO
-- ------------------------------------------------------------

INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'fiorino_calibragem',

    'Calibragem de pneus',

    'Calibragem semanal dos pneus da Fiorino.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    7,
    1

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'abastecimento'

JOIN modulos me
  ON me.codigo =
    'borracharia'

WHERE cp.codigo =
    'veiculo_leve_fiorino'

ON CONFLICT (codigo)
DO NOTHING;


INSERT INTO rotinas_preventivas (

    codigo,
    nome,
    descricao,

    checklist_perfil_id,

    modulo_gestor_id,
    modulo_executor_id,

    periodicidade_tipo,
    intervalo_dias,
    antecedencia_alerta_dias

)
SELECT

    'fiorino_lavagem',

    'Lavagem',

    'Lavagem quinzenal da Fiorino.',

    cp.id,

    mg.id,
    me.id,

    'dias',
    15,
    3

FROM checklist_perfis cp

JOIN modulos mg
  ON mg.codigo =
    'abastecimento'

JOIN modulos me
  ON me.codigo =
    'lavagem'

WHERE cp.codigo =
    'veiculo_leve_fiorino'

ON CONFLICT (codigo)
DO NOTHING;


-- ============================================================
-- 18. RLS
-- ============================================================

ALTER TABLE rotinas_preventivas
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE rotinas_veiculo
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE rotina_execucoes
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE veiculo_km_historico
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE ciclos_custodia
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE custodia_movimentacoes
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE custodia_divergencias
    ENABLE ROW LEVEL SECURITY;


-- leitura interna
CREATE POLICY select_rotinas_preventivas
ON rotinas_preventivas
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_rotinas_veiculo
ON rotinas_veiculo
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_rotina_execucoes
ON rotina_execucoes
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_veiculo_km_historico
ON veiculo_km_historico
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_ciclos_custodia
ON ciclos_custodia
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_custodia_movimentacoes
ON custodia_movimentacoes
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY select_custodia_divergencias
ON custodia_divergencias
FOR SELECT
TO authenticated
USING (TRUE);


-- definicao estrutural somente admin
CREATE POLICY admin_manage_rotinas_preventivas
ON rotinas_preventivas
FOR ALL
TO authenticated

USING (
    get_user_perfil() = 'admin'
)

WITH CHECK (
    get_user_perfil() = 'admin'
);


-- relogio por veiculo
CREATE POLICY modulo_manage_rotinas_veiculo
ON rotinas_veiculo
FOR ALL
TO authenticated

USING (

    EXISTS (

        SELECT 1

        FROM rotinas_preventivas rp

        WHERE rp.id =
            rotina_id

          AND (

              usuario_tem_modulo_id(
                  rp.modulo_gestor_id,
                  'editar'
              )

              OR

              (
                  rp.modulo_executor_id IS NOT NULL

                  AND usuario_tem_modulo_id(
                      rp.modulo_executor_id,
                      'editar'
                  )
              )
          )
    )
)

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM rotinas_preventivas rp

        WHERE rp.id =
            rotina_id

          AND (

              usuario_tem_modulo_id(
                  rp.modulo_gestor_id,
                  'editar'
              )

              OR

              (
                  rp.modulo_executor_id IS NOT NULL

                  AND usuario_tem_modulo_id(
                      rp.modulo_executor_id,
                      'editar'
                  )
              )
          )
    )
);


CREATE POLICY modulo_insert_rotina_execucoes
ON rotina_execucoes
FOR INSERT
TO authenticated

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM rotinas_preventivas rp

        WHERE rp.id =
            rotina_id

          AND (

              usuario_tem_modulo_id(
                  rp.modulo_gestor_id,
                  'editar'
              )

              OR

              (
                  rp.modulo_executor_id IS NOT NULL

                  AND usuario_tem_modulo_id(
                      rp.modulo_executor_id,
                      'editar'
                  )
              )
          )
    )
);


-- custodia
CREATE POLICY modulo_manage_ciclos_custodia
ON ciclos_custodia
FOR ALL
TO authenticated

USING (

    EXISTS (

        SELECT 1

        FROM checklist_perfis cp

        WHERE cp.id =
            checklist_perfil_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
)

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM checklist_perfis cp

        WHERE cp.id =
            checklist_perfil_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
);


CREATE POLICY modulo_manage_custodia_movimentacoes
ON custodia_movimentacoes
FOR ALL
TO authenticated

USING (

    EXISTS (

        SELECT 1

        FROM ciclos_custodia cc

        JOIN checklist_perfis cp
          ON cp.id =
            cc.checklist_perfil_id

        WHERE cc.id =
            ciclo_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
)

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM ciclos_custodia cc

        JOIN checklist_perfis cp
          ON cp.id =
            cc.checklist_perfil_id

        WHERE cc.id =
            ciclo_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
);


CREATE POLICY modulo_manage_custodia_divergencias
ON custodia_divergencias
FOR ALL
TO authenticated

USING (

    EXISTS (

        SELECT 1

        FROM ciclos_custodia cc

        JOIN checklist_perfis cp
          ON cp.id =
            cc.checklist_perfil_id

        WHERE cc.id =
            ciclo_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
)

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM ciclos_custodia cc

        JOIN checklist_perfis cp
          ON cp.id =
            cc.checklist_perfil_id

        WHERE cc.id =
            ciclo_id

          AND usuario_tem_modulo_id(
              cp.controlador_modulo_id,
              'editar'
          )
    )
);


-- ============================================================
-- 19. GRANTS
-- ============================================================

GRANT SELECT
ON rotinas_preventivas
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON rotinas_veiculo
TO authenticated;

GRANT SELECT, INSERT
ON rotina_execucoes
TO authenticated;

GRANT SELECT
ON veiculo_km_historico
TO authenticated;

GRANT SELECT, INSERT, UPDATE
ON ciclos_custodia
TO authenticated;

GRANT SELECT, INSERT, UPDATE
ON custodia_movimentacoes
TO authenticated;

GRANT SELECT, INSERT, UPDATE
ON custodia_divergencias
TO authenticated;

GRANT SELECT
ON vw_rotinas_veiculo_status
TO authenticated;


GRANT EXECUTE
ON FUNCTION usuario_tem_modulo_id(
    UUID,
    TEXT
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION usuario_tem_modulo_codigo(
    TEXT,
    TEXT
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION atualizar_km_veiculo(
    UUID,
    INTEGER,
    TEXT,
    UUID,
    BOOLEAN
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION sincronizar_rotinas_veiculo(
    UUID,
    TIMESTAMPTZ,
    INTEGER
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION recalcular_rotina_veiculo(
    UUID
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION registrar_execucao_rotina(
    UUID,
    INTEGER,
    TEXT,
    JSONB
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION abrir_ciclo_custodia(
    UUID,
    UUID,
    UUID,
    UUID,
    INTEGER,
    TEXT
)
TO authenticated;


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


GRANT EXECUTE
ON FUNCTION encerrar_ciclo_custodia(
    UUID,
    INTEGER,
    BOOLEAN,
    TEXT
)
TO authenticated;


-- ============================================================
-- FIM MIGRATION 032
-- ============================================================