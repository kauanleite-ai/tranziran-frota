BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- P5.6-D6
-- BASELINE IMUTAVEL DE CUSTODIA
-- ============================================================

CREATE TABLE custodia_baselines (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    ciclo_id UUID
        NOT NULL
        REFERENCES ciclos_custodia(id)
        ON DELETE CASCADE,

    movimentacao_id UUID
        REFERENCES custodia_movimentacoes(id)
        ON DELETE SET NULL,

    checklist_id UUID
        REFERENCES checklists(id)
        ON DELETE RESTRICT,

    baseline_anterior_id UUID
        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT,

    versao INTEGER
        NOT NULL
        CHECK (versao > 0),

    tipo TEXT
        NOT NULL
        CHECK (
            tipo IN (
                'saida',
                'transferencia'
            )
        ),

    custodiante_id UUID
        NOT NULL
        REFERENCES motoristas(id)
        ON DELETE RESTRICT,

    cavalo_id UUID
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    km INTEGER
        CHECK (
            km IS NULL
            OR km >= 0
        ),

    snapshot JSONB
        NOT NULL
        CHECK (
            jsonb_typeof(snapshot) = 'object'
        ),

    fingerprint TEXT
        NOT NULL,

    criado_por UUID
        DEFAULT auth.uid(),

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        ciclo_id,
        versao
    ),

    UNIQUE (
        ciclo_id,
        fingerprint
    )
);


CREATE INDEX
    idx_custodia_baselines_ciclo

ON custodia_baselines(
    ciclo_id,
    versao
);


ALTER TABLE ciclos_custodia

    ADD COLUMN
        baseline_inicial_id UUID,

    ADD COLUMN
        baseline_atual_id UUID;


ALTER TABLE ciclos_custodia

    ADD CONSTRAINT
        ciclos_custodia_baseline_inicial_fk

        FOREIGN KEY (
            baseline_inicial_id
        )

        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT,

    ADD CONSTRAINT
        ciclos_custodia_baseline_atual_fk

        FOREIGN KEY (
            baseline_atual_id
        )

        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT;


ALTER TABLE custodia_movimentacoes

    ADD COLUMN
        baseline_referencia_id UUID,

    ADD COLUMN
        baseline_gerado_id UUID;


ALTER TABLE custodia_movimentacoes

    ADD CONSTRAINT
        custodia_mov_baseline_ref_fk

        FOREIGN KEY (
            baseline_referencia_id
        )

        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT,

    ADD CONSTRAINT
        custodia_mov_baseline_gerado_fk

        FOREIGN KEY (
            baseline_gerado_id
        )

        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT;


ALTER TABLE custodia_divergencias

    ADD COLUMN
        baseline_referencia_id UUID;


ALTER TABLE custodia_divergencias

    ADD CONSTRAINT
        custodia_divergencia_baseline_fk

        FOREIGN KEY (
            baseline_referencia_id
        )

        REFERENCES custodia_baselines(id)
        ON DELETE RESTRICT;


-- ============================================================
-- BASELINE APPEND-ONLY
-- ============================================================

CREATE OR REPLACE FUNCTION
    bloquear_mutacao_custodia_baseline()

RETURNS TRIGGER

LANGUAGE plpgsql

AS $$

BEGIN

    RAISE EXCEPTION
        'Baseline de custodia e imutavel.';

END;

$$;


CREATE TRIGGER
    trg_custodia_baseline_immutavel

BEFORE UPDATE OR DELETE
ON custodia_baselines

FOR EACH ROW

EXECUTE FUNCTION
    bloquear_mutacao_custodia_baseline();


-- ============================================================
-- SNAPSHOT CANONICO
-- ============================================================

CREATE OR REPLACE FUNCTION
    gerar_snapshot_checklist_custodia(
        p_checklist_id UUID
    )

RETURNS JSONB

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_snapshot JSONB;

BEGIN

    SELECT

        JSONB_BUILD_OBJECT(

            'checklist_id',
                c.id,

            'veiculo_id',
                c.veiculo_id,

            'motorista_id',
                c.motorista_id,

            'perfil_id',
                c.checklist_perfil_id,

            'contexto_id',
                c.contexto_id,

            'tipo',
                c.tipo::TEXT,

            'status',
                c.status::TEXT,

            'km',
                c.km,

            'data_conclusao',
                c.data_conclusao,

            'itens',

                COALESCE(

                    (

                        SELECT JSONB_AGG(

                            JSONB_BUILD_OBJECT(

                                'resposta_id',
                                    r.id,

                                'item_id',
                                    r.item_id,

                                'categoria_id',
                                    cat.id,

                                'categoria',
                                    cat.nome,

                                'item',
                                    i.nome,

                                'resposta',
                                    r.resposta::TEXT,

                                'observacao',
                                    r.observacao,

                                'defeitos',

                                    COALESCE(

                                        (

                                            SELECT JSONB_AGG(

                                                JSONB_BUILD_OBJECT(

                                                    'defeito_id',
                                                        d.defeito_id,

                                                    'contexto',
                                                        d.contexto
                                                )

                                                ORDER BY
                                                    d.ordem,
                                                    d.defeito_id
                                            )

                                            FROM checklist_resposta_defeitos d

                                            WHERE d.resposta_id =
                                                r.id
                                        ),

                                        '[]'::JSONB
                                    ),

                                'pneus',

                                    COALESCE(

                                        (

                                            SELECT JSONB_AGG(

                                                JSONB_BUILD_OBJECT(

                                                    'defeito_id',
                                                        p.defeito_id,

                                                    'lado',
                                                        p.lado,

                                                    'eixo',
                                                        p.eixo,

                                                    'posicao',
                                                        p.posicao,

                                                    'ordem',
                                                        p.ordem
                                                )

                                                ORDER BY
                                                    p.ordem,
                                                    p.lado,
                                                    p.eixo NULLS FIRST,
                                                    p.posicao
                                            )

                                            FROM checklist_resposta_pneus p

                                            WHERE p.resposta_id =
                                                r.id
                                        ),

                                        '[]'::JSONB
                                    ),

                                'fotos',

                                    COALESCE(

                                        (

                                            SELECT JSONB_AGG(

                                                JSONB_BUILD_OBJECT(

                                                    'foto_id',
                                                        f.id,

                                                    'storage_path',
                                                        f.storage_path,

                                                    'nome_original',
                                                        f.nome_original
                                                )

                                                ORDER BY
                                                    f.id
                                            )

                                            FROM checklist_fotos f

                                            WHERE f.resposta_id =
                                                r.id
                                        ),

                                        '[]'::JSONB
                                    )
                            )

                            ORDER BY
                                cat.ordem,
                                i.ordem,
                                i.id
                        )

                        FROM checklist_respostas r

                        JOIN checklist_items i
                          ON i.id =
                            r.item_id

                        JOIN checklist_categorias cat
                          ON cat.id =
                            i.categoria_id

                        WHERE r.checklist_id =
                            c.id
                    ),

                    '[]'::JSONB
                ),

            'pendencias_existentes',

                COALESCE(

                    (

                        SELECT JSONB_AGG(

                            JSONB_BUILD_OBJECT(

                                'item_id',
                                    h.item_id,

                                'defeito_id',
                                    h.defeito_id,

                                'ordem_id',
                                    h.ordem_id,

                                'modulo_id',
                                    h.modulo_id,

                                'status_ordem',
                                    h.status_ordem,

                                'contexto_chave',
                                    h.contexto_chave
                            )

                            ORDER BY
                                h.item_id,
                                h.defeito_id,
                                h.ordem_id
                        )

                        FROM checklist_pendencias_herdadas h

                        WHERE h.checklist_id =
                            c.id
                    ),

                    '[]'::JSONB
                )
        )

    INTO
        v_snapshot

    FROM checklists c

    WHERE c.id =
        p_checklist_id;


    IF v_snapshot IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    RETURN v_snapshot;

END;

$$;


REVOKE ALL
ON FUNCTION
    gerar_snapshot_checklist_custodia(UUID)
FROM PUBLIC;


-- ============================================================
-- ABERTURA DO CICLO
-- ============================================================

CREATE OR REPLACE FUNCTION
    abrir_ciclo_custodia(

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

    v_usuario UUID;

    v_perfil_id UUID;

    v_perfil_codigo TEXT;

    v_modulo_id UUID;

    v_contexto_codigo TEXT;

    v_status TEXT;

    v_tipo TEXT;

    v_motorista UUID;

    v_km INTEGER;

    v_responsavel UUID;

    v_ciclo_id UUID;

    v_ciclo_checklist UUID;

    v_movimento_id UUID;

    v_baseline_id UUID;

    v_snapshot JSONB;

    v_fingerprint_payload JSONB;

    v_fingerprint TEXT;

    v_perfil_cavalo TEXT;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT

        v.checklist_perfil_id,

        cp.codigo,

        cp.controlador_modulo_id

    INTO

        v_perfil_id,

        v_perfil_codigo,

        v_modulo_id

    FROM veiculos v

    JOIN checklist_perfis cp
      ON cp.id =
        v.checklist_perfil_id

     AND cp.ativo =
        TRUE

    WHERE v.id =
        p_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo sem perfil configurado.';

    END IF;


    IF v_perfil_codigo NOT IN (

        'carreta_p4',

        'veiculo_leve_gol',

        'veiculo_leve_fiorino'

    ) THEN

        RAISE EXCEPTION
            'Perfil nao utiliza custodia operacional.';

    END IF;


    SELECT

        ctx.codigo,

        c.status::TEXT,

        c.tipo::TEXT,

        c.motorista_id,

        c.km,

        c.responsavel_id

    INTO

        v_contexto_codigo,

        v_status,

        v_tipo,

        v_motorista,

        v_km,

        v_responsavel

    FROM checklists c

    JOIN checklist_contextos ctx
      ON ctx.id =
        c.contexto_id

    WHERE c.id =
        p_checklist_saida_id

      AND c.veiculo_id =
        p_veiculo_id

      AND c.checklist_perfil_id =
        v_perfil_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist de saida invalido.';

    END IF;


    IF v_status <> 'concluido' THEN

        RAISE EXCEPTION
            'Checklist precisa estar concluido.';

    END IF;


    IF v_tipo NOT IN (
        'operacional',
        'saida'
    ) THEN

        RAISE EXCEPTION
            'Checklist nao e operacional de saida.';

    END IF;


    IF
        v_perfil_codigo =
            'carreta_p4'

        AND
        v_contexto_codigo <>
            'saida_p4'
    THEN

        RAISE EXCEPTION
            'P4 exige contexto saida_p4.';

    END IF;


    IF
        v_perfil_codigo IN (
            'veiculo_leve_gol',
            'veiculo_leve_fiorino'
        )

        AND
        v_contexto_codigo <>
            'saida_veiculo'
    THEN

        RAISE EXCEPTION
            'Veiculo leve exige contexto saida_veiculo.';

    END IF;


    IF v_motorista IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao possui custodiante.';

    END IF;


    IF
        p_motorista_id
            IS DISTINCT FROM
            v_motorista
    THEN

        RAISE EXCEPTION
            'Custodiante difere do motorista do checklist.';

    END IF;


    IF
        v_responsavel
            IS DISTINCT FROM
            v_usuario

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
            'Usuario sem permissao para abrir custodia.';

    END IF;


    SELECT

        cc.id,

        cc.checklist_saida_id

    INTO

        v_ciclo_id,

        v_ciclo_checklist

    FROM ciclos_custodia cc

    WHERE cc.veiculo_id =
        p_veiculo_id

      AND cc.status =
        'aberto'

    LIMIT 1;


    IF v_ciclo_id IS NOT NULL THEN

        IF
            v_ciclo_checklist =
                p_checklist_saida_id
        THEN

            RETURN v_ciclo_id;

        END IF;


        RAISE EXCEPTION
            'Equipamento ja possui custodia aberta.';

    END IF;


    IF v_perfil_codigo =
        'carreta_p4'
    THEN

        IF p_cavalo_id IS NULL THEN

            RAISE EXCEPTION
                'Selecione o cavalo da P4.';

        END IF;


        SELECT cp.codigo

        INTO
            v_perfil_cavalo

        FROM veiculos v

        JOIN checklist_perfis cp
          ON cp.id =
            v.checklist_perfil_id

        WHERE v.id =
            p_cavalo_id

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


        p_km_saida :=
            NULL;

    ELSE

        IF p_cavalo_id IS NOT NULL THEN

            RAISE EXCEPTION
                'Gol/Fiorino nao utilizam cavalo associado.';

        END IF;


        IF v_km IS NULL THEN

            RAISE EXCEPTION
                'KM do checklist e obrigatorio.';

        END IF;


        IF
            p_km_saida IS NOT NULL

            AND
            p_km_saida <>
                v_km
        THEN

            RAISE EXCEPTION
                'KM informado difere do checklist.';

        END IF;


        p_km_saida :=
            v_km;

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
            BTRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        ),

        NOW(),

        v_usuario
    )

    RETURNING id

    INTO
        v_ciclo_id;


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

        NULLIF(
            BTRIM(
                COALESCE(
                    p_observacao,
                    ''
                )
            ),
            ''
        ),

        NOW(),

        v_usuario
    )

    RETURNING id

    INTO
        v_movimento_id;


    v_snapshot :=
        gerar_snapshot_checklist_custodia(
            p_checklist_saida_id
        );


    v_fingerprint_payload :=
        JSONB_BUILD_OBJECT(

            'versao',
                1,

            'tipo',
                'saida',

            'custodiante_id',
                p_motorista_id,

            'cavalo_id',
                p_cavalo_id,

            'km',
                p_km_saida,

            'snapshot',
                v_snapshot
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


    INSERT INTO custodia_baselines (

        ciclo_id,

        movimentacao_id,

        checklist_id,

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

        v_ciclo_id,

        v_movimento_id,

        p_checklist_saida_id,

        1,

        'saida',

        p_motorista_id,

        p_cavalo_id,

        p_km_saida,

        v_snapshot,

        v_fingerprint,

        v_usuario
    )

    RETURNING id

    INTO
        v_baseline_id;


    UPDATE ciclos_custodia

    SET

        baseline_inicial_id =
            v_baseline_id,

        baseline_atual_id =
            v_baseline_id,

        atualizado_em =
            NOW()

    WHERE id =
        v_ciclo_id;


    UPDATE custodia_movimentacoes

    SET baseline_gerado_id =
        v_baseline_id

    WHERE id =
        v_movimento_id;


    RETURN v_ciclo_id;

END;

$$;


REVOKE ALL
ON FUNCTION abrir_ciclo_custodia(
    UUID,
    UUID,
    UUID,
    UUID,
    INTEGER,
    TEXT
)
FROM PUBLIC;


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


ALTER TABLE custodia_baselines
    ENABLE ROW LEVEL SECURITY;


CREATE POLICY
    custodia_baselines_select

ON custodia_baselines

FOR SELECT

TO authenticated

USING (
    TRUE
);


GRANT SELECT
ON custodia_baselines
TO authenticated;


REVOKE INSERT, UPDATE, DELETE
ON custodia_baselines
FROM authenticated;


COMMIT;