-- ============================================================
-- TRZ FROTA
-- MIGRATION 033
-- PLANOS DE REVISAO PREVENTIVA POR KM
--
-- DEPENDE:
-- 031 - checklist continuo/perfis
-- 032 - rotinas/custodia
--
-- IMPORTANTE:
-- REVISAO VENCIDA GERA ALERTA.
-- NAO BLOQUEIA AUTOMATICAMENTE O VEICULO.
-- ============================================================


-- ============================================================
-- 1. PLANOS
-- ============================================================

CREATE TABLE planos_revisao_km (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo TEXT
        NOT NULL
        UNIQUE,

    nome TEXT
        NOT NULL,

    fabricante_referencia TEXT,

    intervalo_km INTEGER
        NOT NULL
        CHECK (
            intervalo_km > 0
        ),

    observacao TEXT,

    ativo BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


-- ============================================================
-- 2. PLANO POR VEICULO
-- ============================================================

CREATE TABLE veiculo_plano_revisao (

    veiculo_id UUID
        PRIMARY KEY
        REFERENCES veiculos(id)
        ON DELETE CASCADE,

    plano_id UUID
        NOT NULL
        REFERENCES planos_revisao_km(id)
        ON DELETE RESTRICT,

    -- opcional:
    -- quando conhecemos o KM real da ultima revisao,
    -- ele e melhor que usar o checklist-base como aproximacao.
    km_ultima_revisao INTEGER
        CHECK (
            km_ultima_revisao IS NULL
            OR km_ultima_revisao >= 0
        ),

    configurado_por UUID
        DEFAULT auth.uid(),

    configurado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX idx_veiculo_plano_revisao_plano
    ON veiculo_plano_revisao(
        plano_id
    );


-- ============================================================
-- 3. SEEDS OFICIAIS
-- ============================================================

INSERT INTO planos_revisao_km (
    codigo,
    nome,
    fabricante_referencia,
    intervalo_km,
    observacao
)
VALUES

(
    'scania_30000',
    'Scania — 30.000 km',
    'Scania',
    30000,
    'Plano padrão informado pela operação.'
),

(
    'volvo_novo_20000',
    'Volvo novo — 20.000 km',
    'Volvo',
    20000,
    'Plano padrão informado pela operação para Volvo novo.'
),

(
    'iveco_novo_15000',
    'Iveco novo — 15.000 km',
    'Iveco',
    15000,
    'Selecionar explicitamente para os modelos com ciclo de 15 mil km.'
),

(
    'iveco_novo_30000',
    'Iveco novo — 30.000 km',
    'Iveco',
    30000,
    'Selecionar explicitamente para os modelos com ciclo de 30 mil km.'
),

(
    'mercedes_60000',
    'Mercedes — 60.000 km',
    'Mercedes-Benz',
    60000,
    'Plano de 60 mil km informado pela operação.'
),

(
    'volkswagen_truck_25000',
    'Volkswagen Truck — 25.000 km',
    'Volkswagen',
    25000,
    'Plano de revisão para caminhões Volkswagen Truck.'
),

(
    'mercedes_truck_25000',
    'Mercedes Truck — 25.000 km',
    'Mercedes-Benz',
    25000,
    'Plano específico de 25 mil km para Mercedes Truck.'
)

ON CONFLICT (codigo)
DO UPDATE SET

    nome =
        EXCLUDED.nome,

    fabricante_referencia =
        EXCLUDED.fabricante_referencia,

    intervalo_km =
        EXCLUDED.intervalo_km,

    observacao =
        EXCLUDED.observacao,

    ativo =
        TRUE,

    atualizado_em =
        NOW();


-- ============================================================
-- 4. BASE DO CHECKLIST INICIAL
-- ============================================================

CREATE OR REPLACE FUNCTION estabelecer_base_rotinas_checklist(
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

    v_quantidade INTEGER :=
        0;

    v_rotina RECORD;

BEGIN

    SELECT

        c.veiculo_id,
        c.km,

        COALESCE(
            c.data_conclusao,
            c.data_inicio,
            NOW()
        ),

        c.tipo::TEXT

    INTO

        v_veiculo_id,
        v_km,
        v_data,
        v_tipo

    FROM checklists c

    WHERE c.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF v_tipo NOT IN (
        'base',
        'inicial'
    ) THEN

        RAISE EXCEPTION
            'Somente checklist base/inicial pode estabelecer a base das rotinas.';

    END IF;


    PERFORM sincronizar_rotinas_veiculo(

        v_veiculo_id,
        v_data,
        v_km

    );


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


    IF v_km IS NOT NULL THEN

        PERFORM atualizar_km_veiculo(

            v_veiculo_id,
            v_km,
            'checklist_base',
            p_checklist_id,
            FALSE
        );

    END IF;


    RETURN v_quantidade;

END;
$$;


-- ============================================================
-- 5. CONFIGURAR PLANO DE REVISAO
-- ============================================================

CREATE OR REPLACE FUNCTION configurar_plano_revisao_cavalo(
    p_veiculo_id UUID,
    p_plano_id UUID,
    p_km_ultima_revisao INTEGER DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_perfil_codigo TEXT;

    v_plano_intervalo INTEGER;

    v_rotina_id UUID;

    v_rotina_veiculo_id UUID;

    v_km_base INTEGER;

    v_data_base TIMESTAMPTZ;

BEGIN

    IF NOT usuario_tem_modulo_codigo(
        'frota',
        'editar'
    )
    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para configurar revisoes da frota.';

    END IF;


    IF
        p_km_ultima_revisao IS NOT NULL

        AND p_km_ultima_revisao <
            0
    THEN

        RAISE EXCEPTION
            'KM da ultima revisao invalido.';

    END IF;


    SELECT cp.codigo

    INTO v_perfil_codigo

    FROM veiculos v

    LEFT JOIN checklist_perfis cp
      ON cp.id =
        v.checklist_perfil_id

    WHERE v.id =
        p_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo nao encontrado.';

    END IF;


    IF v_perfil_codigo IS DISTINCT FROM 'cavalo' THEN

        RAISE EXCEPTION
            'Plano de revisao de cavalo exige perfil Cavalo configurado.';

    END IF;


    SELECT pr.intervalo_km

    INTO v_plano_intervalo

    FROM planos_revisao_km pr

    WHERE pr.id =
        p_plano_id

      AND pr.ativo =
        TRUE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Plano de revisao nao encontrado ou inativo.';

    END IF;


    SELECT rp.id

    INTO v_rotina_id

    FROM rotinas_preventivas rp

    JOIN checklist_perfis cp
      ON cp.id =
        rp.checklist_perfil_id

    WHERE rp.codigo =
        'cavalo_revisao_preventiva'

      AND cp.codigo =
        'cavalo'

      AND rp.ativo =
        TRUE

    LIMIT 1;


    IF v_rotina_id IS NULL THEN

        RAISE EXCEPTION
            'Rotina de revisao preventiva do cavalo nao encontrada.';

    END IF;


    -- ========================================================
    -- PROCURA O CHECKLIST BASE COMO MARCO
    -- ========================================================

    SELECT

        c.km,

        COALESCE(
            c.data_conclusao,
            c.data_inicio
        )

    INTO

        v_km_base,
        v_data_base

    FROM checklists c

    WHERE c.veiculo_id =
        p_veiculo_id

      AND c.tipo::TEXT IN (
          'base',
          'inicial'
      )

      AND c.km IS NOT NULL

    ORDER BY
        COALESCE(
            c.data_conclusao,
            c.data_inicio
        ) DESC

    LIMIT 1;


    -- garante que todas as rotinas existam
    PERFORM sincronizar_rotinas_veiculo(

        p_veiculo_id,
        v_data_base,
        v_km_base

    );


    SELECT rv.id

    INTO v_rotina_veiculo_id

    FROM rotinas_veiculo rv

    WHERE rv.veiculo_id =
        p_veiculo_id

      AND rv.rotina_id =
        v_rotina_id

    LIMIT 1;


    IF v_rotina_veiculo_id IS NULL THEN

        RAISE EXCEPTION
            'Relogio da revisao preventiva nao foi criado.';

    END IF;


    INSERT INTO veiculo_plano_revisao (

        veiculo_id,
        plano_id,
        km_ultima_revisao,

        configurado_por,
        configurado_em,
        atualizado_em

    )
    VALUES (

        p_veiculo_id,
        p_plano_id,
        p_km_ultima_revisao,

        auth.uid(),
        NOW(),
        NOW()

    )

    ON CONFLICT (
        veiculo_id
    )
    DO UPDATE SET

        plano_id =
            EXCLUDED.plano_id,

        km_ultima_revisao =
            EXCLUDED.km_ultima_revisao,

        configurado_por =
            auth.uid(),

        atualizado_em =
            NOW();


    UPDATE rotinas_veiculo

    SET

        intervalo_km_override =
            v_plano_intervalo,

        -- caso conhecamos o KM real da ultima revisao,
        -- ele passa a ser a referencia principal.
        ultima_execucao_km =
            CASE

                WHEN
                    p_km_ultima_revisao IS NOT NULL

                THEN
                    p_km_ultima_revisao

                ELSE
                    ultima_execucao_km

            END,

        base_calculo_km =
            COALESCE(
                base_calculo_km,
                v_km_base,
                p_km_ultima_revisao
            ),

        atualizado_em =
            NOW()

    WHERE id =
        v_rotina_veiculo_id;


    PERFORM recalcular_rotina_veiculo(
        v_rotina_veiculo_id
    );


    RETURN v_rotina_veiculo_id;

END;
$$;


-- ============================================================
-- 6. ATUALIZAR KM DA ULTIMA REVISAO
-- ============================================================

CREATE OR REPLACE FUNCTION registrar_marco_revisao_cavalo(
    p_veiculo_id UUID,
    p_km_revisao INTEGER
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE

    v_plano_id UUID;

    v_rotina_veiculo_id UUID;

BEGIN

    IF p_km_revisao IS NULL
       OR p_km_revisao < 0
    THEN

        RAISE EXCEPTION
            'KM da revisao invalido.';

    END IF;


    SELECT vpr.plano_id

    INTO v_plano_id

    FROM veiculo_plano_revisao vpr

    WHERE vpr.veiculo_id =
        p_veiculo_id;


    IF v_plano_id IS NULL THEN

        RAISE EXCEPTION
            'Veiculo ainda nao possui plano de revisao.';

    END IF;


    v_rotina_veiculo_id :=
        configurar_plano_revisao_cavalo(

            p_veiculo_id,
            v_plano_id,
            p_km_revisao

        );


    UPDATE veiculo_plano_revisao

    SET

        km_ultima_revisao =
            p_km_revisao,

        atualizado_em =
            NOW()

    WHERE veiculo_id =
        p_veiculo_id;


    RETURN v_rotina_veiculo_id;

END;
$$;


-- ============================================================
-- 7. VIEW DE CONFIGURACAO
-- ============================================================

CREATE OR REPLACE VIEW vw_revisao_cavalos
WITH (
    security_invoker = TRUE
)
AS

SELECT

    v.id AS veiculo_id,

    v.placa,

    v.codigo_frota,

    v.fabricante,

    v.modelo,

    v.ano,

    v.km_atual,

    cp.codigo AS perfil_codigo,

    pr.id AS plano_id,

    pr.codigo AS plano_codigo,

    pr.nome AS plano_nome,

    pr.intervalo_km,

    vpr.km_ultima_revisao,

    rv.id AS rotina_veiculo_id,

    rv.base_calculo_km,

    rv.ultima_execucao_km,

    rv.proxima_execucao_km,

    CASE

        WHEN pr.id IS NULL THEN
            'sem_plano'

        WHEN rv.proxima_execucao_km IS NULL THEN
            'sem_base'

        WHEN COALESCE(
            v.km_atual,
            0
        ) >= rv.proxima_execucao_km THEN
            'vencida'

        WHEN COALESCE(
            v.km_atual,
            0
        ) >=
            rv.proxima_execucao_km -
            2000
        THEN
            'proxima'

        ELSE
            'em_dia'

    END AS status_revisao,

    CASE

        WHEN rv.proxima_execucao_km IS NULL
        THEN NULL

        ELSE
            rv.proxima_execucao_km -
            COALESCE(
                v.km_atual,
                0
            )

    END AS km_restantes

FROM veiculos v

JOIN checklist_perfis cp
  ON cp.id =
    v.checklist_perfil_id

LEFT JOIN veiculo_plano_revisao vpr
  ON vpr.veiculo_id =
    v.id

LEFT JOIN planos_revisao_km pr
  ON pr.id =
    vpr.plano_id

LEFT JOIN rotinas_preventivas rp
  ON rp.codigo =
    'cavalo_revisao_preventiva'

LEFT JOIN rotinas_veiculo rv
  ON rv.veiculo_id =
    v.id

 AND rv.rotina_id =
    rp.id

WHERE cp.codigo =
    'cavalo';


-- ============================================================
-- 8. RLS
-- ============================================================

ALTER TABLE planos_revisao_km
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE veiculo_plano_revisao
    ENABLE ROW LEVEL SECURITY;


CREATE POLICY select_planos_revisao_km
ON planos_revisao_km
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY admin_manage_planos_revisao_km
ON planos_revisao_km
FOR ALL
TO authenticated

USING (
    get_user_perfil() =
        'admin'
)

WITH CHECK (
    get_user_perfil() =
        'admin'
);


CREATE POLICY select_veiculo_plano_revisao
ON veiculo_plano_revisao
FOR SELECT
TO authenticated
USING (TRUE);


CREATE POLICY frota_manage_veiculo_plano_revisao
ON veiculo_plano_revisao
FOR ALL
TO authenticated

USING (
    usuario_tem_modulo_codigo(
        'frota',
        'editar'
    )
)

WITH CHECK (
    usuario_tem_modulo_codigo(
        'frota',
        'editar'
    )
);


-- ============================================================
-- 9. GRANTS
-- ============================================================

GRANT SELECT
ON planos_revisao_km
TO authenticated;


GRANT SELECT, INSERT, UPDATE
ON veiculo_plano_revisao
TO authenticated;


GRANT SELECT
ON vw_revisao_cavalos
TO authenticated;


GRANT EXECUTE
ON FUNCTION estabelecer_base_rotinas_checklist(
    UUID
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION configurar_plano_revisao_cavalo(
    UUID,
    UUID,
    INTEGER
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION registrar_marco_revisao_cavalo(
    UUID,
    INTEGER
)
TO authenticated;


-- ============================================================
-- FIM MIGRATION 033
-- ============================================================