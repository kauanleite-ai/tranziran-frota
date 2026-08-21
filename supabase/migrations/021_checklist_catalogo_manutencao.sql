BEGIN;


-- ============================================================
-- TRZ FROTA V2
-- MIGRATION 021
--
-- CASAMENTO:
--
-- CHECKLIST
--    ↓
-- ITEM
--    ↓
-- DEFEITOS POSSIVEIS
--    ↓
-- GRUPO TECNICO
--    ↓
-- ROTEAMENTO
--
-- Esta migration NAO cria OS automaticamente ainda.
-- ============================================================


-- ============================================================
-- 0. VALIDAR DEPENDENCIAS
-- ============================================================

DO $$
BEGIN

    IF to_regclass(
        'public.manutencao_grupos'
    ) IS NULL THEN

        RAISE EXCEPTION
            'Tabela manutencao_grupos nao encontrada. Aplique primeiro o M2 do Catalogo de Manutencao.';

    END IF;


    IF to_regclass(
        'public.manutencao_defeitos'
    ) IS NULL THEN

        RAISE EXCEPTION
            'Tabela manutencao_defeitos nao encontrada. Aplique primeiro o M2 do Catalogo de Manutencao.';

    END IF;

END
$$;



-- ============================================================
-- 1. COMPLEMENTAR GRUPOS TECNICOS
-- ============================================================

INSERT INTO manutencao_grupos (
    nome,
    descricao,
    ordem
)
VALUES

(
    'Pneus',
    'Pneus, pressão, desgaste, sulco, avarias e estepe.',
    120
),

(
    'Combustível / ARLA',
    'Tanques, alimentação de combustível, tampas, vedação e ARLA.',
    130
),

(
    'Visibilidade',
    'Para-brisa, limpadores, lavadores e itens de visibilidade.',
    140
),

(
    'Acoplamento',
    'Quinta roda, travamento, engate e trava lock.',
    150
),

(
    'Estrutura / Implemento',
    'Assoalho, laterais, tampas e estrutura de implementos.',
    160
),

(
    'Portas / Fechamentos',
    'Portas, travas, fechaduras e sistemas de fechamento.',
    170
),

(
    'Sinalização / Iluminação',
    'Lanternas, sinalização e iluminação dos veículos e implementos.',
    180
),

(
    'Pneumático',
    'Linhas, conexões, válvulas e vazamentos do sistema pneumático.',
    190
),

(
    'Segurança',
    'Componentes diretamente relacionados à segurança operacional.',
    200
)

ON CONFLICT DO NOTHING;



-- ============================================================
-- 2. DEFEITOS BASE
-- ============================================================

CREATE TEMP TABLE tmp_defeitos_seed (
    grupo_nome TEXT NOT NULL,
    defeito_nome TEXT NOT NULL,
    descricao TEXT,
    impeditivo BOOLEAN NOT NULL DEFAULT FALSE
)
ON COMMIT DROP;


INSERT INTO tmp_defeitos_seed (
    grupo_nome,
    defeito_nome,
    descricao,
    impeditivo
)
VALUES

-- ------------------------------------------------------------
-- CABINE
-- ------------------------------------------------------------

(
    'Cabine',
    'Alto-falante inoperante ou danificado',
    NULL,
    FALSE
),

(
    'Cabine',
    'Armário danificado',
    NULL,
    FALSE
),

(
    'Cabine',
    'Banco danificado ou ajuste inoperante',
    NULL,
    FALSE
),

(
    'Cabine',
    'Cama danificada',
    NULL,
    FALSE
),

(
    'Cabine',
    'Forração danificada',
    NULL,
    FALSE
),

(
    'Cabine',
    'Cortina danificada',
    NULL,
    FALSE
),

(
    'Cabine',
    'Pistola de ar danificada ou inoperante',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- CLIMATIZACAO
-- ------------------------------------------------------------

(
    'Ar-condicionado',
    'Climatizador ou ar-condicionado inoperante',
    NULL,
    FALSE
),

(
    'Ar-condicionado',
    'Baixa eficiência de climatização',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- SEGURANCA
-- ------------------------------------------------------------

(
    'Segurança',
    'Cinto de segurança danificado ou inoperante',
    NULL,
    FALSE
),

(
    'Segurança',
    'Buzina inoperante',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- SISTEMA ELETRICO
-- ------------------------------------------------------------

(
    'Sistema elétrico',
    'Falha elétrica geral',
    NULL,
    FALSE
),

(
    'Sistema elétrico',
    'Bateria ou sistema de partida com falha',
    NULL,
    FALSE
),

(
    'Sistema elétrico',
    'Alternador ou sistema de carga com falha',
    NULL,
    FALSE
),

(
    'Sistema elétrico',
    'Painel ou instrumentação com falha',
    NULL,
    FALSE
),

(
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- MOTOR
-- ------------------------------------------------------------

(
    'Motor',
    'Nível de óleo baixo',
    NULL,
    FALSE
),

(
    'Motor',
    'Pressão de óleo irregular',
    NULL,
    FALSE
),

(
    'Motor',
    'Vazamento de óleo',
    NULL,
    FALSE
),

(
    'Motor',
    'Ruído ou funcionamento anormal do motor',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- ARREFECIMENTO
-- ------------------------------------------------------------

(
    'Arrefecimento',
    'Nível do líquido de arrefecimento baixo',
    NULL,
    FALSE
),

(
    'Arrefecimento',
    'Vazamento no sistema de arrefecimento',
    NULL,
    FALSE
),

(
    'Arrefecimento',
    'Temperatura elevada ou superaquecimento',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- PNEUS
-- ------------------------------------------------------------

(
    'Pneus',
    'Desgaste irregular',
    NULL,
    FALSE
),

(
    'Pneus',
    'Sulco abaixo do limite',
    NULL,
    FALSE
),

(
    'Pneus',
    'Corte, bolha ou avaria',
    NULL,
    FALSE
),

(
    'Pneus',
    'Baixa pressão',
    NULL,
    FALSE
),

(
    'Pneus',
    'Pneu furado ou murcho',
    NULL,
    FALSE
),

(
    'Pneus',
    'Estepe ausente ou inadequado',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- COMBUSTIVEL / ARLA
-- ------------------------------------------------------------

(
    'Combustível / ARLA',
    'Vazamento de combustível',
    NULL,
    FALSE
),

(
    'Combustível / ARLA',
    'Tanque danificado',
    NULL,
    FALSE
),

(
    'Combustível / ARLA',
    'Tampa ou vedação do tanque danificada',
    NULL,
    FALSE
),

(
    'Combustível / ARLA',
    'Vazamento ou falha no sistema ARLA',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- VISIBILIDADE
-- ------------------------------------------------------------

(
    'Visibilidade',
    'Para-brisa trincado ou danificado',
    NULL,
    FALSE
),

(
    'Visibilidade',
    'Limpador inoperante',
    NULL,
    FALSE
),

(
    'Visibilidade',
    'Palheta do limpador desgastada',
    NULL,
    FALSE
),

(
    'Visibilidade',
    'Lavador do para-brisa inoperante',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- ACOPLAMENTO
-- ------------------------------------------------------------

(
    'Acoplamento',
    'Folga ou dano na quinta roda',
    NULL,
    FALSE
),

(
    'Acoplamento',
    'Falha de travamento ou acoplamento',
    NULL,
    FALSE
),

(
    'Acoplamento',
    'Trava lock danificada ou inoperante',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- SINALIZACAO
-- ------------------------------------------------------------

(
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    NULL,
    FALSE
),

(
    'Sinalização / Iluminação',
    'Sinalização danificada',
    NULL,
    FALSE
),

(
    'Sinalização / Iluminação',
    'Iluminação interna inoperante',
    NULL,
    FALSE
),

(
    'Sinalização / Iluminação',
    'Lente, chicote ou fixação de lanterna danificada',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- FREIOS
-- ------------------------------------------------------------

(
    'Freios',
    'Baixa eficiência de frenagem',
    NULL,
    FALSE
),

(
    'Freios',
    'Vazamento de ar no sistema de freio',
    NULL,
    FALSE
),

(
    'Freios',
    'Lona, pastilha ou componente de desgaste abaixo do limite',
    NULL,
    FALSE
),

(
    'Freios',
    'Falha ABS ou EBS',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- SUSPENSAO
-- ------------------------------------------------------------

(
    'Suspensão',
    'Folga ou avaria na suspensão',
    NULL,
    FALSE
),

(
    'Suspensão',
    'Vazamento em bolsa, amortecedor ou componente',
    NULL,
    FALSE
),

(
    'Suspensão',
    'Altura ou alinhamento irregular',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- ESTRUTURA
-- ------------------------------------------------------------

(
    'Estrutura / Implemento',
    'Assoalho danificado',
    NULL,
    FALSE
),

(
    'Estrutura / Implemento',
    'Tampa ou lateral danificada',
    NULL,
    FALSE
),

(
    'Estrutura / Implemento',
    'Estrutura com trinca, deformação ou avaria',
    NULL,
    FALSE
),

(
    'Estrutura / Implemento',
    'Vedação ou borracha danificada',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- PORTAS
-- ------------------------------------------------------------

(
    'Portas / Fechamentos',
    'Porta não fecha ou trava corretamente',
    NULL,
    FALSE
),

(
    'Portas / Fechamentos',
    'Trava ou fechadura danificada',
    NULL,
    FALSE
),


-- ------------------------------------------------------------
-- PNEUMATICO
-- ------------------------------------------------------------

(
    'Pneumático',
    'Vazamento de ar no sistema pneumático',
    NULL,
    FALSE
);



INSERT INTO manutencao_defeitos (
    grupo_id,
    nome,
    descricao,
    impeditivo,
    ativo
)

SELECT
    grupo.id,
    seed.defeito_nome,
    seed.descricao,
    seed.impeditivo,
    TRUE

FROM tmp_defeitos_seed seed

JOIN manutencao_grupos grupo
  ON LOWER(
        grupo.nome
     ) =
     LOWER(
        seed.grupo_nome
     )

WHERE NOT EXISTS (
    SELECT 1

    FROM manutencao_defeitos existente

    WHERE existente.grupo_id =
        grupo.id

      AND LOWER(
            existente.nome
          ) =
          LOWER(
            seed.defeito_nome
          )
);



-- ============================================================
-- 3. MATRIZ CHECKLIST -> DEFEITOS
-- ============================================================

CREATE TABLE IF NOT EXISTS checklist_item_defeitos (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    item_id UUID NOT NULL
        REFERENCES checklist_items(id)
        ON DELETE CASCADE,

    defeito_id UUID NOT NULL
        REFERENCES manutencao_defeitos(id)
        ON DELETE CASCADE,

    padrao BOOLEAN NOT NULL
        DEFAULT FALSE,

    ordem INTEGER NOT NULL
        DEFAULT 0,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        item_id,
        defeito_id
    )
);



CREATE INDEX IF NOT EXISTS
    checklist_item_defeitos_item_idx
ON checklist_item_defeitos (
    item_id,
    ativo,
    ordem
);



CREATE INDEX IF NOT EXISTS
    checklist_item_defeitos_defeito_idx
ON checklist_item_defeitos (
    defeito_id
);



DROP TRIGGER IF EXISTS
    set_updated_at_checklist_item_defeitos
ON checklist_item_defeitos;


CREATE TRIGGER
    set_updated_at_checklist_item_defeitos

BEFORE UPDATE
ON checklist_item_defeitos

FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();



-- ============================================================
-- 4. RLS
--
-- Os dados ativos precisam ser lidos por quem executa
-- checklist, mesmo que o usuario nao trabalhe no modulo
-- Manutencao.
-- ============================================================

ALTER TABLE checklist_item_defeitos
    ENABLE ROW LEVEL SECURITY;



DROP POLICY IF EXISTS
    "checklist_item_defeitos_select"
ON checklist_item_defeitos;


CREATE POLICY
    "checklist_item_defeitos_select"

ON checklist_item_defeitos

FOR SELECT
TO authenticated

USING (
    ativo = TRUE

    OR get_user_perfil() =
        'admin'
);



DROP POLICY IF EXISTS
    "checklist_item_defeitos_insert"
ON checklist_item_defeitos;


CREATE POLICY
    "checklist_item_defeitos_insert"

ON checklist_item_defeitos

FOR INSERT
TO authenticated

WITH CHECK (
    get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'criar'
    )
);



DROP POLICY IF EXISTS
    "checklist_item_defeitos_update"
ON checklist_item_defeitos;


CREATE POLICY
    "checklist_item_defeitos_update"

ON checklist_item_defeitos

FOR UPDATE
TO authenticated

USING (
    get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'editar'
    )
)

WITH CHECK (
    get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'editar'
    )
);



DROP POLICY IF EXISTS
    "checklist_item_defeitos_delete"
ON checklist_item_defeitos;


CREATE POLICY
    "checklist_item_defeitos_delete"

ON checklist_item_defeitos

FOR DELETE
TO authenticated

USING (
    get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'excluir'
    )
);



-- ============================================================
-- 5. PERMITIR LEITURA DOS GRUPOS/DEFEITOS ATIVOS PELO CHECKLIST
--
-- Edicao continua protegida pelas policies do Catalogo.
-- ============================================================

DROP POLICY IF EXISTS
    "catalogo_select"
ON manutencao_grupos;


CREATE POLICY
    "catalogo_select"

ON manutencao_grupos

FOR SELECT
TO authenticated

USING (
    ativo = TRUE

    OR get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'editar'
    )
);



DROP POLICY IF EXISTS
    "catalogo_select"
ON manutencao_defeitos;


CREATE POLICY
    "catalogo_select"

ON manutencao_defeitos

FOR SELECT
TO authenticated

USING (
    ativo = TRUE

    OR get_user_perfil() =
        'admin'

    OR usuario_pode_catalogo_manutencao(
        'editar'
    )
);



-- ============================================================
-- 6. SEED DA MATRIZ
--
-- Cada linha significa:
--
-- ITEM DO CHECKLIST
--      pode representar
-- DEFEITO DO CATALOGO
--
-- Se houver apenas um defeito possivel, o aplicativo podera
-- preencher automaticamente.
--
-- Se houver varios, o checklist devera perguntar:
-- "Qual problema foi identificado?"
-- ============================================================

CREATE TEMP TABLE tmp_checklist_mapa (

    item_id UUID NOT NULL,

    grupo_nome TEXT NOT NULL,

    defeito_nome TEXT NOT NULL,

    padrao BOOLEAN NOT NULL DEFAULT FALSE,

    ordem INTEGER NOT NULL DEFAULT 0

)
ON COMMIT DROP;



INSERT INTO tmp_checklist_mapa (
    item_id,
    grupo_nome,
    defeito_nome,
    padrao,
    ordem
)
VALUES


-- ============================================================
-- INTERNO
-- ============================================================

(
    '20000000-0002-0000-0000-000000000002',
    'Cabine',
    'Alto-falante inoperante ou danificado',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000009',
    'Cabine',
    'Armário danificado',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000010',
    'Cabine',
    'Banco danificado ou ajuste inoperante',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000011',
    'Cabine',
    'Cama danificada',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000012',
    'Cabine',
    'Forração danificada',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000014',
    'Cabine',
    'Cortina danificada',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000016',
    'Ar-condicionado',
    'Climatizador ou ar-condicionado inoperante',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000016',
    'Ar-condicionado',
    'Baixa eficiência de climatização',
    FALSE,
    20
),

(
    '20000000-0002-0000-0000-000000000017',
    'Cabine',
    'Pistola de ar danificada ou inoperante',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000018',
    'Segurança',
    'Cinto de segurança danificado ou inoperante',
    TRUE,
    10
),

(
    '20000000-0002-0000-0000-000000000019',
    'Segurança',
    'Buzina inoperante',
    TRUE,
    10
),



-- ============================================================
-- CAVALO MECANICO
-- SISTEMA ELETRICO
-- ============================================================

(
    '20000000-0005-0000-0000-000000000004',
    'Sistema elétrico',
    'Falha elétrica geral',
    TRUE,
    10
),

(
    '20000000-0005-0000-0000-000000000004',
    'Sistema elétrico',
    'Bateria ou sistema de partida com falha',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000004',
    'Sistema elétrico',
    'Alternador ou sistema de carga com falha',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000004',
    'Sistema elétrico',
    'Painel ou instrumentação com falha',
    FALSE,
    40
),

(
    '20000000-0005-0000-0000-000000000004',
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    FALSE,
    50
),



-- ============================================================
-- CAVALO MECANICO
-- AGUA E OLEO
-- ============================================================

(
    '20000000-0005-0000-0000-000000000005',
    'Motor',
    'Nível de óleo baixo',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000005',
    'Motor',
    'Pressão de óleo irregular',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000005',
    'Motor',
    'Vazamento de óleo',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000005',
    'Arrefecimento',
    'Nível do líquido de arrefecimento baixo',
    FALSE,
    40
),

(
    '20000000-0005-0000-0000-000000000005',
    'Arrefecimento',
    'Vazamento no sistema de arrefecimento',
    FALSE,
    50
),

(
    '20000000-0005-0000-0000-000000000005',
    'Arrefecimento',
    'Temperatura elevada ou superaquecimento',
    FALSE,
    60
),



-- ============================================================
-- CAVALO MECANICO
-- PNEUS
-- ============================================================

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Desgaste irregular',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Sulco abaixo do limite',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Corte, bolha ou avaria',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Baixa pressão',
    FALSE,
    40
),

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Pneu furado ou murcho',
    FALSE,
    50
),

(
    '20000000-0005-0000-0000-000000000006',
    'Pneus',
    'Estepe ausente ou inadequado',
    FALSE,
    60
),



-- ============================================================
-- CAVALO MECANICO
-- TANQUES
-- ============================================================

(
    '20000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Vazamento de combustível',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Tanque danificado',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Tampa ou vedação do tanque danificada',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000007',
    'Combustível / ARLA',
    'Vazamento ou falha no sistema ARLA',
    FALSE,
    40
),



-- ============================================================
-- PARA-BRISA E LIMPADOR
-- ============================================================

(
    '20000000-0005-0000-0000-000000000008',
    'Visibilidade',
    'Para-brisa trincado ou danificado',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000008',
    'Visibilidade',
    'Limpador inoperante',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000008',
    'Visibilidade',
    'Palheta do limpador desgastada',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000008',
    'Visibilidade',
    'Lavador do para-brisa inoperante',
    FALSE,
    40
),



-- ============================================================
-- TRAVA LOCK
-- ============================================================

(
    '20000000-0005-0000-0000-000000000009',
    'Acoplamento',
    'Trava lock danificada ou inoperante',
    TRUE,
    10
),



-- ============================================================
-- SINALIZACAO
-- ============================================================

(
    '20000000-0005-0000-0000-000000000010',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000010',
    'Sinalização / Iluminação',
    'Sinalização danificada',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000010',
    'Sinalização / Iluminação',
    'Lente, chicote ou fixação de lanterna danificada',
    FALSE,
    30
),



-- ============================================================
-- QUINTA RODA
-- ============================================================

(
    '20000000-0005-0000-0000-000000000011',
    'Acoplamento',
    'Folga ou dano na quinta roda',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000011',
    'Acoplamento',
    'Falha de travamento ou acoplamento',
    FALSE,
    20
),



-- ============================================================
-- FREIOS CAVALO
-- ============================================================

(
    '20000000-0005-0000-0000-000000000012',
    'Freios',
    'Baixa eficiência de frenagem',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000012',
    'Freios',
    'Vazamento de ar no sistema de freio',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000012',
    'Freios',
    'Lona, pastilha ou componente de desgaste abaixo do limite',
    FALSE,
    30
),

(
    '20000000-0005-0000-0000-000000000012',
    'Freios',
    'Falha ABS ou EBS',
    FALSE,
    40
),



-- ============================================================
-- LANTERNAS
-- ============================================================

(
    '20000000-0005-0000-0000-000000000013',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000013',
    'Sinalização / Iluminação',
    'Lente, chicote ou fixação de lanterna danificada',
    FALSE,
    20
),



-- ============================================================
-- VAZAMENTOS OLEO / AGUA / AR
-- ============================================================

(
    '20000000-0005-0000-0000-000000000014',
    'Motor',
    'Vazamento de óleo',
    FALSE,
    10
),

(
    '20000000-0005-0000-0000-000000000014',
    'Arrefecimento',
    'Vazamento no sistema de arrefecimento',
    FALSE,
    20
),

(
    '20000000-0005-0000-0000-000000000014',
    'Pneumático',
    'Vazamento de ar no sistema pneumático',
    FALSE,
    30
),



-- ============================================================
-- CARRETA 20'
-- ============================================================

(
    '20000000-0007-0000-0000-000000000001',
    'Acoplamento',
    'Trava lock danificada ou inoperante',
    TRUE,
    10
),

(
    '20000000-0007-0000-0000-000000000002',
    'Estrutura / Implemento',
    'Assoalho danificado',
    TRUE,
    10
),

(
    '20000000-0007-0000-0000-000000000002',
    'Estrutura / Implemento',
    'Estrutura com trinca, deformação ou avaria',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000003',
    'Estrutura / Implemento',
    'Tampa ou lateral danificada',
    FALSE,
    10
),

(
    '20000000-0007-0000-0000-000000000003',
    'Portas / Fechamentos',
    'Porta não fecha ou trava corretamente',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000004',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    10
),

(
    '20000000-0007-0000-0000-000000000004',
    'Sinalização / Iluminação',
    'Sinalização danificada',
    FALSE,
    20
),



-- PNEUS CARRETA 20

(
    '20000000-0007-0000-0000-000000000005',
    'Pneus',
    'Desgaste irregular',
    FALSE,
    10
),

(
    '20000000-0007-0000-0000-000000000005',
    'Pneus',
    'Sulco abaixo do limite',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000005',
    'Pneus',
    'Corte, bolha ou avaria',
    FALSE,
    30
),

(
    '20000000-0007-0000-0000-000000000005',
    'Pneus',
    'Baixa pressão',
    FALSE,
    40
),

(
    '20000000-0007-0000-0000-000000000005',
    'Pneus',
    'Pneu furado ou murcho',
    FALSE,
    50
),



-- SUSPENSAO CARRETA 20

(
    '20000000-0007-0000-0000-000000000006',
    'Suspensão',
    'Folga ou avaria na suspensão',
    FALSE,
    10
),

(
    '20000000-0007-0000-0000-000000000006',
    'Suspensão',
    'Vazamento em bolsa, amortecedor ou componente',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000006',
    'Suspensão',
    'Altura ou alinhamento irregular',
    FALSE,
    30
),



-- FREIOS CARRETA 20

(
    '20000000-0007-0000-0000-000000000007',
    'Freios',
    'Baixa eficiência de frenagem',
    FALSE,
    10
),

(
    '20000000-0007-0000-0000-000000000007',
    'Freios',
    'Vazamento de ar no sistema de freio',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000007',
    'Freios',
    'Lona, pastilha ou componente de desgaste abaixo do limite',
    FALSE,
    30
),

(
    '20000000-0007-0000-0000-000000000007',
    'Freios',
    'Falha ABS ou EBS',
    FALSE,
    40
),



-- ELETRICO CARRETA 20

(
    '20000000-0007-0000-0000-000000000008',
    'Sistema elétrico',
    'Falha elétrica geral',
    TRUE,
    10
),

(
    '20000000-0007-0000-0000-000000000008',
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    FALSE,
    20
),

(
    '20000000-0007-0000-0000-000000000008',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    30
),



-- ============================================================
-- CARRETA 40'
-- ============================================================

(
    '20000000-0008-0000-0000-000000000001',
    'Acoplamento',
    'Trava lock danificada ou inoperante',
    TRUE,
    10
),

(
    '20000000-0008-0000-0000-000000000002',
    'Estrutura / Implemento',
    'Assoalho danificado',
    TRUE,
    10
),

(
    '20000000-0008-0000-0000-000000000002',
    'Estrutura / Implemento',
    'Estrutura com trinca, deformação ou avaria',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000003',
    'Estrutura / Implemento',
    'Tampa ou lateral danificada',
    FALSE,
    10
),

(
    '20000000-0008-0000-0000-000000000003',
    'Portas / Fechamentos',
    'Porta não fecha ou trava corretamente',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000004',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    10
),

(
    '20000000-0008-0000-0000-000000000004',
    'Sinalização / Iluminação',
    'Sinalização danificada',
    FALSE,
    20
),



-- PNEUS CARRETA 40

(
    '20000000-0008-0000-0000-000000000005',
    'Pneus',
    'Desgaste irregular',
    FALSE,
    10
),

(
    '20000000-0008-0000-0000-000000000005',
    'Pneus',
    'Sulco abaixo do limite',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000005',
    'Pneus',
    'Corte, bolha ou avaria',
    FALSE,
    30
),

(
    '20000000-0008-0000-0000-000000000005',
    'Pneus',
    'Baixa pressão',
    FALSE,
    40
),

(
    '20000000-0008-0000-0000-000000000005',
    'Pneus',
    'Pneu furado ou murcho',
    FALSE,
    50
),



-- SUSPENSAO CARRETA 40

(
    '20000000-0008-0000-0000-000000000006',
    'Suspensão',
    'Folga ou avaria na suspensão',
    FALSE,
    10
),

(
    '20000000-0008-0000-0000-000000000006',
    'Suspensão',
    'Vazamento em bolsa, amortecedor ou componente',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000006',
    'Suspensão',
    'Altura ou alinhamento irregular',
    FALSE,
    30
),



-- FREIOS CARRETA 40

(
    '20000000-0008-0000-0000-000000000007',
    'Freios',
    'Baixa eficiência de frenagem',
    FALSE,
    10
),

(
    '20000000-0008-0000-0000-000000000007',
    'Freios',
    'Vazamento de ar no sistema de freio',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000007',
    'Freios',
    'Lona, pastilha ou componente de desgaste abaixo do limite',
    FALSE,
    30
),

(
    '20000000-0008-0000-0000-000000000007',
    'Freios',
    'Falha ABS ou EBS',
    FALSE,
    40
),



-- ELETRICO CARRETA 40

(
    '20000000-0008-0000-0000-000000000008',
    'Sistema elétrico',
    'Falha elétrica geral',
    TRUE,
    10
),

(
    '20000000-0008-0000-0000-000000000008',
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    FALSE,
    20
),

(
    '20000000-0008-0000-0000-000000000008',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    30
),



-- ============================================================
-- BAU
-- ============================================================

(
    '20000000-0009-0000-0000-000000000001',
    'Estrutura / Implemento',
    'Assoalho danificado',
    TRUE,
    10
),

(
    '20000000-0009-0000-0000-000000000001',
    'Estrutura / Implemento',
    'Estrutura com trinca, deformação ou avaria',
    FALSE,
    20
),

(
    '20000000-0009-0000-0000-000000000002',
    'Portas / Fechamentos',
    'Porta não fecha ou trava corretamente',
    TRUE,
    10
),

(
    '20000000-0009-0000-0000-000000000003',
    'Portas / Fechamentos',
    'Trava ou fechadura danificada',
    TRUE,
    10
),

(
    '20000000-0009-0000-0000-000000000004',
    'Estrutura / Implemento',
    'Vedação ou borracha danificada',
    TRUE,
    10
),

(
    '20000000-0009-0000-0000-000000000005',
    'Sinalização / Iluminação',
    'Lanterna ou luz externa inoperante',
    FALSE,
    10
),

(
    '20000000-0009-0000-0000-000000000005',
    'Sinalização / Iluminação',
    'Sinalização danificada',
    FALSE,
    20
),



-- PNEUS BAU

(
    '20000000-0009-0000-0000-000000000006',
    'Pneus',
    'Desgaste irregular',
    FALSE,
    10
),

(
    '20000000-0009-0000-0000-000000000006',
    'Pneus',
    'Sulco abaixo do limite',
    FALSE,
    20
),

(
    '20000000-0009-0000-0000-000000000006',
    'Pneus',
    'Corte, bolha ou avaria',
    FALSE,
    30
),

(
    '20000000-0009-0000-0000-000000000006',
    'Pneus',
    'Baixa pressão',
    FALSE,
    40
),

(
    '20000000-0009-0000-0000-000000000006',
    'Pneus',
    'Pneu furado ou murcho',
    FALSE,
    50
),



-- ESTRUTURA BAU

(
    '20000000-0009-0000-0000-000000000007',
    'Estrutura / Implemento',
    'Tampa ou lateral danificada',
    FALSE,
    10
),

(
    '20000000-0009-0000-0000-000000000007',
    'Estrutura / Implemento',
    'Estrutura com trinca, deformação ou avaria',
    FALSE,
    20
),



-- ILUMINACAO INTERNA BAU

(
    '20000000-0009-0000-0000-000000000008',
    'Sinalização / Iluminação',
    'Iluminação interna inoperante',
    TRUE,
    10
),

(
    '20000000-0009-0000-0000-000000000008',
    'Sistema elétrico',
    'Curto, mau contato ou falha elétrica intermitente',
    FALSE,
    20
);



-- ============================================================
-- 7. VALIDAR IDS DO CHECKLIST
-- ============================================================

DO $$
DECLARE
    v_invalidos INTEGER;
BEGIN

    SELECT COUNT(*)
    INTO v_invalidos

    FROM tmp_checklist_mapa mapa

    LEFT JOIN checklist_items item
      ON item.id =
         mapa.item_id

    WHERE item.id IS NULL;


    IF v_invalidos > 0 THEN

        RAISE EXCEPTION
            'A matriz possui % item(ns) que nao existem no checklist atual.',
            v_invalidos;

    END IF;

END
$$;



-- ============================================================
-- 8. INSERIR MATRIZ
-- ============================================================

INSERT INTO checklist_item_defeitos (
    item_id,
    defeito_id,
    padrao,
    ordem,
    ativo
)

SELECT
    mapa.item_id,
    defeito.id,
    mapa.padrao,
    mapa.ordem,
    TRUE

FROM tmp_checklist_mapa mapa

JOIN manutencao_grupos grupo
  ON LOWER(
        grupo.nome
     ) =
     LOWER(
        mapa.grupo_nome
     )

JOIN manutencao_defeitos defeito
  ON defeito.grupo_id =
     grupo.id

 AND LOWER(
        defeito.nome
     ) =
     LOWER(
        mapa.defeito_nome
     )

ON CONFLICT (
    item_id,
    defeito_id
)
DO UPDATE SET

    padrao =
        EXCLUDED.padrao,

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE;



-- ============================================================
-- 9. DESATIVAR MAPEAMENTOS OBSOLETOS DOS ITENS CONTROLADOS
--
-- Mantem a matriz exatamente conforme esta migration.
-- ============================================================

UPDATE checklist_item_defeitos relacionamento

SET ativo =
    FALSE

WHERE relacionamento.item_id IN (
    SELECT DISTINCT
        item_id

    FROM tmp_checklist_mapa
)

AND NOT EXISTS (
    SELECT 1

    FROM tmp_checklist_mapa mapa

    JOIN manutencao_grupos grupo
      ON LOWER(
            grupo.nome
         ) =
         LOWER(
            mapa.grupo_nome
         )

    JOIN manutencao_defeitos defeito
      ON defeito.grupo_id =
         grupo.id

     AND LOWER(
            defeito.nome
         ) =
         LOWER(
            mapa.defeito_nome
         )

    WHERE mapa.item_id =
        relacionamento.item_id

      AND defeito.id =
        relacionamento.defeito_id
);



-- ============================================================
-- 10. FUNCAO DE LEITURA PARA O CHECKLIST
--
-- A interface pode chamar:
--
-- buscar_defeitos_item_checklist(item_id)
--
-- Resultado:
--
-- defeito
-- grupo
-- impeditivo
-- padrao
-- ordem
-- ============================================================

CREATE OR REPLACE FUNCTION
buscar_defeitos_item_checklist(
    p_item_id UUID
)

RETURNS TABLE (
    defeito_id UUID,
    defeito_nome TEXT,
    grupo_id UUID,
    grupo_nome TEXT,
    impeditivo BOOLEAN,
    padrao BOOLEAN,
    ordem INTEGER
)

LANGUAGE sql
STABLE
SECURITY DEFINER

SET search_path =
    public

AS $$

    SELECT

        defeito.id,

        defeito.nome,

        grupo.id,

        grupo.nome,

        defeito.impeditivo,

        relacionamento.padrao,

        relacionamento.ordem

    FROM checklist_item_defeitos relacionamento

    JOIN manutencao_defeitos defeito
      ON defeito.id =
         relacionamento.defeito_id

    JOIN manutencao_grupos grupo
      ON grupo.id =
         defeito.grupo_id

    WHERE relacionamento.item_id =
        p_item_id

      AND relacionamento.ativo =
        TRUE

      AND defeito.ativo =
        TRUE

      AND grupo.ativo =
        TRUE

    ORDER BY

        relacionamento.ordem,

        grupo.nome,

        defeito.nome;

$$;



REVOKE ALL
ON FUNCTION buscar_defeitos_item_checklist(
    UUID
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION buscar_defeitos_item_checklist(
    UUID
)
TO authenticated;



COMMIT;