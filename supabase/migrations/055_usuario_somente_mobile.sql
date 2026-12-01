ALTER TABLE public.usuarios_perfis
  ADD COLUMN IF NOT EXISTS somente_mobile boolean NOT NULL DEFAULT false;
