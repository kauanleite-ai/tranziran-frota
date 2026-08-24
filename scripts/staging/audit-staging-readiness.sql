-- Auditoria somente leitura do contrato oficial de staging 001-049.
-- Execute depois das migrations, com ON_ERROR_STOP habilitado.

\set ON_ERROR_STOP on

DO $staging_readiness_audit$
DECLARE
    v_count INTEGER;
    v_latest TEXT;
BEGIN
    SELECT COUNT(*), MAX(version)
    INTO v_count, v_latest
    FROM supabase_migrations.schema_migrations;

    IF v_count <> 49 OR v_latest <> '049' THEN
        RAISE EXCEPTION
            'Migration history divergente: count=%, latest=%',
            v_count,
            v_latest;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'checklists'
      AND column_name IN (
          'offline_operation_id',
          'offline_payload_hash',
          'offline_snapshot_version',
          'offline_snapshot_at',
          'offline_km_baseline',
          'offline_sync_status'
      );

    IF v_count <> 6 THEN
        RAISE EXCEPTION 'Colunas offline de checklists ausentes: %/6', v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_constraint
    WHERE conname IN (
        'checklists_offline_sync_status_check',
        'checklists_offline_identity_check'
    );

    IF v_count <> 2 THEN
        RAISE EXCEPTION 'Constraints de idempotencia ausentes: %/2', v_count;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'checklists_offline_operation_unique_idx'
    ) THEN
        RAISE EXCEPTION 'Indice unico da operacao offline ausente.';
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc
    WHERE oid IN (
        'public.estabelecer_base_rotinas_checklist_offline(uuid)'::REGPROCEDURE,
        'public.registrar_marco_checklist_continuo_offline(uuid)'::REGPROCEDURE,
        'public.confirmar_checklist_offline(uuid,uuid,text)'::REGPROCEDURE
    )
      AND prosecdef;

    IF v_count <> 3 THEN
        RAISE EXCEPTION 'RPCs SECURITY DEFINER offline ausentes: %/3', v_count;
    END IF;

    IF NOT (
        has_function_privilege(
            'authenticated',
            'public.estabelecer_base_rotinas_checklist_offline(uuid)',
            'EXECUTE'
        )
        AND has_function_privilege(
            'authenticated',
            'public.registrar_marco_checklist_continuo_offline(uuid)',
            'EXECUTE'
        )
        AND has_function_privilege(
            'authenticated',
            'public.confirmar_checklist_offline(uuid,uuid,text)',
            'EXECUTE'
        )
    ) THEN
        RAISE EXCEPTION 'Grants EXECUTE offline incompletos para authenticated.';
    END IF;

    IF has_table_privilege('authenticated', 'public.checklists', 'UPDATE') THEN
        RAISE EXCEPTION 'authenticated nao deve receber UPDATE amplo em checklists.';
    END IF;

    IF NOT (
        has_table_privilege('authenticated', 'public.checklists', 'SELECT')
        AND has_table_privilege('authenticated', 'public.checklists', 'INSERT')
    ) THEN
        RAISE EXCEPTION 'Grants minimos de checklists incompletos.';
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM storage.buckets
    WHERE id IN (
        'checklist-fotos',
        'auditoria-fotos',
        'ocorrencia-fotos',
        'assinaturas'
    )
      AND public = FALSE;

    IF v_count <> 4 THEN
        RAISE EXCEPTION 'Buckets privados obrigatorios ausentes: %/4', v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_class relation
    JOIN pg_namespace namespace
      ON namespace.oid = relation.relnamespace
    WHERE (namespace.nspname, relation.relname) IN (
        ('public', 'checklists'),
        ('public', 'checklist_respostas'),
        ('public', 'checklist_fotos'),
        ('storage', 'objects')
    )
      AND relation.relrowsecurity;

    IF v_count <> 4 THEN
        RAISE EXCEPTION 'RLS obrigatoria incompleta: %/4', v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_policies
    WHERE (schemaname, tablename) IN (
        ('public', 'checklists'),
        ('public', 'checklist_respostas'),
        ('public', 'checklist_fotos'),
        ('storage', 'objects')
    );

    IF v_count < 21 THEN
        RAISE EXCEPTION 'Policies operacionais incompletas: %/21', v_count;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgrelid = 'public.checklists'::REGCLASS
          AND tgname = 'set_updated_at_checklists'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'Trigger set_updated_at_checklists ausente.';
    END IF;
END;
$staging_readiness_audit$;

SELECT
    49 AS migrations,
    6 AS colunas_offline,
    2 AS constraints_idempotencia,
    3 AS rpcs_offline,
    4 AS buckets_privados,
    'PASS' AS auditoria_staging;
