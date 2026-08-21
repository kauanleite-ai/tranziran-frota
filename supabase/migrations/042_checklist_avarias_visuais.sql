BEGIN;

-- ============================================================
-- TRZ FROTA
-- P5.6-D5-C
--
-- MAPA VISUAL DE AVARIAS
--
-- REG.002 - GOL
-- REG.003 - FIORINO
--
-- AVARIA VISUAL NAO E:
-- - OK/NOK
-- - OS automatica
-- - ocorrencia automatica
--
-- AVARIA VISUAL E:
-- - estado visual
-- - zona
-- - tipo
-- - descricao
-- - evidencia
-- - historico
-- ============================================================


CREATE TABLE checklist_avarias_resumo (

    checklist_id UUID
        PRIMARY KEY
        REFERENCES checklists(id)
        ON DELETE CASCADE,

    perfil_codigo TEXT
        NOT NULL
        CHECK (
            perfil_codigo IN (
                'veiculo_leve_gol',
                'veiculo_leve_fiorino'
            )
        ),

    possui_avarias BOOLEAN
        NOT NULL,

    mapa_versao TEXT
        NOT NULL
        DEFAULT 'veiculo_leve_v1',

    registrado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    registrado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE TABLE checklist_avarias_visuais (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    checklist_id UUID
        NOT NULL
        REFERENCES checklists(id)
        ON DELETE CASCADE,

    zona_codigo TEXT
        NOT NULL
        CHECK (
            zona_codigo IN (
                'dianteira',
                'traseira',
                'lateral_esquerda_dianteira',
                'lateral_esquerda_traseira',
                'lateral_direita_dianteira',
                'lateral_direita_traseira',
                'teto',
                'vidros'
            )
        ),

    zona_nome TEXT
        NOT NULL,

    tipo_avaria TEXT
        NOT NULL
        CHECK (
            tipo_avaria IN (
                'amassado',
                'risco',
                'trinca',
                'quebrado',
                'pintura',
                'outro'
            )
        ),

    descricao TEXT
        NOT NULL
        CHECK (
            LENGTH(
                BTRIM(descricao)
            ) >= 3
        ),

    registrado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    registrado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX
    idx_checklist_avarias_visuais_checklist

ON checklist_avarias_visuais(
    checklist_id,
    registrado_em
);


CREATE INDEX
    idx_checklist_avarias_visuais_zona

ON checklist_avarias_visuais(
    zona_codigo
);


CREATE TABLE checklist_avaria_visual_fotos (

    avaria_id UUID
        NOT NULL
        REFERENCES checklist_avarias_visuais(id)
        ON DELETE CASCADE,

    foto_id UUID
        NOT NULL
        UNIQUE
        REFERENCES checklist_fotos(id)
        ON DELETE CASCADE,

    PRIMARY KEY (
        avaria_id,
        foto_id
    )
);


ALTER TABLE
    checklist_avarias_resumo
ENABLE ROW LEVEL SECURITY;


ALTER TABLE
    checklist_avarias_visuais
ENABLE ROW LEVEL SECURITY;


ALTER TABLE
    checklist_avaria_visual_fotos
ENABLE ROW LEVEL SECURITY;


CREATE POLICY
    checklist_avarias_resumo_select

ON checklist_avarias_resumo

FOR SELECT
TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_avarias_visuais_select

ON checklist_avarias_visuais

FOR SELECT
TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_avaria_visual_fotos_select

ON checklist_avaria_visual_fotos

FOR SELECT
TO authenticated

USING (
    TRUE
);


GRANT SELECT
ON checklist_avarias_resumo
TO authenticated;


GRANT SELECT
ON checklist_avarias_visuais
TO authenticated;


GRANT SELECT
ON checklist_avaria_visual_fotos
TO authenticated;


REVOKE
    INSERT,
    UPDATE,
    DELETE

ON checklist_avarias_resumo
FROM authenticated;


REVOKE
    INSERT,
    UPDATE,
    DELETE

ON checklist_avarias_visuais
FROM authenticated;


REVOKE
    INSERT,
    UPDATE,
    DELETE

ON checklist_avaria_visual_fotos
FROM authenticated;


CREATE OR REPLACE FUNCTION
registrar_avarias_visuais_checklist(

    p_checklist_id UUID,

    p_possui_avarias BOOLEAN,

    p_avarias JSONB DEFAULT '[]'::JSONB
)

RETURNS JSONB

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_usuario UUID;

    v_responsavel_id UUID;

    v_perfil_codigo TEXT;

    v_avaria JSONB;

    v_foto JSONB;

    v_zona_codigo TEXT;

    v_zona_nome TEXT;

    v_tipo_avaria TEXT;

    v_descricao TEXT;

    v_fotos JSONB;

    v_avaria_id UUID;

    v_foto_id UUID;

    v_quantidade INTEGER :=
        0;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    IF p_possui_avarias IS NULL THEN

        RAISE EXCEPTION
            'Confirme se existem avarias visuais.';

    END IF;


    p_avarias :=
        COALESCE(
            p_avarias,
            '[]'::JSONB
        );


    IF JSONB_TYPEOF(
        p_avarias
    ) <> 'array'
    THEN

        RAISE EXCEPTION
            'Lista de avarias invalida.';

    END IF;


    SELECT

        checklist.responsavel_id,

        perfil.codigo

    INTO

        v_responsavel_id,

        v_perfil_codigo

    FROM checklists checklist

    JOIN checklist_perfis perfil
      ON perfil.id =
            checklist.checklist_perfil_id

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF v_perfil_codigo NOT IN (
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'
    )
    THEN

        RAISE EXCEPTION
            'Mapa visual nao se aplica a este perfil.';

    END IF;


    IF
        v_responsavel_id
            IS DISTINCT FROM
            v_usuario

        AND COALESCE(
            get_user_perfil()::TEXT,
            ''
        ) <>
            'admin'
    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para registrar avarias deste checklist.';

    END IF;


    IF EXISTS (

        SELECT
            1

        FROM checklist_avarias_resumo

        WHERE checklist_id =
            p_checklist_id

    ) THEN

        RAISE EXCEPTION
            'Mapa visual deste checklist ja foi registrado.';

    END IF;


    IF
        p_possui_avarias =
            FALSE

        AND JSONB_ARRAY_LENGTH(
            p_avarias
        ) > 0
    THEN

        RAISE EXCEPTION
            'Checklist marcado sem avarias possui registros de avaria.';

    END IF;


    IF
        p_possui_avarias =
            TRUE

        AND JSONB_ARRAY_LENGTH(
            p_avarias
        ) = 0
    THEN

        RAISE EXCEPTION
            'Registre ao menos uma avaria visual.';

    END IF;


    IF p_possui_avarias THEN

        FOR v_avaria IN

            SELECT value

            FROM JSONB_ARRAY_ELEMENTS(
                p_avarias
            )

        LOOP

            v_zona_codigo :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_avaria ->>
                                'zona_codigo',
                            ''
                        )
                    ),
                    ''
                );


            IF v_zona_codigo NOT IN (
                'dianteira',
                'traseira',
                'lateral_esquerda_dianteira',
                'lateral_esquerda_traseira',
                'lateral_direita_dianteira',
                'lateral_direita_traseira',
                'teto',
                'vidros'
            )
            THEN

                RAISE EXCEPTION
                    'Zona de avaria invalida.';

            END IF;


            v_tipo_avaria :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_avaria ->>
                                'tipo_avaria',
                            ''
                        )
                    ),
                    ''
                );


            IF v_tipo_avaria NOT IN (
                'amassado',
                'risco',
                'trinca',
                'quebrado',
                'pintura',
                'outro'
            )
            THEN

                RAISE EXCEPTION
                    'Tipo de avaria invalido.';

            END IF;


            v_descricao :=
                NULLIF(
                    BTRIM(
                        COALESCE(
                            v_avaria ->>
                                'descricao',
                            ''
                        )
                    ),
                    ''
                );


            IF
                v_descricao IS NULL

                OR LENGTH(
                    v_descricao
                ) < 3
            THEN

                RAISE EXCEPTION
                    'Descreva a avaria visual.';

            END IF;


            v_fotos :=
                COALESCE(
                    v_avaria ->
                        'fotos',
                    '[]'::JSONB
                );


            IF JSONB_TYPEOF(
                v_fotos
            ) <> 'array'
            THEN

                RAISE EXCEPTION
                    'Fotos da avaria possuem formato invalido.';

            END IF;


            IF
                JSONB_ARRAY_LENGTH(
                    v_fotos
                ) < 1

                OR JSONB_ARRAY_LENGTH(
                    v_fotos
                ) > 3
            THEN

                RAISE EXCEPTION
                    'Cada avaria exige de 1 a 3 fotos.';

            END IF;


            FOR v_foto IN

                SELECT value

                FROM JSONB_ARRAY_ELEMENTS(
                    v_fotos
                )

            LOOP

                IF NULLIF(
                    BTRIM(
                        COALESCE(
                            v_foto ->>
                                'storage_path',
                            ''
                        )
                    ),
                    ''
                )
                IS NULL
                THEN

                    RAISE EXCEPTION
                        'Foto sem storage_path.';

                END IF;


                IF NULLIF(
                    BTRIM(
                        COALESCE(
                            v_foto ->>
                                'nome_original',
                            ''
                        )
                    ),
                    ''
                )
                IS NULL
                THEN

                    RAISE EXCEPTION
                        'Foto sem nome original.';

                END IF;

            END LOOP;

        END LOOP;

    END IF;


    INSERT INTO checklist_avarias_resumo (

        checklist_id,

        perfil_codigo,

        possui_avarias,

        mapa_versao,

        registrado_por
    )

    VALUES (

        p_checklist_id,

        v_perfil_codigo,

        p_possui_avarias,

        'veiculo_leve_v1',

        v_usuario
    );


    IF p_possui_avarias THEN

        FOR v_avaria IN

            SELECT value

            FROM JSONB_ARRAY_ELEMENTS(
                p_avarias
            )

        LOOP

            v_zona_codigo :=
                v_avaria ->>
                    'zona_codigo';


            v_zona_nome :=
                CASE v_zona_codigo

                    WHEN 'dianteira'
                    THEN 'Dianteira'

                    WHEN 'traseira'
                    THEN 'Traseira'

                    WHEN 'lateral_esquerda_dianteira'
                    THEN 'Lateral esquerda dianteira'

                    WHEN 'lateral_esquerda_traseira'
                    THEN 'Lateral esquerda traseira'

                    WHEN 'lateral_direita_dianteira'
                    THEN 'Lateral direita dianteira'

                    WHEN 'lateral_direita_traseira'
                    THEN 'Lateral direita traseira'

                    WHEN 'teto'
                    THEN 'Teto'

                    WHEN 'vidros'
                    THEN 'Vidros'

                END;


            v_tipo_avaria :=
                v_avaria ->>
                    'tipo_avaria';


            v_descricao :=
                BTRIM(
                    v_avaria ->>
                        'descricao'
                );


            INSERT INTO checklist_avarias_visuais (

                checklist_id,

                zona_codigo,

                zona_nome,

                tipo_avaria,

                descricao,

                registrado_por
            )

            VALUES (

                p_checklist_id,

                v_zona_codigo,

                v_zona_nome,

                v_tipo_avaria,

                v_descricao,

                v_usuario
            )

            RETURNING id

            INTO v_avaria_id;


            v_fotos :=
                v_avaria ->
                    'fotos';


            FOR v_foto IN

                SELECT value

                FROM JSONB_ARRAY_ELEMENTS(
                    v_fotos
                )

            LOOP

                INSERT INTO checklist_fotos (

                    checklist_id,

                    resposta_id,

                    storage_path,

                    nome_original,

                    tamanho_bytes,

                    mime_type,

                    descricao,

                    enviado_por
                )

                VALUES (

                    p_checklist_id,

                    NULL,

                    v_foto ->>
                        'storage_path',

                    v_foto ->>
                        'nome_original',

                    (
                        v_foto ->>
                            'tamanho_bytes'
                    )::BIGINT,

                    v_foto ->>
                        'mime_type',

                    'Avaria visual | ' ||
                    v_zona_nome ||
                    ' | ' ||
                    v_tipo_avaria ||
                    ' | ' ||
                    v_descricao,

                    v_usuario
                )

                RETURNING id

                INTO v_foto_id;


                INSERT INTO checklist_avaria_visual_fotos (

                    avaria_id,

                    foto_id
                )

                VALUES (

                    v_avaria_id,

                    v_foto_id
                );

            END LOOP;


            v_quantidade :=
                v_quantidade +
                1;

        END LOOP;

    END IF;


    RETURN JSONB_BUILD_OBJECT(

        'checklist_id',
            p_checklist_id,

        'perfil_codigo',
            v_perfil_codigo,

        'possui_avarias',
            p_possui_avarias,

        'quantidade_avarias',
            v_quantidade,

        'mapa_versao',
            'veiculo_leve_v1'
    );

END;

$$;


REVOKE ALL
ON FUNCTION registrar_avarias_visuais_checklist(
    UUID,
    BOOLEAN,
    JSONB
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION registrar_avarias_visuais_checklist(
    UUID,
    BOOLEAN,
    JSONB
)
TO authenticated;


CREATE OR REPLACE FUNCTION
carregar_avarias_visuais_checklist(
    p_checklist_id UUID
)

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_perfil_codigo TEXT;

    v_possui_avarias BOOLEAN;

    v_mapa_versao TEXT;

    v_registrado_em TIMESTAMPTZ;

    v_avarias JSONB :=
        '[]'::JSONB;

BEGIN

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT
        perfil.codigo

    INTO
        v_perfil_codigo

    FROM checklists checklist

    JOIN checklist_perfis perfil
      ON perfil.id =
            checklist.checklist_perfil_id

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF v_perfil_codigo NOT IN (
        'veiculo_leve_gol',
        'veiculo_leve_fiorino'
    )
    THEN

        RETURN JSONB_BUILD_OBJECT(

            'aplicavel',
                FALSE,

            'registrado',
                FALSE,

            'perfil_codigo',
                v_perfil_codigo,

            'possui_avarias',
                FALSE,

            'avarias',
                '[]'::JSONB
        );

    END IF;


    SELECT

        resumo.possui_avarias,

        resumo.mapa_versao,

        resumo.registrado_em

    INTO

        v_possui_avarias,

        v_mapa_versao,

        v_registrado_em

    FROM checklist_avarias_resumo resumo

    WHERE resumo.checklist_id =
        p_checklist_id;


    IF NOT FOUND THEN

        RETURN JSONB_BUILD_OBJECT(

            'aplicavel',
                TRUE,

            'registrado',
                FALSE,

            'perfil_codigo',
                v_perfil_codigo,

            'possui_avarias',
                FALSE,

            'mapa_versao',
                'veiculo_leve_v1',

            'avarias',
                '[]'::JSONB
        );

    END IF;


    SELECT

        COALESCE(

            JSONB_AGG(

                JSONB_BUILD_OBJECT(

                    'id',
                        avaria.id,

                    'zona_codigo',
                        avaria.zona_codigo,

                    'zona_nome',
                        avaria.zona_nome,

                    'tipo_avaria',
                        avaria.tipo_avaria,

                    'descricao',
                        avaria.descricao,

                    'registrado_em',
                        avaria.registrado_em,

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
                                                foto.nome_original,

                                            'tamanho_bytes',
                                                foto.tamanho_bytes,

                                            'mime_type',
                                                foto.mime_type
                                        )

                                        ORDER BY
                                            foto.criado_em,
                                            foto.id
                                    )

                                FROM checklist_avaria_visual_fotos vinculo

                                JOIN checklist_fotos foto
                                  ON foto.id =
                                        vinculo.foto_id

                                WHERE vinculo.avaria_id =
                                    avaria.id
                            ),
                            '[]'::JSONB
                        )
                )

                ORDER BY
                    avaria.registrado_em,
                    avaria.id
            ),

            '[]'::JSONB
        )

    INTO
        v_avarias

    FROM checklist_avarias_visuais avaria

    WHERE avaria.checklist_id =
        p_checklist_id;


    RETURN JSONB_BUILD_OBJECT(

        'aplicavel',
            TRUE,

        'registrado',
            TRUE,

        'perfil_codigo',
            v_perfil_codigo,

        'possui_avarias',
            v_possui_avarias,

        'mapa_versao',
            v_mapa_versao,

        'registrado_em',
            v_registrado_em,

        'avarias',
            COALESCE(
                v_avarias,
                '[]'::JSONB
            )
    );

END;

$$;


REVOKE ALL
ON FUNCTION carregar_avarias_visuais_checklist(
    UUID
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION carregar_avarias_visuais_checklist(
    UUID
)
TO authenticated;


COMMIT;