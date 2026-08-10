-- ============================================================
-- TRZ FROTA 2.0
-- MIGRATION 015 - CORE DO REGISTRO DE VIDA
--
-- Fundação da nova plataforma:
-- 1. Setores
-- 2. Módulos
-- 3. Permissões por usuário
-- 4. Linha de vida
-- 5. Ordens de trabalho
-- 6. Motor de roteamento
-- 7. Histórico operacional
--
-- IMPORTANTE:
-- A Migration 013 já implementou status operacional diretamente
-- na tabela veiculos. Esta migration PRESERVA esse modelo.
-- ============================================================


-- ============================================================
-- 1. SETORES
-- ============================================================

CREATE TABLE IF NOT EXISTS setores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    codigo TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    descricao TEXT,

    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ordem SMALLINT NOT NULL DEFAULT 0,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================
-- 2. MODULOS
-- ============================================================

CREATE TABLE IF NOT EXISTS modulos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    setor_id UUID
        REFERENCES setores(id)
        ON DELETE SET NULL,

    codigo TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    descricao TEXT,

    rota_base TEXT,
    icone TEXT,

    possui_mobile BOOLEAN NOT NULL DEFAULT FALSE,
    rota_mobile TEXT,

    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    ordem SMALLINT NOT NULL DEFAULT 0,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS modulos_setor_idx
    ON modulos(setor_id);


-- ============================================================
-- 3. USUARIO x SETOR
-- ============================================================

CREATE TABLE IF NOT EXISTS usuario_setores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    setor_id UUID NOT NULL
        REFERENCES setores(id)
        ON DELETE CASCADE,

    principal BOOLEAN NOT NULL DEFAULT FALSE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(user_id, setor_id)
);


CREATE INDEX IF NOT EXISTS usuario_setores_user_idx
    ON usuario_setores(user_id);

CREATE INDEX IF NOT EXISTS usuario_setores_setor_idx
    ON usuario_setores(setor_id);


-- Garante no máximo um setor principal ativo por usuário.
CREATE UNIQUE INDEX IF NOT EXISTS usuario_setores_principal_unico_idx
    ON usuario_setores(user_id)
    WHERE principal = TRUE
      AND ativo = TRUE;


-- ============================================================
-- 4. USUARIO x MODULO
-- ============================================================

CREATE TABLE IF NOT EXISTS usuario_modulos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    modulo_id UUID NOT NULL
        REFERENCES modulos(id)
        ON DELETE CASCADE,

    pode_visualizar BOOLEAN NOT NULL DEFAULT TRUE,
    pode_criar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_editar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_aprovar BOOLEAN NOT NULL DEFAULT FALSE,
    pode_excluir BOOLEAN NOT NULL DEFAULT FALSE,

    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(user_id, modulo_id)
);


CREATE INDEX IF NOT EXISTS usuario_modulos_user_idx
    ON usuario_modulos(user_id);

CREATE INDEX IF NOT EXISTS usuario_modulos_modulo_idx
    ON usuario_modulos(modulo_id);


-- ============================================================
-- 5. LINHA DE VIDA
--
-- Esta tabela será o coração histórico do sistema.
-- Um registro aqui representa um fato ocorrido com o ativo.
--
-- Exemplos:
-- checklist
-- manutencao
-- lavagem
-- lubrificacao
-- calibragem
-- troca_pneu
-- documento
-- motorista
-- bloqueio
-- liberacao
-- ordem_trabalho
-- ============================================================

CREATE TABLE IF NOT EXISTS eventos_vida (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    veiculo_id UUID NOT NULL
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    setor_id UUID
        REFERENCES setores(id)
        ON DELETE SET NULL,

    modulo_id UUID
        REFERENCES modulos(id)
        ON DELETE SET NULL,

    tipo_evento TEXT NOT NULL,

    titulo TEXT NOT NULL,
    descricao TEXT,

    origem_tipo TEXT,
    origem_id UUID,

    km INTEGER,

    usuario_id UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    data_evento TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS eventos_vida_veiculo_data_idx
    ON eventos_vida(veiculo_id, data_evento DESC);

CREATE INDEX IF NOT EXISTS eventos_vida_tipo_idx
    ON eventos_vida(tipo_evento);

CREATE INDEX IF NOT EXISTS eventos_vida_setor_idx
    ON eventos_vida(setor_id);

CREATE INDEX IF NOT EXISTS eventos_vida_modulo_idx
    ON eventos_vida(modulo_id);

CREATE INDEX IF NOT EXISTS eventos_vida_origem_idx
    ON eventos_vida(origem_tipo, origem_id);


-- ============================================================
-- 6. ANEXOS DA LINHA DE VIDA
-- ============================================================

CREATE TABLE IF NOT EXISTS eventos_vida_anexos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    evento_id UUID NOT NULL
        REFERENCES eventos_vida(id)
        ON DELETE CASCADE,

    storage_path TEXT NOT NULL,

    nome_original TEXT,
    mime_type TEXT,
    tamanho_bytes BIGINT,

    descricao TEXT,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS eventos_vida_anexos_evento_idx
    ON eventos_vida_anexos(evento_id);


-- ============================================================
-- 7. ORDENS DE TRABALHO
--
-- OT é genérica.
--
-- Pode representar:
-- manutenção
-- borracharia
-- lavagem
-- carreta
-- documentação
-- frota
-- ou qualquer outro setor.
-- ============================================================

CREATE TABLE IF NOT EXISTS ordens_trabalho (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    numero BIGSERIAL UNIQUE,

    veiculo_id UUID NOT NULL
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    setor_id UUID NOT NULL
        REFERENCES setores(id)
        ON DELETE RESTRICT,

    modulo_id UUID NOT NULL
        REFERENCES modulos(id)
        ON DELETE RESTRICT,

    checklist_id UUID
        REFERENCES checklists(id)
        ON DELETE SET NULL,

    auditoria_id UUID
        REFERENCES auditorias(id)
        ON DELETE SET NULL,

    ocorrencia_id UUID
        REFERENCES ocorrencias(id)
        ON DELETE SET NULL,

    item_id UUID
        REFERENCES checklist_items(id)
        ON DELETE SET NULL,

    origem_tipo TEXT NOT NULL DEFAULT 'manual',

    titulo TEXT NOT NULL,
    descricao TEXT,

    prioridade TEXT NOT NULL DEFAULT 'media'
        CHECK (
            prioridade IN (
                'baixa',
                'media',
                'alta',
                'critica'
            )
        ),

    status TEXT NOT NULL DEFAULT 'aberta'
        CHECK (
            status IN (
                'aberta',
                'triagem',
                'em_execucao',
                'aguardando_peca',
                'aguardando_terceiro',
                'aguardando_validacao',
                'concluida',
                'cancelada'
            )
        ),

    bloqueia_veiculo BOOLEAN NOT NULL DEFAULT FALSE,

    km_abertura INTEGER,

    prazo_em TIMESTAMPTZ,

    responsavel_id UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    aberta_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    concluida_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    data_inicio TIMESTAMPTZ,
    data_conclusao TIMESTAMPTZ,

    observacao_final TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS ordens_trabalho_veiculo_idx
    ON ordens_trabalho(veiculo_id);

CREATE INDEX IF NOT EXISTS ordens_trabalho_setor_idx
    ON ordens_trabalho(setor_id);

CREATE INDEX IF NOT EXISTS ordens_trabalho_modulo_idx
    ON ordens_trabalho(modulo_id);

CREATE INDEX IF NOT EXISTS ordens_trabalho_status_idx
    ON ordens_trabalho(status);

CREATE INDEX IF NOT EXISTS ordens_trabalho_prioridade_idx
    ON ordens_trabalho(prioridade);

CREATE INDEX IF NOT EXISTS ordens_trabalho_prazo_idx
    ON ordens_trabalho(prazo_em);

CREATE INDEX IF NOT EXISTS ordens_trabalho_abertas_idx
    ON ordens_trabalho(status)
    WHERE status NOT IN ('concluida', 'cancelada');


-- Uma ocorrência não pode possuir duas OTs ativas
-- para o mesmo setor.
CREATE UNIQUE INDEX IF NOT EXISTS ordens_trabalho_ocorrencia_setor_unica_idx
    ON ordens_trabalho(
        ocorrencia_id,
        setor_id
    )
    WHERE ocorrencia_id IS NOT NULL
      AND status NOT IN (
          'concluida',
          'cancelada'
      );


-- ============================================================
-- 8. HISTORICO DE ORDEM DE TRABALHO
-- ============================================================

CREATE TABLE IF NOT EXISTS ordem_trabalho_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    ordem_id UUID NOT NULL
        REFERENCES ordens_trabalho(id)
        ON DELETE CASCADE,

    status_anterior TEXT,
    status_novo TEXT NOT NULL,

    observacao TEXT,

    usuario_id UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS ordem_trabalho_historico_idx
    ON ordem_trabalho_historico(
        ordem_id,
        criado_em DESC
    );


-- ============================================================
-- 9. MOTOR DE ROTEAMENTO
--
-- Define o que acontece quando determinado item do checklist
-- recebe uma resposta que exige tratativa.
-- ============================================================

CREATE TABLE IF NOT EXISTS regras_roteamento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    item_id UUID NOT NULL
        REFERENCES checklist_items(id)
        ON DELETE CASCADE,

    setor_id UUID NOT NULL
        REFERENCES setores(id)
        ON DELETE RESTRICT,

    modulo_id UUID NOT NULL
        REFERENCES modulos(id)
        ON DELETE RESTRICT,

    resposta_gatilho TEXT NOT NULL DEFAULT 'nao_ok',

    gerar_ordem BOOLEAN NOT NULL DEFAULT TRUE,

    prioridade TEXT NOT NULL DEFAULT 'media'
        CHECK (
            prioridade IN (
                'baixa',
                'media',
                'alta',
                'critica'
            )
        ),

    bloqueia_veiculo BOOLEAN NOT NULL DEFAULT FALSE,

    exige_foto BOOLEAN NOT NULL DEFAULT FALSE,
    exige_observacao BOOLEAN NOT NULL DEFAULT TRUE,

    enviar_email BOOLEAN NOT NULL DEFAULT TRUE,

    sla_minutos INTEGER
        CHECK (
            sla_minutos IS NULL
            OR sla_minutos >= 0
        ),

    titulo_ordem TEXT,

    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE(
        item_id,
        setor_id,
        resposta_gatilho
    )
);


CREATE INDEX IF NOT EXISTS regras_roteamento_item_idx
    ON regras_roteamento(item_id);

CREATE INDEX IF NOT EXISTS regras_roteamento_setor_idx
    ON regras_roteamento(setor_id);


-- ============================================================
-- 10. HISTORICO DO STATUS OPERACIONAL
--
-- O estado atual continua em veiculos.status_operacional,
-- criado na migration 013.
--
-- Esta nova tabela guarda cada mudança.
-- ============================================================

CREATE TABLE IF NOT EXISTS veiculo_status_operacional_historico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    veiculo_id UUID NOT NULL
        REFERENCES veiculos(id)
        ON DELETE RESTRICT,

    status_anterior TEXT,
    status_novo TEXT,

    bloqueado_anterior BOOLEAN,
    bloqueado_novo BOOLEAN,

    motivo_anterior TEXT,
    motivo_novo TEXT,

    ocorrencia_anterior_id UUID
        REFERENCES ocorrencias(id)
        ON DELETE SET NULL,

    ocorrencia_nova_id UUID
        REFERENCES ocorrencias(id)
        ON DELETE SET NULL,

    usuario_id UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX IF NOT EXISTS veiculo_status_operacional_hist_idx
    ON veiculo_status_operacional_historico(
        veiculo_id,
        criado_em DESC
    );


-- ============================================================
-- 11. FUNCOES DE PERMISSAO
-- ============================================================

CREATE OR REPLACE FUNCTION usuario_tem_setor(
    p_setor_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        get_user_perfil() IN ('admin', 'gestor')

        OR EXISTS (
            SELECT 1
            FROM usuario_setores us
            WHERE us.user_id = auth.uid()
              AND us.setor_id = p_setor_id
              AND us.ativo = TRUE
        );
$$;


CREATE OR REPLACE FUNCTION usuario_tem_modulo_id(
    p_modulo_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        get_user_perfil() IN ('admin', 'gestor')

        OR EXISTS (
            SELECT 1
            FROM usuario_modulos um
            WHERE um.user_id = auth.uid()
              AND um.modulo_id = p_modulo_id
              AND um.ativo = TRUE
              AND um.pode_visualizar = TRUE
        );
$$;


CREATE OR REPLACE FUNCTION usuario_pode_modulo_id(
    p_modulo_id UUID,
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
            FROM usuario_modulos um

            INNER JOIN modulos m
                ON m.id = um.modulo_id

            WHERE um.user_id = auth.uid()
              AND um.modulo_id = p_modulo_id
              AND um.ativo = TRUE
              AND m.ativo = TRUE

              AND CASE p_acao

                    WHEN 'visualizar'
                        THEN um.pode_visualizar

                    WHEN 'criar'
                        THEN um.pode_criar

                    WHEN 'editar'
                        THEN um.pode_editar

                    WHEN 'aprovar'
                        THEN um.pode_aprovar

                    WHEN 'excluir'
                        THEN um.pode_excluir

                    ELSE FALSE

                  END
        );
$$;


CREATE OR REPLACE FUNCTION usuario_tem_modulo(
    p_codigo TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        get_user_perfil() IN ('admin', 'gestor')

        OR EXISTS (
            SELECT 1
            FROM usuario_modulos um
            INNER JOIN modulos m
                ON m.id = um.modulo_id
            WHERE um.user_id = auth.uid()
              AND um.ativo = TRUE
              AND um.pode_visualizar = TRUE
              AND m.ativo = TRUE
              AND m.codigo = p_codigo
        );
$$;


-- ============================================================
-- 11A. CONSISTÊNCIA ENTRE SETOR E MÓDULO
-- ============================================================

CREATE OR REPLACE FUNCTION trg_validar_setor_modulo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_setor_id UUID;
BEGIN

    IF NEW.modulo_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT m.setor_id
      INTO v_setor_id

      FROM modulos m

     WHERE m.id = NEW.modulo_id
       AND m.ativo = TRUE;


    IF v_setor_id IS NULL THEN

        RAISE EXCEPTION
            'Módulo inválido ou inativo: %',
            NEW.modulo_id;

    END IF;


    IF NEW.setor_id IS NULL THEN

        NEW.setor_id := v_setor_id;

    ELSIF NEW.setor_id IS DISTINCT FROM v_setor_id THEN

        RAISE EXCEPTION
            'O módulo % não pertence ao setor %.',
            NEW.modulo_id,
            NEW.setor_id;

    END IF;


    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS validar_setor_modulo_eventos_vida
    ON eventos_vida;

CREATE TRIGGER validar_setor_modulo_eventos_vida
BEFORE INSERT OR UPDATE OF setor_id, modulo_id
ON eventos_vida
FOR EACH ROW
EXECUTE FUNCTION trg_validar_setor_modulo();


DROP TRIGGER IF EXISTS validar_setor_modulo_ordens_trabalho
    ON ordens_trabalho;

CREATE TRIGGER validar_setor_modulo_ordens_trabalho
BEFORE INSERT OR UPDATE OF setor_id, modulo_id
ON ordens_trabalho
FOR EACH ROW
EXECUTE FUNCTION trg_validar_setor_modulo();


DROP TRIGGER IF EXISTS validar_setor_modulo_regras_roteamento
    ON regras_roteamento;

CREATE TRIGGER validar_setor_modulo_regras_roteamento
BEFORE INSERT OR UPDATE OF setor_id, modulo_id
ON regras_roteamento
FOR EACH ROW
EXECUTE FUNCTION trg_validar_setor_modulo();


-- ============================================================
-- 12. UPDATED_AT
-- ============================================================

DROP TRIGGER IF EXISTS set_updated_at_setores
    ON setores;

CREATE TRIGGER set_updated_at_setores
BEFORE UPDATE ON setores
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS set_updated_at_modulos
    ON modulos;

CREATE TRIGGER set_updated_at_modulos
BEFORE UPDATE ON modulos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS set_updated_at_usuario_modulos
    ON usuario_modulos;

CREATE TRIGGER set_updated_at_usuario_modulos
BEFORE UPDATE ON usuario_modulos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS set_updated_at_ordens_trabalho
    ON ordens_trabalho;

CREATE TRIGGER set_updated_at_ordens_trabalho
BEFORE UPDATE ON ordens_trabalho
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS set_updated_at_regras_roteamento
    ON regras_roteamento;

CREATE TRIGGER set_updated_at_regras_roteamento
BEFORE UPDATE ON regras_roteamento
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


-- ============================================================
-- 13. TRIGGER - HISTORICO AUTOMATICO DA OT
-- ============================================================

CREATE OR REPLACE FUNCTION trg_ordem_trabalho_historico()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN

    IF TG_OP = 'INSERT' THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            observacao,
            usuario_id
        )
        VALUES (
            NEW.id,
            NULL,
            NEW.status,
            'Ordem de trabalho criada.',
            COALESCE(
                auth.uid(),
                NEW.aberta_por
            )
        );

        RETURN NEW;

    END IF;


    IF OLD.status IS DISTINCT FROM NEW.status THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            usuario_id
        )
        VALUES (
            NEW.id,
            OLD.status,
            NEW.status,
            COALESCE(
                auth.uid(),
                NEW.concluida_por,
                NEW.responsavel_id,
                NEW.aberta_por
            )
        );

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS auto_ordem_trabalho_historico
    ON ordens_trabalho;

CREATE TRIGGER auto_ordem_trabalho_historico
AFTER INSERT OR UPDATE
ON ordens_trabalho
FOR EACH ROW
EXECUTE FUNCTION trg_ordem_trabalho_historico();


-- ============================================================
-- 14. TRIGGER - OT ALIMENTA LINHA DE VIDA
-- ============================================================

CREATE OR REPLACE FUNCTION trg_ordem_trabalho_evento_vida()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tipo TEXT;
    v_titulo TEXT;
BEGIN

    IF TG_OP = 'INSERT' THEN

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
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            'ordem_trabalho_aberta',
            'OT #' || NEW.numero || ' - ' || NEW.titulo,
            NEW.descricao,
            'ordem_trabalho',
            NEW.id,
            NEW.km_abertura,
            NEW.aberta_por,
            NEW.criado_em,
            jsonb_build_object(
                'numero', NEW.numero,
                'prioridade', NEW.prioridade,
                'status', NEW.status,
                'bloqueia_veiculo', NEW.bloqueia_veiculo
            )
        );

        RETURN NEW;

    END IF;


    IF OLD.status IS DISTINCT FROM NEW.status THEN

        v_tipo := 'ordem_trabalho_status';

        IF NEW.status = 'concluida' THEN
            v_tipo := 'ordem_trabalho_concluida';
        END IF;

        v_titulo :=
            'OT #' ||
            NEW.numero ||
            ' - ' ||
            NEW.status;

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
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            v_tipo,
            v_titulo,
            NEW.observacao_final,
            'ordem_trabalho',
            NEW.id,
            NEW.km_abertura,
            COALESCE(
                auth.uid(),
                NEW.concluida_por,
                NEW.responsavel_id,
                NEW.aberta_por
            ),
            NOW(),
            jsonb_build_object(
                'numero', NEW.numero,
                'status_anterior', OLD.status,
                'status_novo', NEW.status,
                'prioridade', NEW.prioridade
            )
        );

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS auto_ordem_trabalho_evento_vida
    ON ordens_trabalho;

CREATE TRIGGER auto_ordem_trabalho_evento_vida
AFTER INSERT OR UPDATE
ON ordens_trabalho
FOR EACH ROW
EXECUTE FUNCTION trg_ordem_trabalho_evento_vida();


-- ============================================================
-- 15. TRIGGER - STATUS OPERACIONAL DO VEICULO
--
-- Aproveita os campos já existentes da migration 013.
-- ============================================================

CREATE OR REPLACE FUNCTION trg_veiculo_status_operacional_historico()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN

    IF
        OLD.status_operacional
            IS DISTINCT FROM NEW.status_operacional

        OR OLD.bloqueado_checklist
            IS DISTINCT FROM NEW.bloqueado_checklist

        OR OLD.bloqueio_motivo
            IS DISTINCT FROM NEW.bloqueio_motivo

        OR OLD.ocorrencia_bloqueante_id
            IS DISTINCT FROM NEW.ocorrencia_bloqueante_id
    THEN

        INSERT INTO veiculo_status_operacional_historico (
            veiculo_id,
            status_anterior,
            status_novo,
            bloqueado_anterior,
            bloqueado_novo,
            motivo_anterior,
            motivo_novo,
            ocorrencia_anterior_id,
            ocorrencia_nova_id,
            usuario_id
        )
        VALUES (
            NEW.id,
            OLD.status_operacional,
            NEW.status_operacional,
            OLD.bloqueado_checklist,
            NEW.bloqueado_checklist,
            OLD.bloqueio_motivo,
            NEW.bloqueio_motivo,
            OLD.ocorrencia_bloqueante_id,
            NEW.ocorrencia_bloqueante_id,
            auth.uid()
        );


        INSERT INTO eventos_vida (
            veiculo_id,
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
            NEW.id,
            'status_operacional',
            'Status operacional: ' ||
                COALESCE(
                    NEW.status_operacional,
                    'não informado'
                ),
            NEW.bloqueio_motivo,
            'veiculo',
            NEW.id,
            NEW.km_atual,
            auth.uid(),
            NOW(),
            jsonb_build_object(
                'status_anterior', OLD.status_operacional,
                'status_novo', NEW.status_operacional,
                'bloqueado_anterior', OLD.bloqueado_checklist,
                'bloqueado_novo', NEW.bloqueado_checklist,
                'ocorrencia_bloqueante_id',
                    NEW.ocorrencia_bloqueante_id
            )
        );

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS auto_veiculo_status_operacional_historico
    ON veiculos;

CREATE TRIGGER auto_veiculo_status_operacional_historico
AFTER UPDATE
ON veiculos
FOR EACH ROW
EXECUTE FUNCTION trg_veiculo_status_operacional_historico();


-- ============================================================
-- 15A. HARDENING DO PERFIL LEGADO
-- ============================================================

-- A policy antiga permitia ao usuário atualizar qualquer coluna
-- da própria linha, inclusive o perfil de acesso.
--
-- O aplicativo atual não depende dessa escrita.
-- Administradores continuam cobertos por
-- admin_manage_usuarios_perfis.

DROP POLICY IF EXISTS "self_update_usuarios_perfis"
    ON usuarios_perfis;


-- ============================================================
-- 16. RLS
-- ============================================================

ALTER TABLE setores
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE modulos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE usuario_setores
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE usuario_modulos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE eventos_vida
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE eventos_vida_anexos
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE ordens_trabalho
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE ordem_trabalho_historico
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE regras_roteamento
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE veiculo_status_operacional_historico
    ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 17. RLS - SETORES
-- ============================================================

DROP POLICY IF EXISTS "setores_select"
    ON setores;

CREATE POLICY "setores_select"
ON setores
FOR SELECT
TO authenticated
USING (
    ativo = TRUE
    OR get_user_perfil() = 'admin'
);


DROP POLICY IF EXISTS "setores_admin"
    ON setores;

CREATE POLICY "setores_admin"
ON setores
FOR ALL
TO authenticated
USING (
    get_user_perfil() = 'admin'
)
WITH CHECK (
    get_user_perfil() = 'admin'
);


-- ============================================================
-- 18. RLS - MODULOS
-- ============================================================

DROP POLICY IF EXISTS "modulos_select"
    ON modulos;

CREATE POLICY "modulos_select"
ON modulos
FOR SELECT
TO authenticated
USING (
    get_user_perfil() IN ('admin', 'gestor')
    OR usuario_tem_modulo_id(id)
);


DROP POLICY IF EXISTS "modulos_admin"
    ON modulos;

CREATE POLICY "modulos_admin"
ON modulos
FOR ALL
TO authenticated
USING (
    get_user_perfil() = 'admin'
)
WITH CHECK (
    get_user_perfil() = 'admin'
);


-- ============================================================
-- 19. RLS - USUARIO SETORES
-- ============================================================

DROP POLICY IF EXISTS "usuario_setores_select"
    ON usuario_setores;

CREATE POLICY "usuario_setores_select"
ON usuario_setores
FOR SELECT
TO authenticated
USING (
    user_id = auth.uid()
    OR get_user_perfil() = 'admin'
);


DROP POLICY IF EXISTS "usuario_setores_admin"
    ON usuario_setores;

CREATE POLICY "usuario_setores_admin"
ON usuario_setores
FOR ALL
TO authenticated
USING (
    get_user_perfil() = 'admin'
)
WITH CHECK (
    get_user_perfil() = 'admin'
);


-- ============================================================
-- 20. RLS - USUARIO MODULOS
-- ============================================================

DROP POLICY IF EXISTS "usuario_modulos_select"
    ON usuario_modulos;

CREATE POLICY "usuario_modulos_select"
ON usuario_modulos
FOR SELECT
TO authenticated
USING (
    user_id = auth.uid()
    OR get_user_perfil() = 'admin'
);


DROP POLICY IF EXISTS "usuario_modulos_admin"
    ON usuario_modulos;

CREATE POLICY "usuario_modulos_admin"
ON usuario_modulos
FOR ALL
TO authenticated
USING (
    get_user_perfil() = 'admin'
)
WITH CHECK (
    get_user_perfil() = 'admin'
);


-- ============================================================
-- 21. RLS - LINHA DE VIDA
-- ============================================================

DROP POLICY IF EXISTS "eventos_vida_select"
    ON eventos_vida;

CREATE POLICY "eventos_vida_select"
ON eventos_vida
FOR SELECT
TO authenticated
USING (
    get_user_perfil() IN (
        'admin',
        'gestor',
        'auditor',
        'frota'
    )

    OR usuario_tem_setor(setor_id)

    OR usuario_tem_modulo_id(modulo_id)
);


DROP POLICY IF EXISTS "eventos_vida_insert"
    ON eventos_vida;

CREATE POLICY "eventos_vida_insert"
ON eventos_vida
FOR INSERT
TO authenticated
WITH CHECK (
    usuario_id = auth.uid()

    AND modulo_id IS NOT NULL

    AND usuario_pode_modulo_id(
        modulo_id,
        'criar'
    )
);


DROP POLICY IF EXISTS "eventos_vida_anexos_select"
    ON eventos_vida_anexos;

CREATE POLICY "eventos_vida_anexos_select"
ON eventos_vida_anexos
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM eventos_vida ev
        WHERE ev.id = evento_id
    )
);


DROP POLICY IF EXISTS "eventos_vida_anexos_insert"
    ON eventos_vida_anexos;

CREATE POLICY "eventos_vida_anexos_insert"
ON eventos_vida_anexos
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1

        FROM eventos_vida ev

        WHERE ev.id = evento_id
          AND ev.modulo_id IS NOT NULL

          AND (
                usuario_pode_modulo_id(
                    ev.modulo_id,
                    'criar'
                )

                OR usuario_pode_modulo_id(
                    ev.modulo_id,
                    'editar'
                )
              )
    )
);


-- ============================================================
-- 22. RLS - ORDENS DE TRABALHO
-- ============================================================

DROP POLICY IF EXISTS "ordens_trabalho_select"
    ON ordens_trabalho;

CREATE POLICY "ordens_trabalho_select"
ON ordens_trabalho
FOR SELECT
TO authenticated
USING (
    get_user_perfil() IN (
        'admin',
        'gestor',
        'auditor'
    )

    OR usuario_tem_modulo_id(modulo_id)
);


DROP POLICY IF EXISTS "ordens_trabalho_insert"
    ON ordens_trabalho;

CREATE POLICY "ordens_trabalho_insert"
ON ordens_trabalho
FOR INSERT
TO authenticated
WITH CHECK (
    aberta_por = auth.uid()

    AND usuario_pode_modulo_id(
        modulo_id,
        'criar'
    )
);


DROP POLICY IF EXISTS "ordens_trabalho_update"
    ON ordens_trabalho;

CREATE POLICY "ordens_trabalho_update"
ON ordens_trabalho
FOR UPDATE
TO authenticated
USING (
    usuario_pode_modulo_id(
        modulo_id,
        'editar'
    )
)
WITH CHECK (
    usuario_pode_modulo_id(
        modulo_id,
        'editar'
    )
);


DROP POLICY IF EXISTS "ordem_trabalho_historico_select"
    ON ordem_trabalho_historico;

CREATE POLICY "ordem_trabalho_historico_select"
ON ordem_trabalho_historico
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM ordens_trabalho ot
        WHERE ot.id = ordem_id
    )
);


-- ============================================================
-- 23. RLS - ROTEAMENTO
-- ============================================================

DROP POLICY IF EXISTS "regras_roteamento_select"
    ON regras_roteamento;

CREATE POLICY "regras_roteamento_select"
ON regras_roteamento
FOR SELECT
TO authenticated
USING (
    get_user_perfil() IN (
        'admin',
        'gestor',
        'frota'
    )

    OR usuario_tem_modulo_id(modulo_id)
);


DROP POLICY IF EXISTS "regras_roteamento_manage"
    ON regras_roteamento;

CREATE POLICY "regras_roteamento_manage"
ON regras_roteamento
FOR ALL
TO authenticated
USING (
    get_user_perfil() IN (
        'admin',
        'frota'
    )
)
WITH CHECK (
    get_user_perfil() IN (
        'admin',
        'frota'
    )
);


-- ============================================================
-- 24. RLS - HISTORICO OPERACIONAL
-- ============================================================

DROP POLICY IF EXISTS "status_operacional_historico_select"
    ON veiculo_status_operacional_historico;

CREATE POLICY "status_operacional_historico_select"
ON veiculo_status_operacional_historico
FOR SELECT
TO authenticated
USING (
    get_user_perfil() IN (
        'admin',
        'gestor',
        'auditor',
        'frota',
        'manutencao'
    )

    OR EXISTS (
        SELECT 1

        FROM usuario_modulos um

        WHERE um.user_id = auth.uid()
          AND um.ativo = TRUE
          AND um.pode_visualizar = TRUE
    )
);


-- ============================================================
-- 25. SEED - SETORES
-- ============================================================

INSERT INTO setores (
    codigo,
    nome,
    descricao,
    ordem
)
VALUES

(
    'checklist',
    'Checklist Central',
    'Inspeções primárias, auditorias e conferências.',
    10
),

(
    'frota',
    'Frota',
    'Gestão administrativa de ativos, motoristas e documentos.',
    20
),

(
    'manutencao_cavalos',
    'Manutenção de Cavalos',
    'Preventivas, corretivas, oficina, peças e serviços.',
    30
),

(
    'borracharia',
    'Borracharia',
    'Pneus, calibragem, troca, rodízio, sulco e recapagem.',
    40
),

(
    'lavagem',
    'Lavagem e Lubrificação',
    'Lavagem, higienização e lubrificação dos ativos.',
    50
),

(
    'manutencao_carretas',
    'Manutenção de Carretas',
    'Inspeção e manutenção dos implementos rodoviários.',
    60
),

(
    'gestao',
    'Gestão',
    'Indicadores e visão consolidada da operação.',
    90
),

(
    'administracao',
    'Administração',
    'Usuários, permissões, parametrizações e regras.',
    100
)

ON CONFLICT (codigo)
DO UPDATE SET

    nome = EXCLUDED.nome,
    descricao = EXCLUDED.descricao,
    ordem = EXCLUDED.ordem,
    ativo = TRUE;


-- ============================================================
-- 26. SEED - MODULOS
-- ============================================================

INSERT INTO modulos (
    codigo,
    nome,
    descricao,
    setor_id,
    rota_base,
    icone,
    possui_mobile,
    rota_mobile,
    ordem
)
VALUES

(
    'dashboard',
    'Central da Frota',
    'Visão consolidada da operação.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'gestao'
    ),
    '/dashboard',
    'LayoutDashboard',
    FALSE,
    NULL,
    10
),

(
    'checklist',
    'Checklist Central',
    'Inspeções, auditorias e checklists.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'checklist'
    ),
    '/checklists',
    'ClipboardCheck',
    TRUE,
    '/mobile',
    20
),

(
    'frota',
    'Frota',
    'Veículos, motoristas, documentos e gestão operacional.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'frota'
    ),
    '/veiculos',
    'Truck',
    TRUE,
    '/mobile/frota',
    30
),

(
    'manutencao_cavalos',
    'Manutenção de Cavalos',
    'Preventivas, corretivas e ordens de serviço.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'manutencao_cavalos'
    ),
    '/manutencao',
    'Wrench',
    TRUE,
    '/mobile/manutencao',
    40
),

(
    'borracharia',
    'Borracharia',
    'Gestão completa de pneus.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'borracharia'
    ),
    '/pneus',
    'CircleGauge',
    TRUE,
    '/mobile/borracharia',
    50
),

(
    'lavagem',
    'Lavagem e Lubrificação',
    'Registros operacionais de lavagem e lubrificação.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'lavagem'
    ),
    '/lavagem',
    'Droplets',
    TRUE,
    '/mobile/lavagem',
    60
),

(
    'manutencao_carretas',
    'Manutenção de Carretas',
    'Inspeções e manutenção dos implementos.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'manutencao_carretas'
    ),
    '/carretas',
    'Container',
    TRUE,
    '/mobile/carretas',
    70
),

(
    'registro_vida',
    'Registro de Vida',
    'Prontuário e linha do tempo completa do ativo.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'gestao'
    ),
    '/veiculos',
    'History',
    FALSE,
    NULL,
    80
),

(
    'administracao',
    'Administração',
    'Configurações, usuários, setores e permissões.',
    (
        SELECT id
        FROM setores
        WHERE codigo = 'administracao'
    ),
    '/configuracoes',
    'Settings',
    FALSE,
    NULL,
    100
)

ON CONFLICT (codigo)
DO UPDATE SET

    nome = EXCLUDED.nome,
    descricao = EXCLUDED.descricao,
    setor_id = EXCLUDED.setor_id,
    rota_base = EXCLUDED.rota_base,
    icone = EXCLUDED.icone,
    possui_mobile = EXCLUDED.possui_mobile,
    rota_mobile = EXCLUDED.rota_mobile,
    ordem = EXCLUDED.ordem,
    ativo = TRUE;


-- ============================================================
-- 27. PERMISSOES INICIAIS DOS USUARIOS EXISTENTES
-- ============================================================

-- ADMIN
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    TRUE

FROM usuarios_perfis up
CROSS JOIN modulos m

WHERE up.ativo = TRUE
  AND up.perfil = 'admin'

ON CONFLICT (user_id, modulo_id)
DO UPDATE SET

    pode_visualizar = TRUE,
    pode_criar = TRUE,
    pode_editar = TRUE,
    pode_aprovar = TRUE,
    pode_excluir = TRUE,
    ativo = TRUE;


-- GESTOR
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    FALSE,
    FALSE,
    FALSE,
    FALSE

FROM usuarios_perfis up
CROSS JOIN modulos m

WHERE up.ativo = TRUE
  AND up.perfil = 'gestor'

ON CONFLICT (user_id, modulo_id)
DO NOTHING;


-- FROTA
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    FALSE

FROM usuarios_perfis up
JOIN modulos m
    ON m.codigo IN (
        'dashboard',
        'checklist',
        'frota',
        'registro_vida'
    )

WHERE up.ativo = TRUE
  AND up.perfil = 'frota'

ON CONFLICT (user_id, modulo_id)
DO NOTHING;


-- MANUTENCAO
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    TRUE,
    TRUE,
    FALSE,
    FALSE

FROM usuarios_perfis up
JOIN modulos m
    ON m.codigo IN (
        'manutencao_cavalos',
        'registro_vida'
    )

WHERE up.ativo = TRUE
  AND up.perfil = 'manutencao'

ON CONFLICT (user_id, modulo_id)
DO NOTHING;


-- AUDITOR
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    TRUE,
    FALSE,
    FALSE,
    FALSE

FROM usuarios_perfis up
JOIN modulos m
    ON m.codigo IN (
        'checklist',
        'registro_vida'
    )

WHERE up.ativo = TRUE
  AND up.perfil = 'auditor'

ON CONFLICT (user_id, modulo_id)
DO NOTHING;


-- MOTORISTA
INSERT INTO usuario_modulos (
    user_id,
    modulo_id,
    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir
)

SELECT
    up.user_id,
    m.id,
    TRUE,
    TRUE,
    TRUE,
    FALSE,
    FALSE

FROM usuarios_perfis up
JOIN modulos m
    ON m.codigo = 'checklist'

WHERE up.ativo = TRUE
  AND up.perfil = 'motorista'

ON CONFLICT (user_id, modulo_id)
DO NOTHING;


-- ============================================================
-- 28. VINCULAR USUARIOS AOS SETORES COMPATIVEIS
-- ============================================================

-- FROTA
INSERT INTO usuario_setores (
    user_id,
    setor_id,
    principal
)

SELECT
    up.user_id,
    s.id,
    TRUE

FROM usuarios_perfis up
JOIN setores s
    ON s.codigo = 'frota'

WHERE up.ativo = TRUE
  AND up.perfil = 'frota'

ON CONFLICT (user_id, setor_id)
DO NOTHING;


-- MANUTENCAO
INSERT INTO usuario_setores (
    user_id,
    setor_id,
    principal
)

SELECT
    up.user_id,
    s.id,
    TRUE

FROM usuarios_perfis up
JOIN setores s
    ON s.codigo = 'manutencao_cavalos'

WHERE up.ativo = TRUE
  AND up.perfil = 'manutencao'

ON CONFLICT (user_id, setor_id)
DO NOTHING;


-- AUDITOR
INSERT INTO usuario_setores (
    user_id,
    setor_id,
    principal
)

SELECT
    up.user_id,
    s.id,
    TRUE

FROM usuarios_perfis up
JOIN setores s
    ON s.codigo = 'checklist'

WHERE up.ativo = TRUE
  AND up.perfil = 'auditor'

ON CONFLICT (user_id, setor_id)
DO NOTHING;


-- ============================================================
-- FIM - MIGRATION 015
-- ============================================================