-- Auditoria somente leitura do contrato oficial de staging 001-050.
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

    IF v_count <> 50 OR v_latest <> '050' THEN
        RAISE EXCEPTION
            'Migration history divergente: count=%, latest=%',
            v_count,
            v_latest;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND function_record.prosecdef
      AND has_function_privilege(
          'anon',
          function_record.oid,
          'EXECUTE'
      );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'SECURITY DEFINER executavel por anon: %',
            v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND has_function_privilege(
          'anon',
          function_record.oid,
          'EXECUTE'
      );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'Function public executavel por anon: %',
            v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    CROSS JOIN LATERAL aclexplode(
        COALESCE(
            function_record.proacl,
            acldefault('f', function_record.proowner)
        )
    ) function_acl
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND function_acl.grantee = 0
      AND function_acl.privilege_type = 'EXECUTE';

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'Function public com EXECUTE para PUBLIC: %',
            v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND has_function_privilege(
          'service_role',
          function_record.oid,
          'EXECUTE'
      );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'Function public executavel por service_role sem necessidade mapeada: %',
            v_count;
    END IF;

    WITH expected_authenticated(function_oid) AS (
        VALUES
            ('public.abrir_ciclo_custodia(uuid,uuid,uuid,uuid,integer,text)'::REGPROCEDURE),
            ('public.associar_foto_base_checklist(uuid,uuid,uuid)'::REGPROCEDURE),
            ('public.atribuir_perfil_checklist_veiculo(uuid,uuid,text)'::REGPROCEDURE),
            ('public.carregar_avarias_visuais_checklist(uuid)'::REGPROCEDURE),
            ('public.carregar_documentos_checklist(uuid,uuid,uuid[])'::REGPROCEDURE),
            ('public.carregar_fila_operacional_modulo(text)'::REGPROCEDURE),
            ('public.configurar_plano_revisao_cavalo(uuid,uuid,integer)'::REGPROCEDURE),
            ('public.confirmar_checklist_offline(uuid,uuid,text)'::REGPROCEDURE),
            ('public.criar_os_manutencao_v2(uuid,text,text,uuid,uuid,text,integer,timestamptz,timestamptz,uuid,text,boolean,jsonb)'::REGPROCEDURE),
            ('public.diagnosticar_configuracao_perfis_checklist()'::REGPROCEDURE),
            ('public.encerrar_ciclo_custodia(uuid,integer,boolean,text)'::REGPROCEDURE),
            ('public.estabelecer_base_rotinas_checklist(uuid)'::REGPROCEDURE),
            ('public.estabelecer_base_rotinas_checklist_offline(uuid)'::REGPROCEDURE),
            ('public.listar_custodias_abertas_retorno()'::REGPROCEDURE),
            ('public.listar_fotos_base_faltantes(uuid)'::REGPROCEDURE),
            ('public.listar_pendencias_ativas_checklist(uuid)'::REGPROCEDURE),
            ('public.preparar_retorno_custodia(uuid)'::REGPROCEDURE),
            ('public.preparar_transferencia_custodia(uuid)'::REGPROCEDURE),
            ('public.processar_roteamento_checklist(uuid)'::REGPROCEDURE),
            ('public.recalcular_rotina_veiculo(uuid)'::REGPROCEDURE),
            ('public.registrar_acompanhamento_frota_os(uuid,text)'::REGPROCEDURE),
            ('public.registrar_avarias_visuais_checklist(uuid,boolean,jsonb)'::REGPROCEDURE),
            ('public.registrar_execucao_rotina(uuid,integer,text,jsonb)'::REGPROCEDURE),
            ('public.registrar_marco_checklist_continuo(uuid)'::REGPROCEDURE),
            ('public.registrar_marco_checklist_continuo_offline(uuid)'::REGPROCEDURE),
            ('public.registrar_marco_revisao_cavalo(uuid,integer)'::REGPROCEDURE),
            ('public.registrar_retorno_custodia(uuid,integer,boolean,jsonb,text)'::REGPROCEDURE),
            ('public.registrar_snapshot_documental_checklist(uuid)'::REGPROCEDURE),
            ('public.registrar_tratativa_os(uuid,text,text,text)'::REGPROCEDURE),
            ('public.remover_checklist_rollback(uuid)'::REGPROCEDURE),
            ('public.solicitar_validacao_pendencia_checklist(uuid,text)'::REGPROCEDURE),
            ('public.transferir_ciclo_custodia(uuid,uuid,uuid,boolean,integer,text)'::REGPROCEDURE),
            ('public.transferir_ciclo_custodia_comparativo(uuid,uuid,uuid,boolean,integer,jsonb,text)'::REGPROCEDURE),
            ('public.usuario_pode_modulo_codigo(text,text)'::REGPROCEDURE),
            ('public.get_user_perfil()'::REGPROCEDURE),
            ('public.is_admin_or_frota()'::REGPROCEDURE),
            ('public.usuario_pode_catalogo_manutencao(text)'::REGPROCEDURE),
            ('public.usuario_pode_modulo_id(uuid,text)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_codigo(text,text)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_id(uuid)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_id(uuid,text)'::REGPROCEDURE),
            ('public.usuario_tem_setor(uuid)'::REGPROCEDURE)
    )
    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND has_function_privilege(
          'authenticated',
          function_record.oid,
          'EXECUTE'
      )
      AND NOT EXISTS (
          SELECT 1
          FROM expected_authenticated expected
          WHERE expected.function_oid = function_record.oid
      );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'Grant authenticated fora da allowlist: %',
            v_count;
    END IF;

    WITH expected_authenticated(function_oid) AS (
        VALUES
            ('public.abrir_ciclo_custodia(uuid,uuid,uuid,uuid,integer,text)'::REGPROCEDURE),
            ('public.associar_foto_base_checklist(uuid,uuid,uuid)'::REGPROCEDURE),
            ('public.atribuir_perfil_checklist_veiculo(uuid,uuid,text)'::REGPROCEDURE),
            ('public.carregar_avarias_visuais_checklist(uuid)'::REGPROCEDURE),
            ('public.carregar_documentos_checklist(uuid,uuid,uuid[])'::REGPROCEDURE),
            ('public.carregar_fila_operacional_modulo(text)'::REGPROCEDURE),
            ('public.configurar_plano_revisao_cavalo(uuid,uuid,integer)'::REGPROCEDURE),
            ('public.confirmar_checklist_offline(uuid,uuid,text)'::REGPROCEDURE),
            ('public.criar_os_manutencao_v2(uuid,text,text,uuid,uuid,text,integer,timestamptz,timestamptz,uuid,text,boolean,jsonb)'::REGPROCEDURE),
            ('public.diagnosticar_configuracao_perfis_checklist()'::REGPROCEDURE),
            ('public.encerrar_ciclo_custodia(uuid,integer,boolean,text)'::REGPROCEDURE),
            ('public.estabelecer_base_rotinas_checklist(uuid)'::REGPROCEDURE),
            ('public.estabelecer_base_rotinas_checklist_offline(uuid)'::REGPROCEDURE),
            ('public.listar_custodias_abertas_retorno()'::REGPROCEDURE),
            ('public.listar_fotos_base_faltantes(uuid)'::REGPROCEDURE),
            ('public.listar_pendencias_ativas_checklist(uuid)'::REGPROCEDURE),
            ('public.preparar_retorno_custodia(uuid)'::REGPROCEDURE),
            ('public.preparar_transferencia_custodia(uuid)'::REGPROCEDURE),
            ('public.processar_roteamento_checklist(uuid)'::REGPROCEDURE),
            ('public.recalcular_rotina_veiculo(uuid)'::REGPROCEDURE),
            ('public.registrar_acompanhamento_frota_os(uuid,text)'::REGPROCEDURE),
            ('public.registrar_avarias_visuais_checklist(uuid,boolean,jsonb)'::REGPROCEDURE),
            ('public.registrar_execucao_rotina(uuid,integer,text,jsonb)'::REGPROCEDURE),
            ('public.registrar_marco_checklist_continuo(uuid)'::REGPROCEDURE),
            ('public.registrar_marco_checklist_continuo_offline(uuid)'::REGPROCEDURE),
            ('public.registrar_marco_revisao_cavalo(uuid,integer)'::REGPROCEDURE),
            ('public.registrar_retorno_custodia(uuid,integer,boolean,jsonb,text)'::REGPROCEDURE),
            ('public.registrar_snapshot_documental_checklist(uuid)'::REGPROCEDURE),
            ('public.registrar_tratativa_os(uuid,text,text,text)'::REGPROCEDURE),
            ('public.remover_checklist_rollback(uuid)'::REGPROCEDURE),
            ('public.solicitar_validacao_pendencia_checklist(uuid,text)'::REGPROCEDURE),
            ('public.transferir_ciclo_custodia(uuid,uuid,uuid,boolean,integer,text)'::REGPROCEDURE),
            ('public.transferir_ciclo_custodia_comparativo(uuid,uuid,uuid,boolean,integer,jsonb,text)'::REGPROCEDURE),
            ('public.usuario_pode_modulo_codigo(text,text)'::REGPROCEDURE),
            ('public.get_user_perfil()'::REGPROCEDURE),
            ('public.is_admin_or_frota()'::REGPROCEDURE),
            ('public.usuario_pode_catalogo_manutencao(text)'::REGPROCEDURE),
            ('public.usuario_pode_modulo_id(uuid,text)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_codigo(text,text)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_id(uuid)'::REGPROCEDURE),
            ('public.usuario_tem_modulo_id(uuid,text)'::REGPROCEDURE),
            ('public.usuario_tem_setor(uuid)'::REGPROCEDURE)
    )
    SELECT COUNT(*)
    INTO v_count
    FROM expected_authenticated expected
    WHERE NOT has_function_privilege(
        'authenticated',
        expected.function_oid,
        'EXECUTE'
    );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'Grant authenticated ausente na allowlist: %',
            v_count;
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM pg_proc function_record
    WHERE function_record.pronamespace = 'public'::REGNAMESPACE
      AND function_record.prosecdef
      AND NOT EXISTS (
          SELECT 1
          FROM unnest(
              COALESCE(function_record.proconfig, ARRAY[]::TEXT[])
          ) setting
          WHERE setting LIKE 'search_path=%'
      );

    IF v_count <> 0 THEN
        RAISE EXCEPTION
            'SECURITY DEFINER sem search_path explicito: %',
            v_count;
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
    50 AS migrations,
    6 AS colunas_offline,
    2 AS constraints_idempotencia,
    3 AS rpcs_offline,
    4 AS buckets_privados,
    0 AS security_definer_anon,
    0 AS execute_public,
    'PASS' AS auditoria_staging;
