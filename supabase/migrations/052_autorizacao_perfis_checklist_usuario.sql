-- ============================================================
-- TRZ FROTA
-- MIGRATION 052
-- AUTORIZACAO DE PERFIS DE CHECKLIST POR USUARIO
-- ============================================================

BEGIN;

CREATE TABLE public.usuario_checklist_perfis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,
    checklist_perfil_id UUID NOT NULL
        REFERENCES public.checklist_perfis(id)
        ON DELETE CASCADE,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT usuario_checklist_perfis_usuario_perfil_uk
        UNIQUE (user_id, checklist_perfil_id)
);

CREATE INDEX usuario_checklist_perfis_perfil_idx
    ON public.usuario_checklist_perfis(checklist_perfil_id);

CREATE TRIGGER set_updated_at_usuario_checklist_perfis
BEFORE UPDATE ON public.usuario_checklist_perfis
FOR EACH ROW
EXECUTE FUNCTION public.trigger_set_updated_at();

ALTER TABLE public.usuario_checklist_perfis ENABLE ROW LEVEL SECURITY;

CREATE POLICY usuario_checklist_perfis_select
ON public.usuario_checklist_perfis
FOR SELECT
TO authenticated
USING (
    user_id = auth.uid()
    OR public.get_user_perfil() = 'admin'
);

CREATE POLICY usuario_checklist_perfis_admin
ON public.usuario_checklist_perfis
FOR ALL
TO authenticated
USING (public.get_user_perfil() = 'admin')
WITH CHECK (public.get_user_perfil() = 'admin');

REVOKE ALL PRIVILEGES ON TABLE public.usuario_checklist_perfis
FROM PUBLIC, anon, authenticated;

GRANT SELECT
ON TABLE public.usuario_checklist_perfis
TO authenticated;

-- Preserva a matriz operacional existente. O perfil autorizado deriva do
-- modulo controlador do perfil, mas somente para usuarios que tambem possuem
-- acesso explicito ao modulo checklist.
INSERT INTO public.usuario_checklist_perfis (
    user_id,
    checklist_perfil_id,
    ativo
)
SELECT DISTINCT
    controlador.user_id,
    perfil.id,
    TRUE
FROM public.usuario_modulos controlador
INNER JOIN public.checklist_perfis perfil
    ON perfil.controlador_modulo_id = controlador.modulo_id
INNER JOIN public.usuarios_perfis usuario
    ON usuario.user_id = controlador.user_id
WHERE controlador.ativo = TRUE
  AND controlador.pode_visualizar = TRUE
  AND perfil.ativo = TRUE
  AND usuario.ativo = TRUE
  AND EXISTS (
      SELECT 1
      FROM public.usuario_modulos acesso_checklist
      INNER JOIN public.modulos modulo_checklist
          ON modulo_checklist.id = acesso_checklist.modulo_id
      WHERE acesso_checklist.user_id = controlador.user_id
        AND acesso_checklist.ativo = TRUE
        AND acesso_checklist.pode_visualizar = TRUE
        AND modulo_checklist.ativo = TRUE
        AND modulo_checklist.codigo = 'checklist'
  )
ON CONFLICT (user_id, checklist_perfil_id)
DO UPDATE SET
    ativo = TRUE,
    atualizado_em = NOW();

CREATE OR REPLACE FUNCTION public.usuario_tem_acesso_perfil_checklist(
    p_checklist_perfil_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.usuarios_perfis usuario
        WHERE usuario.user_id = auth.uid()
          AND usuario.ativo = TRUE
          AND (
              usuario.perfil = 'admin'
              OR (
                  EXISTS (
                      SELECT 1
                      FROM public.usuario_modulos acesso_checklist
                      INNER JOIN public.modulos modulo_checklist
                          ON modulo_checklist.id = acesso_checklist.modulo_id
                      WHERE acesso_checklist.user_id = auth.uid()
                        AND acesso_checklist.ativo = TRUE
                        AND acesso_checklist.pode_visualizar = TRUE
                        AND modulo_checklist.ativo = TRUE
                        AND modulo_checklist.codigo = 'checklist'
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM public.usuario_checklist_perfis acesso_perfil
                      INNER JOIN public.checklist_perfis perfil
                          ON perfil.id = acesso_perfil.checklist_perfil_id
                      WHERE acesso_perfil.user_id = auth.uid()
                        AND acesso_perfil.checklist_perfil_id = p_checklist_perfil_id
                        AND acesso_perfil.ativo = TRUE
                        AND perfil.ativo = TRUE
                  )
              )
          )
    );
$$;

REVOKE ALL
ON FUNCTION public.usuario_tem_acesso_perfil_checklist(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.usuario_tem_acesso_perfil_checklist(UUID)
TO authenticated;

CREATE OR REPLACE FUNCTION public.listar_perfis_checklist_autorizados()
RETURNS TABLE (
    perfil_id UUID,
    perfil_codigo TEXT,
    perfil_nome TEXT,
    perfil_descricao TEXT,
    perfil_ordem SMALLINT,
    layout_mobile TEXT,
    template_id UUID,
    template_codigo TEXT,
    template_nome TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT
        perfil.id,
        perfil.codigo,
        perfil.nome,
        perfil.descricao,
        perfil.ordem,
        perfil.layout_mobile,
        template.id,
        template.codigo_registro,
        template.nome
    FROM public.checklist_perfis perfil
    INNER JOIN public.checklist_templates template
        ON template.id = perfil.template_id
    INNER JOIN public.checklist_template_versions versao
        ON versao.id = template.versao_atual_id
    WHERE auth.uid() IS NOT NULL
      AND perfil.ativo = TRUE
      AND template.ativo = TRUE
      AND versao.publicado = TRUE
      AND public.usuario_tem_acesso_perfil_checklist(perfil.id)
    ORDER BY perfil.ordem, perfil.nome;
$$;

REVOKE ALL
ON FUNCTION public.listar_perfis_checklist_autorizados()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.listar_perfis_checklist_autorizados()
TO authenticated;

CREATE OR REPLACE FUNCTION public.validar_perfil_checklist_da_operacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_perfil_veiculo UUID;
BEGIN
    -- Operacoes internas sem JWT (migrations/service role) permanecem intactas.
    IF auth.uid() IS NULL THEN
        RETURN NEW;
    END IF;

    IF public.get_user_perfil() = 'admin' THEN
        RETURN NEW;
    END IF;

    IF NEW.responsavel_id IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'O responsavel do checklist deve ser o usuario autenticado.'
            USING ERRCODE = '42501';
    END IF;

    -- Compatibilidade somente com registros legados sem perfil explicito.
    IF NEW.checklist_perfil_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT veiculo.checklist_perfil_id
    INTO v_perfil_veiculo
    FROM public.veiculos veiculo
    WHERE veiculo.id = NEW.veiculo_id;

    IF v_perfil_veiculo IS DISTINCT FROM NEW.checklist_perfil_id THEN
        RAISE EXCEPTION 'O perfil do checklist nao corresponde ao perfil do veiculo.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.usuario_tem_acesso_perfil_checklist(NEW.checklist_perfil_id) THEN
        RAISE EXCEPTION 'Usuario sem autorizacao para este perfil de checklist.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL
ON FUNCTION public.validar_perfil_checklist_da_operacao()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validar_perfil_checklist_da_operacao
ON public.checklists;

CREATE TRIGGER validar_perfil_checklist_da_operacao
BEFORE INSERT OR UPDATE OF checklist_perfil_id, veiculo_id, responsavel_id
ON public.checklists
FOR EACH ROW
EXECUTE FUNCTION public.validar_perfil_checklist_da_operacao();

-- Substitui a regra antiga baseada somente no enum de perfil. Usuarios
-- operacionais autorizados pela nova matriz podem criar o proprio checklist.
DROP POLICY IF EXISTS insert_checklists ON public.checklists;

CREATE POLICY insert_checklists
ON public.checklists
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_user_perfil() = 'admin'
    OR (
        responsavel_id = auth.uid()
        AND (
            public.usuario_tem_acesso_perfil_checklist(checklist_perfil_id)
            OR (
                checklist_perfil_id IS NULL
                AND public.get_user_perfil() IN ('frota', 'motorista')
            )
        )
    )
);

COMMIT;
