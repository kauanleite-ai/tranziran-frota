BEGIN;

-- O pgcrypto local instala digest no schema extensions. As duas funcoes de
-- custodia que calculam fingerprints limitavam o search_path a public e,
-- portanto, nao conseguiam resolver extensions.digest(bytea, text).
ALTER FUNCTION public.abrir_ciclo_custodia(
    UUID,
    UUID,
    UUID,
    UUID,
    INTEGER,
    TEXT
)
SET search_path = public, extensions;

ALTER FUNCTION public.transferir_ciclo_custodia_comparativo(
    UUID,
    UUID,
    UUID,
    BOOLEAN,
    INTEGER,
    JSONB,
    TEXT
)
SET search_path = public, extensions;

COMMIT;
