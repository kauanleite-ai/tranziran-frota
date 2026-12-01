-- Auditoria mínima da criação de contas. Apenas o serviço administrativo grava/lê.
CREATE TABLE public.usuario_criacao_auditoria (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  setor_ids uuid[] NOT NULL,
  modulos_concedidos jsonb NOT NULL,
  CONSTRAINT usuario_criacao_setores_nao_vazios CHECK (cardinality(setor_ids) > 0),
  CONSTRAINT usuario_criacao_modulos_array CHECK (jsonb_typeof(modulos_concedidos) = 'array')
);

CREATE INDEX usuario_criacao_auditoria_criado_por_idx ON public.usuario_criacao_auditoria(criado_por);
ALTER TABLE public.usuario_criacao_auditoria ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.usuario_criacao_auditoria FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.usuario_criacao_auditoria TO service_role;
