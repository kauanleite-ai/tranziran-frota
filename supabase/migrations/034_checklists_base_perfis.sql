-- ============================================================
-- TRZ FROTA
-- MIGRATION 034
-- CHECKLIST-BASE DOS QUATRO PERFIS
--
-- Cavalo       -> REG.047
-- Carreta P4   -> REG.048
-- Gol          -> REG.002
-- Fiorino      -> REG.003
--
-- CHECKLIST BASE:
-- - completo
-- - 10 fotos obrigatorias por perfil
-- - estado inicial do equipamento
-- - KM como marco quando aplicavel
--
-- FOTO DE NC:
-- - qualquer item NAO OK exige evidencia
--
-- ============================================================


-- ============================================================
-- 1. IDENTIFICACAO OFICIAL DOS TEMPLATES
-- ============================================================

ALTER TABLE checklist_templates

ADD COLUMN IF NOT EXISTS
    codigo_registro TEXT;


ALTER TABLE checklist_templates

ADD COLUMN IF NOT EXISTS
    revisao_documento TEXT;


CREATE UNIQUE INDEX IF NOT EXISTS
    ux_checklist_templates_codigo_registro

ON checklist_templates(
    codigo_registro
)

WHERE codigo_registro IS NOT NULL;


-- REG.047 legado ja existente
UPDATE checklist_templates

SET

    codigo_registro =
        'REG.047',

    revisao_documento =
        COALESCE(
            revisao_documento,
            '2'
        )

WHERE nome =
    'Checklist Frota Padrão — REG.047'

  AND codigo_registro IS NULL;


-- ============================================================
-- 2. POSICOES DE FOTO DO CHECKLIST BASE
-- ============================================================

CREATE TABLE checklist_perfil_foto_slots (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    perfil_id UUID
        NOT NULL
        REFERENCES checklist_perfis(id)
        ON DELETE CASCADE,

    codigo TEXT
        NOT NULL,

    nome TEXT
        NOT NULL,

    descricao TEXT,

    ordem SMALLINT
        NOT NULL,

    obrigatoria BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    ativo BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        perfil_id,
        codigo
    ),

    UNIQUE (
        perfil_id,
        ordem
    )
);


CREATE INDEX
    idx_checklist_perfil_foto_slots_perfil

ON checklist_perfil_foto_slots(
    perfil_id,
    ordem
);


-- ============================================================
-- 3. FOTOS BASE EFETIVAMENTE REALIZADAS
-- ============================================================

CREATE TABLE checklist_fotos_base (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    checklist_id UUID
        NOT NULL
        REFERENCES checklists(id)
        ON DELETE CASCADE,

    slot_id UUID
        NOT NULL
        REFERENCES checklist_perfil_foto_slots(id)
        ON DELETE RESTRICT,

    foto_id UUID
        NOT NULL
        REFERENCES checklist_fotos(id)
        ON DELETE CASCADE,

    criado_por UUID
        DEFAULT auth.uid(),

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        checklist_id,
        slot_id
    ),

    UNIQUE (
        foto_id
    )
);


CREATE INDEX
    idx_checklist_fotos_base_checklist

ON checklist_fotos_base(
    checklist_id
);


-- ============================================================
-- 4. POLITICA DE FOTO POR ITEM
--
-- NAO usamos checklist_items.exige_foto para tudo,
-- porque isso obrigaria a foto em TODOS os contextos.
--
-- A politica abaixo permite diferenciar:
-- inicial / periodico / operacional / nao conformidade.
-- ============================================================

CREATE TABLE checklist_item_foto_politicas (

    item_id UUID
        PRIMARY KEY
        REFERENCES checklist_items(id)
        ON DELETE CASCADE,

    exige_inicial BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    exige_periodico BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    exige_operacional BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    exige_se_nao_ok BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


-- ============================================================
-- 5. FUNCAO TEMPORARIA PARA CRIAR TEMPLATE OFICIAL
-- ============================================================

CREATE OR REPLACE FUNCTION
    seed_template_checklist_oficial(

        p_codigo TEXT,

        p_revisao TEXT,

        p_nome TEXT,

        p_descricao TEXT,

        p_perfil_codigo TEXT,

        p_categorias JSONB
    )

RETURNS UUID

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $seed$

DECLARE

    v_template_id UUID;

    v_version_id UUID;

    v_categoria_id UUID;

    v_item_id UUID;

    v_categoria JSONB;

    v_item JSONB;

    v_ordem_categoria INTEGER;

    v_ordem_item INTEGER;

BEGIN

    -- --------------------------------------------------------
    -- TEMPLATE
    -- --------------------------------------------------------

    SELECT
        t.id,
        t.versao_atual_id

    INTO
        v_template_id,
        v_version_id

    FROM checklist_templates t

    WHERE t.codigo_registro =
        p_codigo

    LIMIT 1;


    IF v_template_id IS NULL THEN

        INSERT INTO checklist_templates (

            nome,
            descricao,
            codigo_registro,
            revisao_documento,
            ativo

        )
        VALUES (

            p_nome,
            p_descricao,
            p_codigo,
            p_revisao,
            TRUE

        )

        RETURNING id
        INTO v_template_id;

    ELSE

        UPDATE checklist_templates

        SET

            nome =
                p_nome,

            descricao =
                p_descricao,

            revisao_documento =
                p_revisao,

            ativo =
                TRUE,

            atualizado_em =
                NOW()

        WHERE id =
            v_template_id;

    END IF;


    -- --------------------------------------------------------
    -- VERSAO INTERNA
    -- --------------------------------------------------------

    IF v_version_id IS NULL THEN

        SELECT id

        INTO v_version_id

        FROM checklist_template_versions

        WHERE template_id =
            v_template_id

          AND versao =
            1

        LIMIT 1;


        IF v_version_id IS NULL THEN

            INSERT INTO checklist_template_versions (

                template_id,
                versao,
                publicado,
                publicado_em

            )
            VALUES (

                v_template_id,
                1,
                TRUE,
                NOW()

            )

            RETURNING id
            INTO v_version_id;

        ELSE

            UPDATE checklist_template_versions

            SET

                publicado =
                    TRUE,

                publicado_em =
                    COALESCE(
                        publicado_em,
                        NOW()
                    )

            WHERE id =
                v_version_id;

        END IF;


        UPDATE checklist_templates

        SET versao_atual_id =
            v_version_id

        WHERE id =
            v_template_id;

    END IF;


    -- --------------------------------------------------------
    -- CATEGORIAS / ITENS
    -- --------------------------------------------------------

    v_ordem_categoria :=
        0;


    FOR v_categoria IN

        SELECT value

        FROM jsonb_array_elements(
            p_categorias
        )

    LOOP

        v_ordem_categoria :=
            v_ordem_categoria +
            1;


        SELECT c.id

        INTO v_categoria_id

        FROM checklist_categorias c

        WHERE c.template_version_id =
            v_version_id

          AND c.nome =
            v_categoria ->> 'nome'

        LIMIT 1;


        IF v_categoria_id IS NULL THEN

            INSERT INTO checklist_categorias (

                template_version_id,
                nome,
                ordem,
                ativo

            )
            VALUES (

                v_version_id,
                v_categoria ->> 'nome',
                v_ordem_categoria,
                TRUE

            )

            RETURNING id
            INTO v_categoria_id;

        ELSE

            UPDATE checklist_categorias

            SET

                ordem =
                    v_ordem_categoria,

                ativo =
                    TRUE

            WHERE id =
                v_categoria_id;

        END IF;


        v_ordem_item :=
            0;


        FOR v_item IN

            SELECT value

            FROM jsonb_array_elements(
                v_categoria -> 'itens'
            )

        LOOP

            v_ordem_item :=
                v_ordem_item +
                1;


            SELECT i.id

            INTO v_item_id

            FROM checklist_items i

            WHERE i.categoria_id =
                v_categoria_id

              AND i.nome =
                v_item ->> 'nome'

            LIMIT 1;


            IF v_item_id IS NULL THEN

                INSERT INTO checklist_items (

                    categoria_id,

                    nome,

                    tipo_resposta,

                    exige_foto,

                    exige_obs_se_nao_ok,

                    item_critico,

                    aplica_cavalo,

                    aplica_carreta,

                    aplica_bau,

                    aplica_truck,

                    aplica_carro_passeio,

                    aplica_guindaste,

                    ordem,

                    ativo

                )
                VALUES (

                    v_categoria_id,

                    v_item ->> 'nome',

                    'status_padrao',

                    FALSE,

                    TRUE,

                    FALSE,

                    (
                        p_perfil_codigo =
                        'cavalo'
                    ),

                    (
                        p_perfil_codigo =
                        'carreta_p4'
                    ),

                    FALSE,

                    FALSE,

                    (
                        p_perfil_codigo IN (
                            'veiculo_leve_gol',
                            'veiculo_leve_fiorino'
                        )
                    ),

                    FALSE,

                    v_ordem_item,

                    TRUE

                )

                RETURNING id
                INTO v_item_id;

            ELSE

                UPDATE checklist_items

                SET

                    ordem =
                        v_ordem_item,

                    ativo =
                        TRUE,

                    exige_obs_se_nao_ok =
                        TRUE

                WHERE id =
                    v_item_id;

            END IF;


            -- Pneus P4 usam contexto tecnico de posicao
            IF (
                p_perfil_codigo =
                    'carreta_p4'

                AND LOWER(
                    TRIM(
                        v_item ->> 'nome'
                    )
                ) =
                    'pneus'
            )
            THEN

                UPDATE checklist_items

                SET tipo_detalhamento =
                    'pneu'

                WHERE id =
                    v_item_id;

            END IF;


            -- Politica futura por natureza
            INSERT INTO checklist_item_foto_politicas (

                item_id,

                exige_inicial,

                exige_periodico,

                exige_operacional,

                exige_se_nao_ok

            )
            VALUES (

                v_item_id,

                FALSE,

                COALESCE(
                    (
                        v_item ->>
                        'foto_periodico'
                    )::BOOLEAN,
                    FALSE
                ),

                COALESCE(
                    (
                        v_item ->>
                        'foto_operacional'
                    )::BOOLEAN,
                    FALSE
                ),

                TRUE
            )

            ON CONFLICT (
                item_id
            )

            DO UPDATE SET

                exige_periodico =
                    EXCLUDED.exige_periodico,

                exige_operacional =
                    EXCLUDED.exige_operacional,

                exige_se_nao_ok =
                    TRUE,

                atualizado_em =
                    NOW();


            -- Regra legada/compatibilidade:
            -- toda NC precisa de foto
            INSERT INTO checklist_item_rules (

                item_id,
                regra,
                valor

            )
            VALUES (

                v_item_id,
                'exige_foto_se_nao_ok',
                'true'

            )

            ON CONFLICT (
                item_id,
                regra
            )
            DO NOTHING;

        END LOOP;

    END LOOP;


    -- --------------------------------------------------------
    -- PERFIL -> TEMPLATE
    -- --------------------------------------------------------

    UPDATE checklist_perfis

    SET template_id =
        v_template_id

    WHERE codigo =
        p_perfil_codigo;


    RETURN v_template_id;

END;

$seed$;


-- ============================================================
-- 6. TEMPLATE FIORINO — REG.003
-- ============================================================

SELECT seed_template_checklist_oficial(

    'REG.003',

    '0',

    'Checklist Veículo Leve Fiorino — REG.003',

    'Checklist oficial de veículo leve Fiorino.',

    'veiculo_leve_fiorino',

    $json$

    [
      {
        "nome": "Mecânica",
        "itens": [
          {"nome":"Fluído de Freio"},
          {"nome":"Suspensão"},
          {"nome":"Câmbio / Embreagem"},
          {"nome":"Vazamento (água / óleo)"},
          {"nome":"Elétrica"},
          {"nome":"Rodas (Condições / Parafusos)","foto_periodico":true},
          {"nome":"Água / Óleo (Nível e Pressão)"},
          {"nome":"Vidros, Limpador, Espelhos","foto_periodico":true},
          {"nome":"Portas (Maçanetas, Elevador)"},
          {"nome":"Boca de Lobo"}
        ]
      },
      {
        "nome": "Interno",
        "itens": [
          {"nome":"Painel (Condições)","foto_periodico":true},
          {"nome":"Bancos Dianteiros (Condições)"},
          {"nome":"Forração / Tapetes (Condições)"},
          {"nome":"Som / Autofalante"},
          {"nome":"Elétrica (Salão, Painel, Buzina)"},
          {"nome":"Limpeza do Baú","foto_periodico":true},
          {"nome":"Tampa da Mala","foto_periodico":true}
        ]
      },
      {
        "nome": "Outros / Acessórios",
        "itens": [
          {"nome":"CRLV"},
          {"nome":"CNH"},
          {"nome":"Estepe","foto_periodico":true},
          {"nome":"Triângulo"},
          {"nome":"Extintor"},
          {"nome":"Chave de Roda"},
          {"nome":"Calota"},
          {"nome":"Macaco"},
          {"nome":"Rastreamento"}
        ]
      }
    ]

    $json$::JSONB
);


-- ============================================================
-- 7. TEMPLATE GOL — REG.002
-- ============================================================

SELECT seed_template_checklist_oficial(

    'REG.002',

    '1',

    'Checklist Veículo Leve Gol — REG.002',

    'Checklist oficial de veículo leve Gol.',

    'veiculo_leve_gol',

    $json$

    [
      {
        "nome": "Mecânica",
        "itens": [
          {"nome":"Sistema de Freio"},
          {"nome":"Suspensão"},
          {"nome":"Câmbio / Embreagem"},
          {"nome":"Vazamento (água / óleo)"},
          {"nome":"Elétrica (Faróis, Giroflex, Luzes Intermitentes)"},
          {"nome":"Rodas (Condições / Parafusos)","foto_periodico":true},
          {"nome":"Água / Óleo (Nível e Pressão)"},
          {"nome":"Vidros, Limpador, Espelhos","foto_periodico":true},
          {"nome":"Portas (Maçanetas, Elevador)"},
          {"nome":"Boca de Lobo"}
        ]
      },
      {
        "nome": "Interno",
        "itens": [
          {"nome":"Painel (Condições)","foto_periodico":true},
          {"nome":"Bancos Dianteiros (Condições)"},
          {"nome":"Banco Traseiro (Condições)"},
          {"nome":"Forração / Tapetes (Condições)"},
          {"nome":"Elétrica (Salão, Painel, Buzina)"},
          {"nome":"Som / Autofalante"},
          {"nome":"Cama (Carro Batedor)"},
          {"nome":"Limpeza","foto_periodico":true}
        ]
      },
      {
        "nome": "Outros",
        "itens": [
          {"nome":"Documentos"},
          {"nome":"Licenças / Autorizações"},
          {"nome":"CTF"},
          {"nome":"Rastreamento"},
          {"nome":"Cones (Batedor)"},
          {"nome":"Bandeirolas (Batedor)"}
        ]
      },
      {
        "nome": "Acessórios",
        "itens": [
          {"nome":"Estepe","foto_periodico":true},
          {"nome":"Triângulo"},
          {"nome":"Macaco"},
          {"nome":"Extintor"},
          {"nome":"Chave de Roda"},
          {"nome":"Calota"}
        ]
      }
    ]

    $json$::JSONB
);


-- ============================================================
-- 8. TEMPLATE CARRETA P4 — REG.048
--
-- Entrada e Saida possuem os mesmos 35 itens.
-- Portanto existe UM template.
-- Entrada/Saida sao CONTEXTOS, nao templates diferentes.
-- ============================================================

SELECT seed_template_checklist_oficial(

    'REG.048',

    '00',

    'Checklist Equipamentos P4 — REG.048',

    'Checklist oficial de entrada e saída das carretas P4.',

    'carreta_p4',

    $json$

    [
      {
        "nome": "Itens Vistoriados",
        "itens": [
          {"nome":"Documento"},
          {"nome":"Laudo de Vistoria"},
          {"nome":"Permissão do Porto"},
          {"nome":"Adesivo ANTT"},
          {"nome":"Faixas Refletivas"},
          {"nome":"Assoalho","foto_periodico":true},
          {"nome":"Tampas L/D"},
          {"nome":"Tampas L/E"},
          {"nome":"Tampa de Sinalização"},
          {"nome":"Lateral L/D","foto_periodico":true},
          {"nome":"Lateral L/E","foto_periodico":true},
          {"nome":"Fueiros L/D"},
          {"nome":"Fueiros L/E"},
          {"nome":"Pé da Carreta L/D"},
          {"nome":"Pé da Carreta L/E"},
          {"nome":"Paralama L/D","foto_periodico":true},
          {"nome":"Paralama L/E","foto_periodico":true},
          {"nome":"Parachoque","foto_periodico":true},
          {"nome":"Placa"},
          {"nome":"Lacre da Placa"},
          {"nome":"Estepe"},
          {"nome":"Pneus","foto_periodico":true},
          {"nome":"Engate Rápido","foto_periodico":true},
          {"nome":"Lanterna Traseira L/D","foto_periodico":true},
          {"nome":"Lanterna Traseira L/E","foto_periodico":true},
          {"nome":"Lanterna Lateral L/D"},
          {"nome":"Lanterna Lateral L/E"},
          {"nome":"Parte Elétrica"},
          {"nome":"Tomada da Carreta"},
          {"nome":"Cuícas de Freio"},
          {"nome":"Mangueiras"},
          {"nome":"Lonas de Freio"},
          {"nome":"Fechos de Mola"},
          {"nome":"Pinos de Centro"},
          {"nome":"Pinos Lock","foto_periodico":true}
        ]
      }
    ]

    $json$::JSONB
);


-- ============================================================
-- 9. VINCULAR CAVALO AO REG.047
-- ============================================================

UPDATE checklist_perfis

SET template_id = (

    SELECT t.id

    FROM checklist_templates t

    WHERE t.codigo_registro =
        'REG.047'

    LIMIT 1
)

WHERE codigo =
    'cavalo';


-- ============================================================
-- 10. POLITICA DE FOTO DO REG.047
-- ============================================================

INSERT INTO checklist_item_foto_politicas (

    item_id,

    exige_inicial,

    exige_periodico,

    exige_operacional,

    exige_se_nao_ok
)

SELECT

    i.id,

    FALSE,

    CASE

        WHEN i.nome IN (
            'Pneus',
            'Tacógrafo',
            'Para-brisa',
            'Retrovisores'
        )
        THEN TRUE

        ELSE FALSE

    END,

    FALSE,

    TRUE

FROM checklist_templates t

JOIN checklist_template_versions tv
  ON tv.id =
    t.versao_atual_id

JOIN checklist_categorias c
  ON c.template_version_id =
    tv.id

JOIN checklist_items i
  ON i.categoria_id =
    c.id

WHERE t.codigo_registro =
    'REG.047'

  AND i.ativo =
    TRUE

ON CONFLICT (
    item_id
)

DO UPDATE SET

    exige_periodico =
        EXCLUDED.exige_periodico,

    exige_se_nao_ok =
        TRUE,

    atualizado_em =
        NOW();


INSERT INTO checklist_item_rules (

    item_id,
    regra,
    valor
)

SELECT

    i.id,

    'exige_foto_se_nao_ok',

    'true'

FROM checklist_templates t

JOIN checklist_template_versions tv
  ON tv.id =
    t.versao_atual_id

JOIN checklist_categorias c
  ON c.template_version_id =
    tv.id

JOIN checklist_items i
  ON i.categoria_id =
    c.id

WHERE t.codigo_registro =
    'REG.047'

  AND i.ativo =
    TRUE

ON CONFLICT (
    item_id,
    regra
)
DO NOTHING;


-- ============================================================
-- 11. 10 FOTOS BASE — CAVALO
-- ============================================================

INSERT INTO checklist_perfil_foto_slots (
    perfil_id,
    codigo,
    nome,
    descricao,
    ordem
)

SELECT
    cp.id,
    dados.codigo,
    dados.nome,
    dados.descricao,
    dados.ordem

FROM checklist_perfis cp

CROSS JOIN (

    VALUES

    (
        'frente',
        'Frente do cavalo',
        'Foto frontal completa.',
        1
    ),

    (
        'traseira',
        'Traseira do cavalo',
        'Foto traseira completa.',
        2
    ),

    (
        'lateral_direita',
        'Lateral direita',
        'Foto completa do lado direito.',
        3
    ),

    (
        'lateral_esquerda',
        'Lateral esquerda',
        'Foto completa do lado esquerdo.',
        4
    ),

    (
        'painel_km',
        'Painel e KM',
        'Painel ligado com hodômetro legível.',
        5
    ),

    (
        'cabine',
        'Cabine / interior',
        'Estado geral interno da cabine.',
        6
    ),

    (
        'pneus_direita',
        'Pneus lado direito',
        'Conjunto de pneus e rodas do lado direito.',
        7
    ),

    (
        'pneus_esquerda',
        'Pneus lado esquerdo',
        'Conjunto de pneus e rodas do lado esquerdo.',
        8
    ),

    (
        'quinta_roda_chassi',
        'Quinta roda / chassi',
        'Quinta roda e região traseira do chassi.',
        9
    ),

    (
        'identificacao',
        'Identificação do veículo',
        'Placa e identificação visual do equipamento.',
        10
    )

) AS dados(
    codigo,
    nome,
    descricao,
    ordem
)

WHERE cp.codigo =
    'cavalo'

ON CONFLICT (
    perfil_id,
    codigo
)
DO NOTHING;


-- ============================================================
-- 12. 10 FOTOS BASE — CARRETA
-- ============================================================

INSERT INTO checklist_perfil_foto_slots (
    perfil_id,
    codigo,
    nome,
    descricao,
    ordem
)

SELECT
    cp.id,
    dados.codigo,
    dados.nome,
    dados.descricao,
    dados.ordem

FROM checklist_perfis cp

CROSS JOIN (

    VALUES

    (
        'frente_pino_rei',
        'Frente / pino-rei',
        'Frente da carreta e região do pino-rei.',
        1
    ),

    (
        'traseira',
        'Traseira completa',
        'Traseira, lanternas e parachoque.',
        2
    ),

    (
        'lateral_direita',
        'Lateral direita',
        'Lateral direita completa.',
        3
    ),

    (
        'lateral_esquerda',
        'Lateral esquerda',
        'Lateral esquerda completa.',
        4
    ),

    (
        'assoalho',
        'Assoalho',
        'Estado geral do assoalho.',
        5
    ),

    (
        'pneus_direita',
        'Pneus lado direito',
        'Conjunto de pneus e rodas do lado direito.',
        6
    ),

    (
        'pneus_esquerda',
        'Pneus lado esquerdo',
        'Conjunto de pneus e rodas do lado esquerdo.',
        7
    ),

    (
        'sistema_traseiro',
        'Sistema traseiro',
        'Lanternas, sinalização e parachoque.',
        8
    ),

    (
        'apoio_estrutura',
        'Pés / estrutura inferior',
        'Pés de apoio e estrutura inferior.',
        9
    ),

    (
        'placa_identificacao',
        'Placa / identificação',
        'Placa, lacre e identificação da carreta.',
        10
    )

) AS dados(
    codigo,
    nome,
    descricao,
    ordem
)

WHERE cp.codigo =
    'carreta_p4'

ON CONFLICT (
    perfil_id,
    codigo
)
DO NOTHING;


-- ============================================================
-- 13. 10 FOTOS BASE — GOL
-- ============================================================

INSERT INTO checklist_perfil_foto_slots (
    perfil_id,
    codigo,
    nome,
    descricao,
    ordem
)

SELECT
    cp.id,
    dados.codigo,
    dados.nome,
    dados.descricao,
    dados.ordem

FROM checklist_perfis cp

CROSS JOIN (

    VALUES

    (
        'frente',
        'Frente',
        'Foto frontal completa.',
        1
    ),

    (
        'traseira',
        'Traseira',
        'Foto traseira completa.',
        2
    ),

    (
        'lateral_direita',
        'Lateral direita',
        'Lateral direita completa.',
        3
    ),

    (
        'lateral_esquerda',
        'Lateral esquerda',
        'Lateral esquerda completa.',
        4
    ),

    (
        'interior_dianteiro',
        'Interior dianteiro',
        'Painel, bancos e acabamento dianteiro.',
        5
    ),

    (
        'interior_traseiro',
        'Interior traseiro',
        'Banco e acabamento traseiro.',
        6
    ),

    (
        'painel_km',
        'Painel e KM',
        'Hodômetro legível.',
        7
    ),

    (
        'pneus_direita',
        'Pneus lado direito',
        'Pneus e rodas do lado direito.',
        8
    ),

    (
        'pneus_esquerda',
        'Pneus lado esquerdo',
        'Pneus e rodas do lado esquerdo.',
        9
    ),

    (
        'porta_malas',
        'Porta-malas / acessórios',
        'Porta-malas, estepe e acessórios.',
        10
    )

) AS dados(
    codigo,
    nome,
    descricao,
    ordem
)

WHERE cp.codigo =
    'veiculo_leve_gol'

ON CONFLICT (
    perfil_id,
    codigo
)
DO NOTHING;


-- ============================================================
-- 14. 10 FOTOS BASE — FIORINO
-- ============================================================

INSERT INTO checklist_perfil_foto_slots (
    perfil_id,
    codigo,
    nome,
    descricao,
    ordem
)

SELECT
    cp.id,
    dados.codigo,
    dados.nome,
    dados.descricao,
    dados.ordem

FROM checklist_perfis cp

CROSS JOIN (

    VALUES

    (
        'frente',
        'Frente',
        'Foto frontal completa.',
        1
    ),

    (
        'traseira',
        'Traseira',
        'Foto traseira completa.',
        2
    ),

    (
        'lateral_direita',
        'Lateral direita',
        'Lateral direita completa.',
        3
    ),

    (
        'lateral_esquerda',
        'Lateral esquerda',
        'Lateral esquerda completa.',
        4
    ),

    (
        'cabine',
        'Cabine',
        'Estado geral da cabine.',
        5
    ),

    (
        'painel_km',
        'Painel e KM',
        'Painel ligado com hodômetro legível.',
        6
    ),

    (
        'compartimento_carga',
        'Compartimento de carga',
        'Estado geral e limpeza do compartimento.',
        7
    ),

    (
        'pneus_direita',
        'Pneus lado direito',
        'Pneus e rodas do lado direito.',
        8
    ),

    (
        'pneus_esquerda',
        'Pneus lado esquerdo',
        'Pneus e rodas do lado esquerdo.',
        9
    ),

    (
        'acessorios',
        'Acessórios / estepe',
        'Estepe e acessórios obrigatórios.',
        10
    )

) AS dados(
    codigo,
    nome,
    descricao,
    ordem
)

WHERE cp.codigo =
    'veiculo_leve_fiorino'

ON CONFLICT (
    perfil_id,
    codigo
)
DO NOTHING;


-- ============================================================
-- 15. VALIDAR FOTO BASE
-- ============================================================

CREATE OR REPLACE FUNCTION
    listar_fotos_base_faltantes(
        p_checklist_id UUID
    )

RETURNS TABLE (

    slot_id UUID,
    codigo TEXT,
    nome TEXT,
    ordem SMALLINT
)

LANGUAGE sql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

    SELECT

        s.id,
        s.codigo,
        s.nome,
        s.ordem

    FROM checklists c

    JOIN checklist_perfis cp
      ON cp.id =
        c.checklist_perfil_id

    JOIN checklist_perfil_foto_slots s
      ON s.perfil_id =
        cp.id

     AND s.ativo =
        TRUE

     AND s.obrigatoria =
        TRUE

    LEFT JOIN checklist_fotos_base fb
      ON fb.checklist_id =
        c.id

     AND fb.slot_id =
        s.id

    WHERE c.id =
        p_checklist_id

      AND c.tipo::TEXT IN (
          'base',
          'inicial'
      )

      AND fb.id IS NULL

    ORDER BY
        s.ordem;

$$;


-- ============================================================
-- 16. ASSOCIAR FOTO BASE
-- ============================================================

CREATE OR REPLACE FUNCTION
    associar_foto_base_checklist(

        p_checklist_id UUID,

        p_slot_id UUID,

        p_foto_id UUID
    )

RETURNS UUID

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_perfil_id UUID;

    v_tipo TEXT;

    v_foto_checklist_id UUID;

    v_resultado UUID;

BEGIN

    SELECT

        c.checklist_perfil_id,
        c.tipo::TEXT

    INTO

        v_perfil_id,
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
            'Foto base somente pode ser associada ao checklist inicial.';
    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM checklist_perfil_foto_slots s

        WHERE s.id =
            p_slot_id

          AND s.perfil_id =
            v_perfil_id

          AND s.ativo =
            TRUE
    )
    THEN

        RAISE EXCEPTION
            'Posicao de foto invalida para este perfil.';
    END IF;


    SELECT f.checklist_id

    INTO v_foto_checklist_id

    FROM checklist_fotos f

    WHERE f.id =
        p_foto_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Foto nao encontrada.';
    END IF;


    IF v_foto_checklist_id IS DISTINCT FROM
        p_checklist_id
    THEN

        RAISE EXCEPTION
            'Foto nao pertence a este checklist.';
    END IF;


    INSERT INTO checklist_fotos_base (

        checklist_id,
        slot_id,
        foto_id,
        criado_por

    )
    VALUES (

        p_checklist_id,
        p_slot_id,
        p_foto_id,
        auth.uid()
    )

    ON CONFLICT (
        checklist_id,
        slot_id
    )

    DO UPDATE SET

        foto_id =
            EXCLUDED.foto_id,

        criado_por =
            auth.uid(),

        criado_em =
            NOW()

    RETURNING id
    INTO v_resultado;


    RETURN v_resultado;

END;

$$;


-- ============================================================
-- 17. RLS
-- ============================================================

ALTER TABLE checklist_perfil_foto_slots
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE checklist_fotos_base
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE checklist_item_foto_politicas
    ENABLE ROW LEVEL SECURITY;


CREATE POLICY
    checklist_perfil_foto_slots_select

ON checklist_perfil_foto_slots

FOR SELECT

TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_fotos_base_select

ON checklist_fotos_base

FOR SELECT

TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_fotos_base_manage

ON checklist_fotos_base

FOR ALL

TO authenticated

USING (

    EXISTS (

        SELECT 1

        FROM checklists c

        WHERE c.id =
            checklist_id

          AND (
              c.responsavel_id =
                  auth.uid()

              OR get_user_perfil() =
                  'admin'

              OR usuario_tem_modulo_codigo(
                  'frota',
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
          )
    )
)

WITH CHECK (

    EXISTS (

        SELECT 1

        FROM checklists c

        WHERE c.id =
            checklist_id

          AND (
              c.responsavel_id =
                  auth.uid()

              OR get_user_perfil() =
                  'admin'

              OR usuario_tem_modulo_codigo(
                  'frota',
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
          )
    )
);


CREATE POLICY
    checklist_item_foto_politicas_select

ON checklist_item_foto_politicas

FOR SELECT

TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_item_foto_politicas_admin

ON checklist_item_foto_politicas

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


-- ============================================================
-- 18. GRANTS
-- ============================================================

GRANT SELECT
ON checklist_perfil_foto_slots
TO authenticated;


GRANT SELECT, INSERT, UPDATE, DELETE
ON checklist_fotos_base
TO authenticated;


GRANT SELECT
ON checklist_item_foto_politicas
TO authenticated;


GRANT EXECUTE
ON FUNCTION listar_fotos_base_faltantes(
    UUID
)
TO authenticated;


GRANT EXECUTE
ON FUNCTION associar_foto_base_checklist(
    UUID,
    UUID,
    UUID
)
TO authenticated;


-- ============================================================
-- 19. REMOVER HELPER DE SEED
-- ============================================================

DROP FUNCTION
    seed_template_checklist_oficial(
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        TEXT,
        JSONB
    );


-- ============================================================
-- FIM MIGRATION 034
-- ============================================================