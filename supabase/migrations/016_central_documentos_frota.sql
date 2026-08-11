-- ============================================================
-- TRZ FROTA 2.0
-- MIGRATION 016 - CENTRAL DE DOCUMENTOS
--
-- Objetivo:
-- criar a fundacao documental do modulo Frota.
--
-- IMPORTANTE:
-- - nao remove itens do checklist
-- - nao bloqueia veiculo automaticamente
-- - nao bloqueia motorista automaticamente
-- - nao apaga historico documental
-- ============================================================

BEGIN;


-- ============================================================
-- 1. HELPER DE PERMISSAO POR CODIGO DE MODULO
-- ============================================================

CREATE OR REPLACE FUNCTION public.usuario_pode_modulo_codigo(
    p_codigo TEXT,
    p_acao TEXT DEFAULT 'visualizar'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_modulo_id UUID;
BEGIN

    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Administrador geral possui acesso transversal.
    IF get_user_perfil() = 'admin' THEN
        RETURN TRUE;
    END IF;

    SELECT id
    INTO v_modulo_id
    FROM modulos
    WHERE codigo = p_codigo
      AND ativo = TRUE
    LIMIT 1;

    IF v_modulo_id IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN usuario_pode_modulo_id(
        v_modulo_id,
        p_acao
    );

END;
$$;

REVOKE ALL
ON FUNCTION public.usuario_pode_modulo_codigo(TEXT, TEXT)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.usuario_pode_modulo_codigo(TEXT, TEXT)
TO authenticated;


-- ============================================================
-- 2. TIPOS DE DOCUMENTO
-- ============================================================

CREATE TABLE IF NOT EXISTS public.documento_tipos (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo TEXT NOT NULL UNIQUE,

    nome TEXT NOT NULL,

    descricao TEXT,

    entidade_padrao TEXT NOT NULL
        CHECK (
            entidade_padrao IN (
                'motorista',
                'veiculo',
                'empresa',
                'operacao'
            )
        ),

    requer_numero BOOLEAN NOT NULL
        DEFAULT FALSE,

    requer_validade BOOLEAN NOT NULL
        DEFAULT TRUE,

    requer_arquivo BOOLEAN NOT NULL
        DEFAULT TRUE,

    alerta_ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    dias_alerta INTEGER[] NOT NULL
        DEFAULT ARRAY[60, 30, 15, 7],

    -- Preparado para regra futura.
    -- Nesta etapa TODOS permanecem FALSE.
    bloqueia_operacao_se_vencido BOOLEAN NOT NULL
        DEFAULT FALSE,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    ordem INTEGER NOT NULL
        DEFAULT 100,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


COMMENT ON TABLE public.documento_tipos IS
'Catalogo de documentos controlados pelo modulo Frota.';


COMMENT ON COLUMN public.documento_tipos.bloqueia_operacao_se_vencido IS
'Regra reservada para etapa futura. A Migration 016 nao executa bloqueio automatico.';


-- ============================================================
-- 3. DOCUMENTOS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.documentos (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    tipo_id UUID NOT NULL
        REFERENCES public.documento_tipos(id)
        ON DELETE RESTRICT,

    entidade_tipo TEXT NOT NULL
        CHECK (
            entidade_tipo IN (
                'motorista',
                'veiculo',
                'empresa',
                'operacao'
            )
        ),

    motorista_id UUID
        REFERENCES public.motoristas(id)
        ON DELETE RESTRICT,

    veiculo_id UUID
        REFERENCES public.veiculos(id)
        ON DELETE RESTRICT,

    empresa_id UUID
        REFERENCES public.empresas(id)
        ON DELETE RESTRICT,

    -- Para documentos ligados a uma operacao,
    -- contrato, cliente, porto, carga etc.
    referencia_operacional TEXT,

    numero TEXT,

    orgao_emissor TEXT,

    data_emissao DATE,

    data_validade DATE,

    arquivo_path TEXT,

    arquivo_nome TEXT,

    arquivo_mime_type TEXT,

    observacao TEXT,

    vigente BOOLEAN NOT NULL
        DEFAULT TRUE,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    metadata JSONB NOT NULL
        DEFAULT '{}'::JSONB,

    criado_por UUID
        DEFAULT auth.uid(),

    atualizado_por UUID,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    CONSTRAINT documentos_datas_validas
        CHECK (
            data_emissao IS NULL
            OR data_validade IS NULL
            OR data_validade >= data_emissao
        ),

    CONSTRAINT documentos_entidade_consistente
        CHECK (

            (
                entidade_tipo = 'motorista'
                AND motorista_id IS NOT NULL
                AND veiculo_id IS NULL
                AND empresa_id IS NULL
                AND referencia_operacional IS NULL
            )

            OR

            (
                entidade_tipo = 'veiculo'
                AND motorista_id IS NULL
                AND veiculo_id IS NOT NULL
                AND empresa_id IS NULL
                AND referencia_operacional IS NULL
            )

            OR

            (
                entidade_tipo = 'empresa'
                AND motorista_id IS NULL
                AND veiculo_id IS NULL
                AND empresa_id IS NOT NULL
                AND referencia_operacional IS NULL
            )

            OR

            (
                entidade_tipo = 'operacao'
                AND motorista_id IS NULL
                AND veiculo_id IS NULL
                AND empresa_id IS NULL
                AND NULLIF(
                    BTRIM(referencia_operacional),
                    ''
                ) IS NOT NULL
            )
        )
);


COMMENT ON TABLE public.documentos IS
'Registro historico dos documentos controlados pela Frota. Renovacoes devem preservar documentos anteriores.';


COMMENT ON COLUMN public.documentos.vigente IS
'Indica se esta emissao/versao do documento e a atualmente utilizada.';


-- ============================================================
-- 4. INDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_documentos_tipo
ON public.documentos(tipo_id);


CREATE INDEX IF NOT EXISTS idx_documentos_motorista
ON public.documentos(motorista_id)
WHERE motorista_id IS NOT NULL;


CREATE INDEX IF NOT EXISTS idx_documentos_veiculo
ON public.documentos(veiculo_id)
WHERE veiculo_id IS NOT NULL;


CREATE INDEX IF NOT EXISTS idx_documentos_empresa
ON public.documentos(empresa_id)
WHERE empresa_id IS NOT NULL;


CREATE INDEX IF NOT EXISTS idx_documentos_validade
ON public.documentos(data_validade)
WHERE ativo = TRUE
  AND vigente = TRUE
  AND data_validade IS NOT NULL;


CREATE INDEX IF NOT EXISTS idx_documentos_vigentes
ON public.documentos(entidade_tipo, vigente, ativo);


-- ============================================================
-- 5. UPDATED_AT
-- ============================================================

DROP TRIGGER IF EXISTS documentos_set_updated_at
ON public.documentos;

CREATE TRIGGER documentos_set_updated_at
BEFORE UPDATE ON public.documentos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS documento_tipos_set_updated_at
ON public.documento_tipos;

CREATE TRIGGER documento_tipos_set_updated_at
BEFORE UPDATE ON public.documento_tipos
FOR EACH ROW
EXECUTE FUNCTION trigger_set_updated_at();


-- ============================================================
-- 6. VISAO DE CONTROLE DE VENCIMENTOS
-- ============================================================

CREATE OR REPLACE VIEW public.vw_documentos_controle
WITH (security_invoker = true)
AS

SELECT

    d.id,

    d.tipo_id,

    dt.codigo AS tipo_codigo,

    dt.nome AS tipo_nome,

    dt.entidade_padrao,

    d.entidade_tipo,

    d.motorista_id,

    d.veiculo_id,

    d.empresa_id,

    d.referencia_operacional,

    d.numero,

    d.orgao_emissor,

    d.data_emissao,

    d.data_validade,

    d.arquivo_path,

    d.arquivo_nome,

    d.observacao,

    d.vigente,

    d.ativo,

    dt.requer_validade,

    dt.requer_arquivo,

    dt.alerta_ativo,

    dt.dias_alerta,

    dt.bloqueia_operacao_se_vencido,

    CASE

        WHEN dt.requer_validade = FALSE
            THEN 'sem_vencimento'

        WHEN d.data_validade IS NULL
            THEN 'validade_nao_informada'

        WHEN d.data_validade < CURRENT_DATE
            THEN 'vencido'

        WHEN d.data_validade <= CURRENT_DATE + 7
            THEN 'critico'

        WHEN d.data_validade <= CURRENT_DATE + 30
            THEN 'vencendo'

        WHEN d.data_validade <= CURRENT_DATE + 60
            THEN 'atencao'

        ELSE 'em_dia'

    END AS status_vencimento,

    CASE

        WHEN d.data_validade IS NULL
            THEN NULL

        ELSE d.data_validade - CURRENT_DATE

    END AS dias_para_vencer,

    d.criado_por,

    d.atualizado_por,

    d.criado_em,

    d.atualizado_em

FROM public.documentos d

JOIN public.documento_tipos dt
    ON dt.id = d.tipo_id

WHERE d.ativo = TRUE
  AND dt.ativo = TRUE;


-- ============================================================
-- 7. RLS
-- ============================================================

ALTER TABLE public.documento_tipos
ENABLE ROW LEVEL SECURITY;


ALTER TABLE public.documentos
ENABLE ROW LEVEL SECURITY;


-- ------------------------------------------------------------
-- TIPOS DE DOCUMENTO
-- ------------------------------------------------------------

CREATE POLICY documento_tipos_select_frota
ON public.documento_tipos
FOR SELECT
TO authenticated
USING (
    usuario_pode_modulo_codigo(
        'frota',
        'visualizar'
    )
);


CREATE POLICY documento_tipos_insert_frota
ON public.documento_tipos
FOR INSERT
TO authenticated
WITH CHECK (
    usuario_pode_modulo_codigo(
        'frota',
        'criar'
    )
);


CREATE POLICY documento_tipos_update_frota
ON public.documento_tipos
FOR UPDATE
TO authenticated
USING (
    usuario_pode_modulo_codigo(
        'frota',
        'editar'
    )
)
WITH CHECK (
    usuario_pode_modulo_codigo(
        'frota',
        'editar'
    )
);


-- ------------------------------------------------------------
-- DOCUMENTOS
-- ------------------------------------------------------------

CREATE POLICY documentos_select_frota
ON public.documentos
FOR SELECT
TO authenticated
USING (
    usuario_pode_modulo_codigo(
        'frota',
        'visualizar'
    )
);


CREATE POLICY documentos_insert_frota
ON public.documentos
FOR INSERT
TO authenticated
WITH CHECK (
    usuario_pode_modulo_codigo(
        'frota',
        'criar'
    )
);


CREATE POLICY documentos_update_frota
ON public.documentos
FOR UPDATE
TO authenticated
USING (
    usuario_pode_modulo_codigo(
        'frota',
        'editar'
    )
)
WITH CHECK (
    usuario_pode_modulo_codigo(
        'frota',
        'editar'
    )
);


-- Deliberadamente sem DELETE.
-- Historico documental deve ser preservado.
-- Cancelamento/retirada sera feito via ativo/vigente.


-- ============================================================
-- 8. GRANTS
-- ============================================================

GRANT SELECT, INSERT, UPDATE
ON public.documento_tipos
TO authenticated;


GRANT SELECT, INSERT, UPDATE
ON public.documentos
TO authenticated;


GRANT SELECT
ON public.vw_documentos_controle
TO authenticated;


-- ============================================================
-- 9. CATALOGO INICIAL
-- ============================================================
--
-- Baseado nos documentos hoje tratados operacionalmente
-- no checklist da Frota.
--
-- O item antigo "Permis., CNH e MOOP" deixa de ser
-- conceitualmente uma unica pergunta e passa a ser separado.
-- ============================================================

INSERT INTO public.documento_tipos (
    codigo,
    nome,
    descricao,
    entidade_padrao,
    requer_numero,
    requer_validade,
    requer_arquivo,
    alerta_ativo,
    dias_alerta,
    bloqueia_operacao_se_vencido,
    ordem
)
VALUES

(
    'cnh',
    'CNH',
    'Carteira Nacional de Habilitacao do motorista.',
    'motorista',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    10
),

(
    'mopp',
    'MOPP',
    'Curso especializado para transporte de produtos perigosos.',
    'motorista',
    FALSE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    20
),

(
    'permissao_operacional',
    'Permissao Operacional',
    'Permissoes especificas de acesso ou operacao.',
    'operacao',
    FALSE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    30
),

(
    'crlv',
    'CRLV / Documento do Veiculo',
    'Documento oficial de licenciamento do veiculo.',
    'veiculo',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    40
),

(
    'documento_carga',
    'Documento de Carga',
    'Documento associado a carga ou operacao especifica.',
    'operacao',
    TRUE,
    FALSE,
    TRUE,
    FALSE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    50
),

(
    'certificado_tacografo',
    'Certificado de Tacografo',
    'Certificado de verificacao/regularidade do tacografo.',
    'veiculo',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    60
),

(
    'permissao_termo_porto',
    'Permissao / Termo de Porto',
    'Permissoes, termos ou autorizacoes vinculadas a operacao portuaria.',
    'operacao',
    FALSE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    70
),

(
    'aet',
    'AET',
    'Autorizacao Especial de Transito.',
    'veiculo',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    80
),

(
    'antt',
    'ANTT',
    'Registro ou documento controlado relacionado a ANTT.',
    'veiculo',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    90
),

(
    'tag_pedagio',
    'TAG de Pedagio',
    'Identificacao e controle da TAG de pedagio do veiculo.',
    'veiculo',
    TRUE,
    FALSE,
    FALSE,
    FALSE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    100
),

(
    'licenca_ibama',
    'Licenca IBAMA',
    'Licenca ou documento ambiental controlado pela Frota.',
    'veiculo',
    TRUE,
    TRUE,
    TRUE,
    TRUE,
    ARRAY[60, 30, 15, 7],
    FALSE,
    110
)

ON CONFLICT (codigo)
DO NOTHING;


COMMIT;