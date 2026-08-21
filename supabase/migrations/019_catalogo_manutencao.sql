BEGIN;

-- ============================================================
-- TRZ FROTA V2
-- M2 - CATALOGO DE MANUTENCAO
--
-- Conceitos absorvidos da experiencia operacional:
--
-- Sistema / Grupo
-- Defeito
-- Causa
-- Servico
-- Area da manutencao
-- Origem de OS
--
-- E tambem:
-- OS 1:N itens estruturados.
-- ============================================================


-- ============================================================
-- 1. SISTEMAS / GRUPOS
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_grupos (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nome TEXT NOT NULL,

    descricao TEXT,

    ordem INTEGER NOT NULL
        DEFAULT 0,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE UNIQUE INDEX IF NOT EXISTS
    manutencao_grupos_nome_unique_idx
ON manutencao_grupos (
    LOWER(nome)
);


CREATE INDEX IF NOT EXISTS
    manutencao_grupos_ordem_idx
ON manutencao_grupos (
    ativo,
    ordem,
    nome
);


-- ============================================================
-- 2. DEFEITOS
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_defeitos (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    grupo_id UUID NOT NULL
        REFERENCES manutencao_grupos(id)
        ON DELETE RESTRICT,

    nome TEXT NOT NULL,

    descricao TEXT,

    impeditivo BOOLEAN NOT NULL
        DEFAULT FALSE,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE UNIQUE INDEX IF NOT EXISTS
    manutencao_defeitos_grupo_nome_unique_idx
ON manutencao_defeitos (
    grupo_id,
    LOWER(nome)
);


CREATE INDEX IF NOT EXISTS
    manutencao_defeitos_grupo_idx
ON manutencao_defeitos (
    grupo_id,
    ativo,
    nome
);


-- ============================================================
-- 3. SERVICOS
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_servicos (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    grupo_id UUID NOT NULL
        REFERENCES manutencao_grupos(id)
        ON DELETE RESTRICT,

    nome TEXT NOT NULL,

    descricao TEXT,

    tempo_padrao_minutos INTEGER
        CHECK (
            tempo_padrao_minutos IS NULL
            OR tempo_padrao_minutos >= 0
        ),

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE UNIQUE INDEX IF NOT EXISTS
    manutencao_servicos_grupo_nome_unique_idx
ON manutencao_servicos (
    grupo_id,
    LOWER(nome)
);


CREATE INDEX IF NOT EXISTS
    manutencao_servicos_grupo_idx
ON manutencao_servicos (
    grupo_id,
    ativo,
    nome
);


-- ============================================================
-- 4. CAUSAS
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_causas (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    grupo_id UUID
        REFERENCES manutencao_grupos(id)
        ON DELETE RESTRICT,

    nome TEXT NOT NULL,

    descricao TEXT,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS
    manutencao_causas_grupo_idx
ON manutencao_causas (
    grupo_id,
    ativo,
    nome
);


-- ============================================================
-- 5. AREAS DA MANUTENCAO
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_areas (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nome TEXT NOT NULL,

    descricao TEXT,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE UNIQUE INDEX IF NOT EXISTS
    manutencao_areas_nome_unique_idx
ON manutencao_areas (
    LOWER(nome)
);


-- ============================================================
-- 6. ORIGENS DE OS
-- ============================================================

CREATE TABLE IF NOT EXISTS manutencao_origens_os (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo TEXT NOT NULL UNIQUE,

    nome TEXT NOT NULL,

    descricao TEXT,

    automatico BOOLEAN NOT NULL
        DEFAULT FALSE,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


-- ============================================================
-- 7. ITENS DA ORDEM DE SERVICO
--
-- Uma OS pode possuir varios problemas.
--
-- OS 000150
--   item 1: Freios / baixa eficiencia
--   item 2: Eletrica / farol
--   item 3: Cabine / trava
-- ============================================================

CREATE TABLE IF NOT EXISTS ordem_servico_itens (
    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    ordem_id UUID NOT NULL
        REFERENCES ordens_trabalho(id)
        ON DELETE CASCADE,

    grupo_id UUID NOT NULL
        REFERENCES manutencao_grupos(id)
        ON DELETE RESTRICT,

    defeito_id UUID
        REFERENCES manutencao_defeitos(id)
        ON DELETE RESTRICT,

    causa_id UUID
        REFERENCES manutencao_causas(id)
        ON DELETE RESTRICT,

    servico_id UUID
        REFERENCES manutencao_servicos(id)
        ON DELETE RESTRICT,

    observacao_abertura TEXT,

    diagnostico TEXT,

    solucao TEXT,

    ordem INTEGER NOT NULL
        DEFAULT 0,

    criado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS
    ordem_servico_itens_ordem_idx
ON ordem_servico_itens (
    ordem_id,
    ordem
);


CREATE INDEX IF NOT EXISTS
    ordem_servico_itens_grupo_idx
ON ordem_servico_itens (
    grupo_id
);


CREATE INDEX IF NOT EXISTS
    ordem_servico_itens_defeito_idx
ON ordem_servico_itens (
    defeito_id
);


-- ============================================================
-- 8. UPDATED_AT
-- ============================================================

DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_grupos
ON manutencao_grupos;

CREATE TRIGGER
    set_updated_at_manutencao_grupos
BEFORE UPDATE
ON manutencao_grupos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_defeitos
ON manutencao_defeitos;

CREATE TRIGGER
    set_updated_at_manutencao_defeitos
BEFORE UPDATE
ON manutencao_defeitos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_servicos
ON manutencao_servicos;

CREATE TRIGGER
    set_updated_at_manutencao_servicos
BEFORE UPDATE
ON manutencao_servicos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_causas
ON manutencao_causas;

CREATE TRIGGER
    set_updated_at_manutencao_causas
BEFORE UPDATE
ON manutencao_causas
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_areas
ON manutencao_areas;

CREATE TRIGGER
    set_updated_at_manutencao_areas
BEFORE UPDATE
ON manutencao_areas
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_manutencao_origens_os
ON manutencao_origens_os;

CREATE TRIGGER
    set_updated_at_manutencao_origens_os
BEFORE UPDATE
ON manutencao_origens_os
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS
    set_updated_at_ordem_servico_itens
ON ordem_servico_itens;

CREATE TRIGGER
    set_updated_at_ordem_servico_itens
BEFORE UPDATE
ON ordem_servico_itens
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


-- ============================================================
-- 9. PERMISSAO DO CATALOGO
-- ============================================================

CREATE OR REPLACE FUNCTION
usuario_pode_catalogo_manutencao(
    p_acao TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        get_user_perfil() = 'admin'

        OR EXISTS (
            SELECT 1

            FROM modulos m

            WHERE m.codigo =
                'manutencao_cavalos'

              AND m.ativo = TRUE

              AND usuario_pode_modulo_id(
                    m.id,
                    p_acao
              )
        );
$$;


-- ============================================================
-- 10. RLS DO CATALOGO
-- ============================================================

ALTER TABLE manutencao_grupos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE manutencao_defeitos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE manutencao_servicos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE manutencao_causas
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE manutencao_areas
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE manutencao_origens_os
    ENABLE ROW LEVEL SECURITY;


DO $$
DECLARE
    tabela TEXT;
BEGIN

    FOREACH tabela IN ARRAY ARRAY[
        'manutencao_grupos',
        'manutencao_defeitos',
        'manutencao_servicos',
        'manutencao_causas',
        'manutencao_areas',
        'manutencao_origens_os'
    ]
    LOOP

        EXECUTE FORMAT(
            'DROP POLICY IF EXISTS "catalogo_select" ON %I',
            tabela
        );

        EXECUTE FORMAT(
            'CREATE POLICY "catalogo_select"
             ON %I
             FOR SELECT
             TO authenticated
             USING (
                 usuario_pode_catalogo_manutencao(
                     ''visualizar''
                 )
             )',
            tabela
        );


        EXECUTE FORMAT(
            'DROP POLICY IF EXISTS "catalogo_insert" ON %I',
            tabela
        );

        EXECUTE FORMAT(
            'CREATE POLICY "catalogo_insert"
             ON %I
             FOR INSERT
             TO authenticated
             WITH CHECK (
                 usuario_pode_catalogo_manutencao(
                     ''criar''
                 )
             )',
            tabela
        );


        EXECUTE FORMAT(
            'DROP POLICY IF EXISTS "catalogo_update" ON %I',
            tabela
        );

        EXECUTE FORMAT(
            'CREATE POLICY "catalogo_update"
             ON %I
             FOR UPDATE
             TO authenticated
             USING (
                 usuario_pode_catalogo_manutencao(
                     ''editar''
                 )
             )
             WITH CHECK (
                 usuario_pode_catalogo_manutencao(
                     ''editar''
                 )
             )',
            tabela
        );


        EXECUTE FORMAT(
            'DROP POLICY IF EXISTS "catalogo_delete" ON %I',
            tabela
        );

        EXECUTE FORMAT(
            'CREATE POLICY "catalogo_delete"
             ON %I
             FOR DELETE
             TO authenticated
             USING (
                 usuario_pode_catalogo_manutencao(
                     ''excluir''
                 )
             )',
            tabela
        );

    END LOOP;
END
$$;


-- ============================================================
-- 11. RLS DOS ITENS DA OS
-- ============================================================

ALTER TABLE ordem_servico_itens
    ENABLE ROW LEVEL SECURITY;


DROP POLICY IF EXISTS
    "ordem_servico_itens_select"
ON ordem_servico_itens;

CREATE POLICY
    "ordem_servico_itens_select"
ON ordem_servico_itens
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1

        FROM ordens_trabalho os

        WHERE os.id =
            ordem_id

          AND (
              get_user_perfil() =
                'admin'

              OR usuario_pode_modulo_id(
                    os.modulo_id,
                    'visualizar'
              )
          )
    )
);


DROP POLICY IF EXISTS
    "ordem_servico_itens_insert"
ON ordem_servico_itens;

CREATE POLICY
    "ordem_servico_itens_insert"
ON ordem_servico_itens
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1

        FROM ordens_trabalho os

        WHERE os.id =
            ordem_id

          AND (
              get_user_perfil() =
                'admin'

              OR usuario_pode_modulo_id(
                    os.modulo_id,
                    'criar'
              )

              OR usuario_pode_modulo_id(
                    os.modulo_id,
                    'editar'
              )
          )
    )
);


DROP POLICY IF EXISTS
    "ordem_servico_itens_update"
ON ordem_servico_itens;

CREATE POLICY
    "ordem_servico_itens_update"
ON ordem_servico_itens
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1

        FROM ordens_trabalho os

        WHERE os.id =
            ordem_id

          AND (
              get_user_perfil() =
                'admin'

              OR usuario_pode_modulo_id(
                    os.modulo_id,
                    'editar'
              )
          )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1

        FROM ordens_trabalho os

        WHERE os.id =
            ordem_id

          AND (
              get_user_perfil() =
                'admin'

              OR usuario_pode_modulo_id(
                    os.modulo_id,
                    'editar'
              )
          )
    )
);


-- ============================================================
-- 12. SEEDS - SISTEMAS / GRUPOS
--
-- Sao apenas uma base inicial.
-- Podem ser editados/desativados pelo sistema.
-- ============================================================

INSERT INTO manutencao_grupos (
    nome,
    ordem
)
VALUES
    ('Motor', 10),
    ('Transmissão', 20),
    ('Freios', 30),
    ('Suspensão', 40),
    ('Direção', 50),
    ('Sistema elétrico', 60),
    ('Arrefecimento', 70),
    ('Cabine', 80),
    ('Chassi', 90),
    ('Emissões', 100),
    ('Ar-condicionado', 110),
    ('Outros', 999)
ON CONFLICT DO NOTHING;


-- ============================================================
-- 13. SEEDS - AREAS
-- ============================================================

INSERT INTO manutencao_areas (
    nome,
    descricao
)
VALUES
    (
        'Mecânica',
        'Serviços mecânicos gerais.'
    ),
    (
        'Elétrica',
        'Serviços elétricos e eletrônicos.'
    ),
    (
        'Diagnóstico',
        'Inspeção e diagnóstico técnico.'
    ),
    (
        'Serviço externo',
        'Tratativas realizadas por fornecedor externo.'
    )
ON CONFLICT DO NOTHING;


-- ============================================================
-- 14. SEEDS - ORIGENS DA OS
-- ============================================================

INSERT INTO manutencao_origens_os (
    codigo,
    nome,
    automatico
)
VALUES
    (
        'manual',
        'Abertura manual',
        FALSE
    ),
    (
        'checklist',
        'Checklist',
        TRUE
    ),
    (
        'auditoria',
        'Auditoria',
        TRUE
    ),
    (
        'preventiva',
        'Manutenção preventiva',
        TRUE
    ),
    (
        'motorista',
        'Motorista',
        FALSE
    ),
    (
        'ocorrencia',
        'Ocorrência',
        TRUE
    ),
    (
        'socorro',
        'Socorro',
        FALSE
    ),
    (
        'telemetria',
        'Telemetria',
        TRUE
    ),
    (
        'gestao',
        'Gestão / Diretoria',
        FALSE
    )
ON CONFLICT (codigo)
DO UPDATE SET
    nome =
        EXCLUDED.nome,

    automatico =
        EXCLUDED.automatico;


COMMIT;