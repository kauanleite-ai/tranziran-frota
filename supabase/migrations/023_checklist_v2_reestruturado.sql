BEGIN;


-- ============================================================
-- TRZ FROTA V2
-- MIGRATION 023
--
-- CHECKLIST V2 REESTRUTURADO
--
-- Mantem historico da V1.
-- Cria nova versao publicada do template.
-- ============================================================


-- ============================================================
-- 1. TIPO DE DETALHAMENTO DO ITEM
--
-- padrao
-- pneu
-- foto_evidencia
-- ============================================================

ALTER TABLE checklist_items

ADD COLUMN IF NOT EXISTS
    tipo_detalhamento TEXT
    NOT NULL
    DEFAULT 'padrao';


DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname =
            'checklist_items_tipo_detalhamento_check'
    )
    THEN

        ALTER TABLE checklist_items

        ADD CONSTRAINT
            checklist_items_tipo_detalhamento_check

        CHECK (
            tipo_detalhamento IN (
                'padrao',
                'pneu',
                'foto_evidencia'
            )
        );

    END IF;

END
$$;



-- ============================================================
-- 2. DETALHAMENTO DE PNEUS
--
-- Uma mesma resposta pode ter varios pneus com problema.
-- Cada pneu pode possuir um ou mais defeitos.
-- ============================================================

CREATE TABLE IF NOT EXISTS
checklist_resposta_pneus (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    resposta_id UUID NOT NULL
        REFERENCES checklist_respostas(id)
        ON DELETE CASCADE,

    defeito_id UUID NOT NULL
        REFERENCES manutencao_defeitos(id)
        ON DELETE RESTRICT,

    lado TEXT NOT NULL,

    eixo SMALLINT,

    posicao TEXT NOT NULL,

    ordem INTEGER NOT NULL
        DEFAULT 0,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    CHECK (
        lado IN (
            'E',
            'D',
            'estepe'
        )
    ),

    CHECK (
        eixo IS NULL
        OR eixo IN (
            1,
            2
        )
    ),

    CHECK (
        posicao IN (
            'interno',
            'externo',
            'estepe'
        )
    ),

    CHECK (

        (
            lado = 'estepe'
            AND eixo IS NULL
            AND posicao = 'estepe'
        )

        OR

        (
            lado IN (
                'E',
                'D'
            )

            AND eixo IN (
                1,
                2
            )

            AND posicao IN (
                'interno',
                'externo'
            )
        )
    ),

    UNIQUE (
        resposta_id,
        defeito_id,
        lado,
        eixo,
        posicao
    )
);


CREATE INDEX IF NOT EXISTS
    checklist_resposta_pneus_resposta_idx

ON checklist_resposta_pneus (
    resposta_id
);


ALTER TABLE checklist_resposta_pneus
    ENABLE ROW LEVEL SECURITY;



DROP POLICY IF EXISTS
    "checklist_resposta_pneus_select"
ON checklist_resposta_pneus;


CREATE POLICY
    "checklist_resposta_pneus_select"

ON checklist_resposta_pneus

FOR SELECT
TO authenticated

USING (

    get_user_perfil() =
        'admin'

    OR EXISTS (

        SELECT 1

        FROM checklist_respostas resposta

        JOIN checklists checklist
          ON checklist.id =
             resposta.checklist_id

        WHERE resposta.id =
            resposta_id

          AND (

              checklist.responsavel_id =
                  auth.uid()

              OR EXISTS (

                  SELECT 1

                  FROM modulos modulo

                  WHERE modulo.codigo =
                      'checklist'

                    AND modulo.ativo =
                        TRUE

                    AND usuario_pode_modulo_id(
                        modulo.id,
                        'visualizar'
                    )
              )
          )
    )
);



DROP POLICY IF EXISTS
    "checklist_resposta_pneus_insert"
ON checklist_resposta_pneus;


CREATE POLICY
    "checklist_resposta_pneus_insert"

ON checklist_resposta_pneus

FOR INSERT
TO authenticated

WITH CHECK (

    get_user_perfil() =
        'admin'

    OR EXISTS (

        SELECT 1

        FROM checklist_respostas resposta

        JOIN checklists checklist
          ON checklist.id =
             resposta.checklist_id

        WHERE resposta.id =
            resposta_id

          AND checklist.responsavel_id =
              auth.uid()
    )
);



-- ============================================================
-- 3. NOVOS GRUPOS NECESSARIOS
-- ============================================================

INSERT INTO manutencao_grupos (
    nome,
    descricao,
    ordem
)
VALUES

(
    'Rastreamento / Telemetria',
    'Rádio, teclado de rastreamento, sensores e dispositivos de monitoramento.',
    210
),

(
    'Equipamentos obrigatórios',
    'Ferramentas, equipamentos de emergência, segurança e apoio operacional.',
    220
),

(
    'Acessórios externos',
    'Acessórios externos do cavalo mecânico.',
    230
),

(
    'Instrumentação',
    'Tacógrafo e instrumentos de registro e medição.',
    240
),

(
    'Conservação / Limpeza',
    'Conservação, organização e higienização do veículo.',
    250
)

ON CONFLICT DO NOTHING;



-- ============================================================
-- 4. NOVOS DEFEITOS
-- ============================================================

CREATE TEMP TABLE tmp_defeitos_v2 (

    grupo_nome TEXT NOT NULL,

    defeito_nome TEXT NOT NULL,

    impeditivo BOOLEAN NOT NULL
        DEFAULT FALSE
)
ON COMMIT DROP;


INSERT INTO tmp_defeitos_v2 (
    grupo_nome,
    defeito_nome,
    impeditivo
)
VALUES

-- RASTREAMENTO

(
    'Rastreamento / Telemetria',
    'Rádio inoperante ou danificado',
    FALSE
),

(
    'Rastreamento / Telemetria',
    'Teclado de rastreamento inoperante ou danificado',
    FALSE
),

(
    'Rastreamento / Telemetria',
    'Botão de pânico inoperante',
    FALSE
),

(
    'Rastreamento / Telemetria',
    'Sensor de porta inoperante',
    FALSE
),


-- CABINE

(
    'Cabine',
    'Capas danificadas ou ausentes',
    FALSE
),

(
    'Cabine',
    'Tapetes danificados ou ausentes',
    FALSE
),


-- LIMPEZA

(
    'Conservação / Limpeza',
    'Cabine suja ou necessita higienização',
    FALSE
),


-- EQUIPAMENTOS

(
    'Equipamentos obrigatórios',
    'Chave de roda ausente ou danificada',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Chave de segredo ausente ou danificada',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Chave de cabinar ausente ou danificada',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Rabo de força ausente ou danificado',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Macaco ausente ou danificado',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Triângulo ausente ou danificado',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'Extintor ausente, vencido ou irregular',
    FALSE
),

(
    'Equipamentos obrigatórios',
    'EPI ausente, incompleto ou irregular',
    FALSE
),


-- CAVALO

(
    'Visibilidade',
    'Retrovisor danificado, ausente ou com visibilidade comprometida',
    FALSE
),

(
    'Acessórios externos',
    'Calha de chuva danificada ou ausente',
    FALSE
),

(
    'Sistema elétrico',
    'Tampa das baterias danificada ou ausente',
    FALSE
),

(
    'Acessórios externos',
    'Antena danificada ou ausente',
    FALSE
),

(
    'Acessórios externos',
    'Corote danificado ou ausente',
    FALSE
),

(
    'Instrumentação',
    'Tacógrafo inoperante ou com avaria',
    FALSE
);


INSERT INTO manutencao_defeitos (
    grupo_id,
    nome,
    impeditivo,
    ativo
)

SELECT
    grupo.id,
    seed.defeito_nome,
    seed.impeditivo,
    TRUE

FROM tmp_defeitos_v2 seed

JOIN manutencao_grupos grupo
  ON LOWER(
        grupo.nome
     ) =
     LOWER(
        seed.grupo_nome
     )

WHERE NOT EXISTS (

    SELECT 1

    FROM manutencao_defeitos defeito

    WHERE defeito.grupo_id =
        grupo.id

      AND LOWER(
            defeito.nome
          ) =
          LOWER(
            seed.defeito_nome
          )
);



-- ============================================================
-- 5. TEMPLATE VERSION 2
-- ============================================================

INSERT INTO checklist_template_versions (
    id,
    template_id,
    versao,
    publicado,
    publicado_em,
    criado_por
)
VALUES (
    '00000000-0000-0000-0002-000000000002',
    '00000000-0000-0000-0001-000000000001',
    2,
    TRUE,
    NOW(),
    NULL
);



-- ============================================================
-- 6. CATEGORIAS DA V2
--
-- Documentacao nao entra.
-- Carreta / bau / container nao entram.
-- ============================================================

INSERT INTO checklist_categorias (
    id,
    template_version_id,
    nome,
    descricao,
    ordem,
    ativo
)
VALUES

(
    '11000000-0002-0000-0000-000000000001',
    '00000000-0000-0000-0002-000000000002',
    'Interno',
    'Cabine, rastreamento, segurança e conservação interna.',
    1,
    TRUE
),

(
    '11000000-0004-0000-0000-000000000001',
    '00000000-0000-0000-0002-000000000002',
    'Equipamentos de Segurança',
    'Ferramentas e equipamentos obrigatórios.',
    2,
    TRUE
),

(
    '11000000-0005-0000-0000-000000000001',
    '00000000-0000-0000-0002-000000000002',
    'Cavalo',
    'Inspeção externa e operacional do cavalo mecânico.',
    3,
    TRUE
);



-- ============================================================
-- 7. ITENS - INTERNO
--
-- 19 ITENS
-- ============================================================

INSERT INTO checklist_items (
    id,
    categoria_id,
    nome,
    descricao,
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
    ativo,
    tipo_detalhamento
)
VALUES

(
    '22000000-0002-0000-0000-000000000001',
    '11000000-0002-0000-0000-000000000001',
    'Rádio',
    NULL,
    'status_padrao',
    TRUE,
    TRUE,
    FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    1,
    TRUE,
    'padrao'
),

(
    '22000000-0002-0000-0000-000000000002',
    '11000000-0002-0000-0000-000000000001',
    'Teclado de rastreamento',
    NULL,
    'status_padrao',
    TRUE,
    TRUE,
    FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    2,
    TRUE,
    'padrao'
),

(
    '22000000-0002-0000-0000-000000000003',
    '11000000-0002-0000-0000-000000000001',
    'Botão de pânico',
    NULL,
    'status_padrao',
    FALSE,
    TRUE,
    FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    3,
    TRUE,
    'padrao'
),

(
    '22000000-0002-0000-0000-000000000004',
    '11000000-0002-0000-0000-000000000001',
    'Painel',
    NULL,
    'status_padrao',
    TRUE,
    TRUE,
    FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    4,
    TRUE,
    'padrao'
),

(
    '22000000-0002-0000-0000-000000000005',
    '11000000-0002-0000-0000-000000000001',
    'Bancos',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    5,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000006',
    '11000000-0002-0000-0000-000000000001',
    'Forração',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    6,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000007',
    '11000000-0002-0000-0000-000000000001',
    'Cortinas',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    7,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000008',
    '11000000-0002-0000-0000-000000000001',
    'Climatizador',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    8,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000009',
    '11000000-0002-0000-0000-000000000001',
    'Cinto de segurança',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    9,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000010',
    '11000000-0002-0000-0000-000000000001',
    'Iluminação interna',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    10,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000011',
    '11000000-0002-0000-0000-000000000001',
    'Alto-falante',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    11,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000012',
    '11000000-0002-0000-0000-000000000001',
    'Sensores de porta',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    12,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000013',
    '11000000-0002-0000-0000-000000000001',
    'Armário',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    13,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000014',
    '11000000-0002-0000-0000-000000000001',
    'Cama',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    14,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000015',
    '11000000-0002-0000-0000-000000000001',
    'Capas',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    15,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000016',
    '11000000-0002-0000-0000-000000000001',
    'Tapetes',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    16,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000017',
    '11000000-0002-0000-0000-000000000001',
    'Pistola de ar',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    17,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000018',
    '11000000-0002-0000-0000-000000000001',
    'Buzina',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    18,TRUE,'padrao'
),

(
    '22000000-0002-0000-0000-000000000019',
    '11000000-0002-0000-0000-000000000001',
    'Limpeza',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    19,TRUE,'padrao'
);



-- ============================================================
-- 8. EQUIPAMENTOS DE SEGURANCA
--
-- 8 ITENS
--
-- Apenas EPI exige foto.
-- A descricao deixa claro que a foto deve conter
-- TODOS OS EQUIPAMENTOS JUNTOS.
-- ============================================================

INSERT INTO checklist_items (
    id,
    categoria_id,
    nome,
    descricao,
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
    ativo,
    tipo_detalhamento
)
VALUES

(
    '22000000-0004-0000-0000-000000000001',
    '11000000-0004-0000-0000-000000000001',
    'Chave de roda',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    1,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000002',
    '11000000-0004-0000-0000-000000000001',
    'Chave de segredo',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    2,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000003',
    '11000000-0004-0000-0000-000000000001',
    'Chave de cabinar',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    3,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000004',
    '11000000-0004-0000-0000-000000000001',
    'Rabo de força',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    4,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000005',
    '11000000-0004-0000-0000-000000000001',
    'Macaco',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    5,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000006',
    '11000000-0004-0000-0000-000000000001',
    'Triângulo',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    6,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000007',
    '11000000-0004-0000-0000-000000000001',
    'Extintor',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    7,TRUE,'padrao'
),

(
    '22000000-0004-0000-0000-000000000008',
    '11000000-0004-0000-0000-000000000001',
    'EPI',
    'Foto obrigatória: reúna os equipamentos de segurança e registre uma foto do conjunto.',
    'status_padrao',
    TRUE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    8,TRUE,'padrao'
);



-- ============================================================
-- 9. CAVALO
--
-- 16 perguntas + 4 evidencias fotograficas.
-- ============================================================

INSERT INTO checklist_items (
    id,
    categoria_id,
    nome,
    descricao,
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
    ativo,
    tipo_detalhamento
)
VALUES

(
    '22000000-0005-0000-0000-000000000001',
    '11000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    1,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000002',
    '11000000-0005-0000-0000-000000000001',
    'Nível de água / arrefecimento',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    2,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000003',
    '11000000-0005-0000-0000-000000000001',
    'Nível de óleo',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    3,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000004',
    '11000000-0005-0000-0000-000000000001',
    'Pressão do óleo',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    4,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000005',
    '11000000-0005-0000-0000-000000000001',
    'Pneus',
    'Em caso de não conformidade, informe lado, eixo e posição do pneu.',
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    5,TRUE,'pneu'
),

(
    '22000000-0005-0000-0000-000000000006',
    '11000000-0005-0000-0000-000000000001',
    'Tanque - lado esquerdo',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    6,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000007',
    '11000000-0005-0000-0000-000000000001',
    'Tanque - lado direito',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    7,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000008',
    '11000000-0005-0000-0000-000000000001',
    'Tanque / sistema ARLA',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    8,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000009',
    '11000000-0005-0000-0000-000000000001',
    'Para-brisa',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    9,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000010',
    '11000000-0005-0000-0000-000000000001',
    'Limpador de para-brisa',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    10,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000011',
    '11000000-0005-0000-0000-000000000001',
    'Retrovisores',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    11,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000012',
    '11000000-0005-0000-0000-000000000001',
    'Calhas de chuva',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    12,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000013',
    '11000000-0005-0000-0000-000000000001',
    'Tampa das baterias',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    13,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000014',
    '11000000-0005-0000-0000-000000000001',
    'Antena',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    14,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000015',
    '11000000-0005-0000-0000-000000000001',
    'Corote',
    NULL,
    'status_padrao',
    FALSE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    15,TRUE,'padrao'
),

(
    '22000000-0005-0000-0000-000000000016',
    '11000000-0005-0000-0000-000000000001',
    'Tacógrafo',
    NULL,
    'status_padrao',
    TRUE,TRUE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    16,TRUE,'padrao'
),


-- ------------------------------------------------------------
-- FOTOS EXTERNAS
-- ------------------------------------------------------------

(
    '22000000-0005-0000-0000-000000000017',
    '11000000-0005-0000-0000-000000000001',
    'Foto - Frente do cavalo',
    'Registre a frente completa do veículo.',
    'status_padrao',
    TRUE,FALSE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    17,TRUE,'foto_evidencia'
),

(
    '22000000-0005-0000-0000-000000000018',
    '11000000-0005-0000-0000-000000000001',
    'Foto - Lado direito',
    'Registre o lado direito completo do veículo.',
    'status_padrao',
    TRUE,FALSE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    18,TRUE,'foto_evidencia'
),

(
    '22000000-0005-0000-0000-000000000019',
    '11000000-0005-0000-0000-000000000001',
    'Foto - Lado esquerdo',
    'Registre o lado esquerdo completo do veículo.',
    'status_padrao',
    TRUE,FALSE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    19,TRUE,'foto_evidencia'
),

(
    '22000000-0005-0000-0000-000000000020',
    '11000000-0005-0000-0000-000000000001',
    'Foto - Parte traseira',
    'Registre a parte traseira completa do veículo.',
    'status_padrao',
    TRUE,FALSE,FALSE,
    TRUE,FALSE,FALSE,TRUE,FALSE,FALSE,
    20,TRUE,'foto_evidencia'
);



-- ============================================================
-- 10. MATRIZ ITEM V2 -> GRUPO -> DEFEITO
-- ============================================================

CREATE TEMP TABLE tmp_matriz_v2 (

    item_id UUID NOT NULL,

    grupo_nome TEXT NOT NULL,

    defeito_nome TEXT NOT NULL,

    ordem INTEGER NOT NULL
        DEFAULT 0
)
ON COMMIT DROP;


INSERT INTO tmp_matriz_v2 (
    item_id,
    grupo_nome,
    defeito_nome,
    ordem
)
VALUES

-- ============================================================
-- INTERNO
-- ============================================================

(
    '22000000-0002-0000-0000-000000000001',
    'Rastreamento / Telemetria',
    'Rádio inoperante ou danificado',
    10
),

(
    '22000000-0002-0000-0000-000000000002',
    'Rastreamento / Telemetria',
    'Teclado de rastreamento inoperante ou danificado',
    10
),

(
    '22000000-0002-0000-0000-000000000003',
    'Rastreamento / Telemetria',
    'Botão de pânico inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000004',
    'Sistema elétrico',
    'Painel ou instrumentação com falha',
    10
),

(
    '22000000-0002-0000-0000-000000000005',
    'Cabine',
    'Banco danificado ou ajuste inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000006',
    'Cabine',
    'Forração danificada',
    10
),

(
    '22000000-0002-0000-0000-000000000007',
    'Cabine',
    'Cortina danificada',
    10
),

(
    '22000000-0002-0000-0000-000000000008',
    'Ar-condicionado',
    'Climatizador ou ar-condicionado inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000008',
    'Ar-condicionado',
    'Baixa eficiência de climatização',
    20
),

(
    '22000000-0002-0000-0000-000000000009',
    'Segurança',
    'Cinto de segurança danificado ou inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000010',
    'Sinalização / Iluminação',
    'Iluminação interna inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000011',
    'Cabine',
    'Alto-falante inoperante ou danificado',
    10
),

(
    '22000000-0002-0000-0000-000000000012',
    'Rastreamento / Telemetria',
    'Sensor de porta inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000013',
    'Cabine',
    'Armário danificado',
    10
),

(
    '22000000-0002-0000-0000-000000000014',
    'Cabine',
    'Cama danificada',
    10
),

(
    '22000000-0002-0000-0000-000000000015',
    'Cabine',
    'Capas danificadas ou ausentes',
    10
),

(
    '22000000-0002-0000-0000-000000000016',
    'Cabine',
    'Tapetes danificados ou ausentes',
    10
),

(
    '22000000-0002-0000-0000-000000000017',
    'Cabine',
    'Pistola de ar danificada ou inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000018',
    'Segurança',
    'Buzina inoperante',
    10
),

(
    '22000000-0002-0000-0000-000000000019',
    'Conservação / Limpeza',
    'Cabine suja ou necessita higienização',
    10
),


-- ============================================================
-- EQUIPAMENTOS DE SEGURANCA
-- ============================================================

(
    '22000000-0004-0000-0000-000000000001',
    'Equipamentos obrigatórios',
    'Chave de roda ausente ou danificada',
    10
),

(
    '22000000-0004-0000-0000-000000000002',
    'Equipamentos obrigatórios',
    'Chave de segredo ausente ou danificada',
    10
),

(
    '22000000-0004-0000-0000-000000000003',
    'Equipamentos obrigatórios',
    'Chave de cabinar ausente ou danificada',
    10
),

(
    '22000000-0004-0000-0000-000000000004',
    'Equipamentos obrigatórios',
    'Rabo de força ausente ou danificado',
    10
),

(
    '22000000-0004-0000-0000-000000000005',
    'Equipamentos obrigatórios',
    'Macaco ausente ou danificado',
    10
),

(
    '22000000-0004-0000-0000-000000000006',
    'Equipamentos obrigatórios',
    'Triângulo ausente ou danificado',
    10
),

(
    '22000000-0004-0000-0000-000000000007',
    'Equipamentos obrigatórios',
    'Extintor ausente, vencido ou irregular',
    10
),

(
    '22000000-0004-0000-0000-000000000008',
    'Equipamentos obrigatórios',
    'EPI ausente, incompleto ou irregular',
    10
),


-- ============================================================
-- CAVALO
-- ============================================================

-- SISTEMA ELETRICO

(
    '22000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    'Falha elétrica geral',
    10
),

(
    '22000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    'Bateria ou sistema de partida com falha',
    20
),

(
    '22000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    'Alternador ou sistema de carga com falha',
    30
),

(
    '22000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    'Painel ou instrumentação com falha',
    40
),

(
    '22000000-0005-0000-0000-000000000001',
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    50
),


-- ARREFECIMENTO

(
    '22000000-0005-0000-0000-000000000002',
    'Arrefecimento',
    'Nível do líquido de arrefecimento baixo',
    10
),


-- OLEO

(
    '22000000-0005-0000-0000-000000000003',
    'Motor',
    'Nível de óleo baixo',
    10
),

(
    '22000000-0005-0000-0000-000000000004',
    'Motor',
    'Pressão de óleo irregular',
    10
),


-- PNEUS

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Desgaste irregular',
    10
),

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Sulco abaixo do limite',
    20
),

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Corte, bolha ou avaria',
    30
),

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Baixa pressão',
    40
),

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Pneu furado ou murcho',
    50
),

(
    '22000000-0005-0000-0000-000000000005',
    'Pneus',
    'Estepe ausente ou inadequado',
    60
),


-- TANQUE ESQUERDO

(
    '22000000-0005-0000-0000-000000000006',
    'Combustível / ARLA',
    'Vazamento de combustível',
    10
),

(
    '22000000-0005-0000-0000-000000000006',
    'Combustível / ARLA',
    'Tanque danificado',
    20
),

(
    '22000000-0005-0000-0000-000000000006',
    'Combustível / ARLA',
    'Tampa ou vedação do tanque danificada',
    30
),


-- TANQUE DIREITO

(
    '22000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Vazamento de combustível',
    10
),

(
    '22000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Tanque danificado',
    20
),

(
    '22000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Tampa ou vedação do tanque danificada',
    30
),


-- ARLA

(
    '22000000-0005-0000-0000-000000000008',
    'Combustível / ARLA',
    'Vazamento ou falha no sistema ARLA',
    10
),


-- PARA-BRISA

(
    '22000000-0005-0000-0000-000000000009',
    'Visibilidade',
    'Para-brisa trincado ou danificado',
    10
),


-- LIMPADOR

(
    '22000000-0005-0000-0000-000000000010',
    'Visibilidade',
    'Limpador inoperante',
    10
),

(
    '22000000-0005-0000-0000-000000000010',
    'Visibilidade',
    'Palheta do limpador desgastada',
    20
),

(
    '22000000-0005-0000-0000-000000000010',
    'Visibilidade',
    'Lavador do para-brisa inoperante',
    30
),


-- RETROVISOR

(
    '22000000-0005-0000-0000-000000000011',
    'Visibilidade',
    'Retrovisor danificado, ausente ou com visibilidade comprometida',
    10
),


-- CALHA

(
    '22000000-0005-0000-0000-000000000012',
    'Acessórios externos',
    'Calha de chuva danificada ou ausente',
    10
),


-- BATERIAS

(
    '22000000-0005-0000-0000-000000000013',
    'Sistema elétrico',
    'Tampa das baterias danificada ou ausente',
    10
),


-- ANTENA

(
    '22000000-0005-0000-0000-000000000014',
    'Acessórios externos',
    'Antena danificada ou ausente',
    10
),


-- COROTE

(
    '22000000-0005-0000-0000-000000000015',
    'Acessórios externos',
    'Corote danificado ou ausente',
    10
),


-- TACOGRAFO

(
    '22000000-0005-0000-0000-000000000016',
    'Instrumentação',
    'Tacógrafo inoperante ou com avaria',
    10
);



INSERT INTO checklist_item_defeitos (
    item_id,
    defeito_id,
    padrao,
    ordem,
    ativo
)

SELECT
    matriz.item_id,
    defeito.id,
    FALSE,
    matriz.ordem,
    TRUE

FROM tmp_matriz_v2 matriz

JOIN manutencao_grupos grupo
  ON LOWER(
        grupo.nome
     ) =
     LOWER(
        matriz.grupo_nome
     )

JOIN manutencao_defeitos defeito
  ON defeito.grupo_id =
     grupo.id

 AND LOWER(
        defeito.nome
     ) =
     LOWER(
        matriz.defeito_nome
     )

ON CONFLICT (
    item_id,
    defeito_id
)
DO UPDATE SET

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE;



-- ============================================================
-- 11. PUBLICAR V2
-- ============================================================

UPDATE checklist_templates

SET versao_atual_id =
    '00000000-0000-0000-0002-000000000002'

WHERE id =
    '00000000-0000-0000-0001-000000000001';



COMMIT;