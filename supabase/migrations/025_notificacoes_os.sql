BEGIN;


-- ============================================================
-- M5.1 - CENTRAL DE NOTIFICACOES DA OS
--
-- Sistema = fonte oficial.
-- Email   = canal de comunicacao.
--
-- Falha de email nunca pode invalidar checklist ou OS.
-- ============================================================


-- ============================================================
-- 1. DESTINATARIOS
-- ============================================================

CREATE TABLE IF NOT EXISTS notificacao_destinatarios (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    modulo_id UUID NOT NULL
        REFERENCES modulos(id)
        ON DELETE CASCADE,

    empresa_id UUID
        REFERENCES empresas(id)
        ON DELETE CASCADE,

    unidade_id UUID
        REFERENCES unidades(id)
        ON DELETE CASCADE,

    evento TEXT NOT NULL
        CHECK (
            evento IN (
                'os_criada',
                'os_critica',
                'os_atribuida',
                'os_aguardando_peca',
                'os_enviada_terceiro',
                'devolutiva_recebida',
                'os_aguardando_validacao',
                'os_concluida'
            )
        ),

    nome TEXT,

    email TEXT NOT NULL,

    tipo TEXT NOT NULL
        DEFAULT 'to'
        CHECK (
            tipo IN (
                'to',
                'cc'
            )
        ),

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    CHECK (
        LENGTH(TRIM(email)) >= 5
    )
);


CREATE UNIQUE INDEX IF NOT EXISTS
    notificacao_destinatarios_escopo_unico_idx

ON notificacao_destinatarios (

    modulo_id,

    evento,

    COALESCE(
        empresa_id,
        '00000000-0000-0000-0000-000000000000'::UUID
    ),

    COALESCE(
        unidade_id,
        '00000000-0000-0000-0000-000000000000'::UUID
    ),

    LOWER(email),

    tipo
);


CREATE INDEX IF NOT EXISTS
    notificacao_destinatarios_modulo_evento_idx

ON notificacao_destinatarios (
    modulo_id,
    evento,
    ativo
);



-- ============================================================
-- 2. HISTORICO DE ENVIOS
-- ============================================================

CREATE TABLE IF NOT EXISTS notificacao_envios (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    ordem_id UUID NOT NULL
        REFERENCES ordens_trabalho(id)
        ON DELETE CASCADE,

    checklist_id UUID
        REFERENCES checklists(id)
        ON DELETE SET NULL,

    modulo_id UUID NOT NULL
        REFERENCES modulos(id)
        ON DELETE RESTRICT,

    evento TEXT NOT NULL,

    assunto TEXT,

    destinatarios TEXT[] NOT NULL
        DEFAULT ARRAY[]::TEXT[],

    cc TEXT[] NOT NULL
        DEFAULT ARRAY[]::TEXT[],

    status TEXT NOT NULL
        DEFAULT 'pendente'
        CHECK (
            status IN (
                'pendente',
                'enviado',
                'erro',
                'sem_destinatario',
                'ignorado_regra'
            )
        ),

    tentativas INTEGER NOT NULL
        DEFAULT 0,

    message_id TEXT,

    erro TEXT,

    enviado_em TIMESTAMPTZ,

    metadata JSONB NOT NULL
        DEFAULT '{}'::JSONB,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        ordem_id,
        evento
    )
);


CREATE INDEX IF NOT EXISTS
    notificacao_envios_ordem_idx

ON notificacao_envios (
    ordem_id,
    criado_em DESC
);


CREATE INDEX IF NOT EXISTS
    notificacao_envios_status_idx

ON notificacao_envios (
    status,
    criado_em DESC
);


CREATE INDEX IF NOT EXISTS
    notificacao_envios_modulo_idx

ON notificacao_envios (
    modulo_id,
    criado_em DESC
);



-- ============================================================
-- 3. UPDATED_AT
-- ============================================================

DROP TRIGGER IF EXISTS
    set_updated_at_notificacao_destinatarios
ON notificacao_destinatarios;


CREATE TRIGGER
    set_updated_at_notificacao_destinatarios

BEFORE UPDATE
ON notificacao_destinatarios

FOR EACH ROW

EXECUTE FUNCTION trigger_set_updated_at();



DROP TRIGGER IF EXISTS
    set_updated_at_notificacao_envios
ON notificacao_envios;


CREATE TRIGGER
    set_updated_at_notificacao_envios

BEFORE UPDATE
ON notificacao_envios

FOR EACH ROW

EXECUTE FUNCTION trigger_set_updated_at();



-- ============================================================
-- 4. RLS
-- ============================================================

ALTER TABLE notificacao_destinatarios
    ENABLE ROW LEVEL SECURITY;


ALTER TABLE notificacao_envios
    ENABLE ROW LEVEL SECURITY;



DROP POLICY IF EXISTS
    notificacao_destinatarios_admin
ON notificacao_destinatarios;


CREATE POLICY
    notificacao_destinatarios_admin

ON notificacao_destinatarios

FOR ALL

TO authenticated

USING (
    get_user_perfil() = 'admin'
)

WITH CHECK (
    get_user_perfil() = 'admin'
);



DROP POLICY IF EXISTS
    notificacao_envios_select
ON notificacao_envios;


CREATE POLICY
    notificacao_envios_select

ON notificacao_envios

FOR SELECT

TO authenticated

USING (

    get_user_perfil() = 'admin'

    OR usuario_pode_modulo_id(
        notificacao_envios.modulo_id,
        'visualizar'
    )
);



-- ============================================================
-- 5. ATIVAR EMAIL NAS REGRAS DO CHECKLIST V2
--
-- No M4 deixamos enviar_email desligado de proposito.
-- Agora a central de notificacoes passa a assumir o envio.
-- ============================================================

UPDATE regras_roteamento regra

SET
    enviar_email = TRUE,
    atualizado_em = NOW()

WHERE regra.ativo = TRUE

  AND regra.resposta_gatilho = 'nao_ok'

  AND regra.item_id IN (

      SELECT
          item.id

      FROM checklist_items item

      JOIN checklist_categorias categoria
        ON categoria.id = item.categoria_id

      WHERE categoria.template_version_id =
          '00000000-0000-0000-0002-000000000002'

        AND item.ativo = TRUE

        AND COALESCE(
            item.tipo_detalhamento,
            'padrao'
        ) <> 'foto_evidencia'
  );


COMMIT;