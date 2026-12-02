\set ON_ERROR_STOP on
BEGIN READ ONLY;

DO $$
BEGIN
    IF NOT has_column_privilege('authenticated','public.eventos_vida_anexos','evento_id','SELECT')
       OR NOT has_column_privilege('authenticated','public.eventos_vida_anexos','storage_path','SELECT')
       OR NOT has_column_privilege('authenticated','public.eventos_vida_anexos','nome_original','SELECT')
       OR has_column_privilege('anon','public.eventos_vida_anexos','storage_path','SELECT') THEN
        RAISE EXCEPTION 'Leitura dos anexos da Linha de Vida diverge do escopo autorizado';
    END IF;
END
$$;

ROLLBACK;
