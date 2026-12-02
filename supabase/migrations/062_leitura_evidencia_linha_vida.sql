BEGIN;

-- A policy existente exige que o evento pai seja visível pela RLS.
-- A leitura precisa apenas dos campos usados para vincular e abrir a evidência.
GRANT SELECT (evento_id,storage_path,nome_original) ON public.eventos_vida_anexos TO authenticated;

COMMIT;
