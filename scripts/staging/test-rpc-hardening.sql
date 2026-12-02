-- Teste transacional local do hardening RPC da migration 050.
-- Cria somente fixtures ficticias e executa ROLLBACK ao final.

\set ON_ERROR_STOP on

BEGIN;

CREATE FUNCTION pg_temp.assert_role_call(
    p_role NAME,
    p_user_id UUID,
    p_sql TEXT,
    p_expect_denied BOOLEAN,
    p_label TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $function$
DECLARE
    v_sqlstate TEXT;
    v_message TEXT;
BEGIN
    PERFORM set_config(
        'request.jwt.claim.sub',
        COALESCE(p_user_id::TEXT, ''),
        TRUE
    );

    EXECUTE format('SET LOCAL ROLE %I', p_role);

    BEGIN
        EXECUTE p_sql;
    EXCEPTION
        WHEN OTHERS THEN
            GET STACKED DIAGNOSTICS
                v_sqlstate = RETURNED_SQLSTATE,
                v_message = MESSAGE_TEXT;
    END;

    EXECUTE 'RESET ROLE';

    IF p_expect_denied THEN
        IF v_sqlstate IS DISTINCT FROM '42501' THEN
            RAISE EXCEPTION
                'Teste % deveria negar com 42501; recebeu %: %',
                p_label,
                COALESCE(v_sqlstate, 'SUCESSO'),
                COALESCE(v_message, 'sem erro');
        END IF;
    ELSIF v_sqlstate IS NOT NULL THEN
        RAISE EXCEPTION
            'Teste % deveria funcionar; recebeu %: %',
            p_label,
            v_sqlstate,
            v_message;
    END IF;
END;
$function$;

INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    raw_app_meta_data,
    raw_user_meta_data,
    email_confirmed_at,
    created_at,
    updated_at
)
VALUES
    (
        '00000000-0000-0000-0000-000000000000',
        '05000000-0000-4000-8000-000000000001',
        'authenticated',
        'authenticated',
        'admin.rpc050@example.invalid',
        '{"provider":"email","providers":["email"]}'::JSONB,
        '{"nome":"Admin RPC 050","perfil":"admin"}'::JSONB,
        NOW(),
        NOW(),
        NOW()
    ),
    (
        '00000000-0000-0000-0000-000000000000',
        '05000000-0000-4000-8000-000000000002',
        'authenticated',
        'authenticated',
        'diretoria.rpc050@example.invalid',
        '{"provider":"email","providers":["email"]}'::JSONB,
        '{"nome":"Diretoria sem modulo RPC 050","perfil":"diretoria"}'::JSONB,
        NOW(),
        NOW(),
        NOW()
    );

INSERT INTO public.veiculos (
    id,
    placa,
    codigo_frota,
    empresa_id,
    unidade_id,
    tipo,
    status,
    km_atual
)
VALUES (
    '05000000-0000-4000-8000-000000000010',
    'RPC-050',
    'RPC050',
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000002',
    'cavalo',
    'ativo',
    1000
);

-- O caminho administrativo chama sincronizar_rotinas_veiculo internamente.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    format(
        'SELECT public.atribuir_perfil_checklist_veiculo(%L::uuid, %L::uuid, %L)',
        '05000000-0000-4000-8000-000000000010',
        (SELECT id FROM public.checklist_perfis WHERE codigo = 'cavalo'),
        'Smoke interno da migration 050'
    ),
    FALSE,
    'sincronizar_rotinas_veiculo via atribuir_perfil_checklist_veiculo'
);

DO $assert_rotinas$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.rotinas_veiculo
        WHERE veiculo_id = '05000000-0000-4000-8000-000000000010'
    ) THEN
        RAISE EXCEPTION 'Sincronizacao interna nao criou rotinas para o veiculo.';
    END IF;
END;
$assert_rotinas$;

INSERT INTO public.checklists (
    id,
    veiculo_id,
    template_version_id,
    tipo,
    status,
    km,
    responsavel_id,
    checklist_perfil_id
)
SELECT
    '05000000-0000-4000-8000-000000000020',
    '05000000-0000-4000-8000-000000000010',
    versao.id,
    'inicial',
    'em_andamento',
    1000,
    '05000000-0000-4000-8000-000000000001',
    perfil.id
FROM public.checklist_perfis perfil
JOIN LATERAL (
    SELECT id
    FROM public.checklist_template_versions
    WHERE template_id = perfil.template_id
      AND publicado = TRUE
    ORDER BY versao DESC
    LIMIT 1
) versao ON TRUE
WHERE perfil.codigo = 'cavalo';

INSERT INTO public.checklists (
    id,
    veiculo_id,
    template_version_id,
    tipo,
    status,
    km,
    responsavel_id,
    checklist_perfil_id,
    data_conclusao,
    offline_operation_id,
    offline_payload_hash,
    offline_snapshot_version,
    offline_snapshot_at,
    offline_km_baseline,
    offline_sync_status
)
SELECT
    '05000000-0000-4000-8000-000000000021',
    '05000000-0000-4000-8000-000000000010',
    versao.id,
    'periodico',
    'concluido',
    1000,
    '05000000-0000-4000-8000-000000000001',
    perfil.id,
    NOW(),
    '05000000-0000-4000-8000-000000000030',
    repeat('a', 64),
    '1',
    NOW(),
    1000,
    'PROCESSING'
FROM public.checklist_perfis perfil
JOIN LATERAL (
    SELECT id
    FROM public.checklist_template_versions
    WHERE template_id = perfil.template_id
      AND publicado = TRUE
    ORDER BY versao DESC
    LIMIT 1
) versao ON TRUE
WHERE perfil.codigo = 'cavalo';

-- Chamadas anon reais: todas as seis prioritarias devem falhar por EXECUTE.
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT * FROM public.listar_pendencias_ativas_checklist(''05000000-0000-4000-8000-000000000010''::uuid)',
    TRUE,
    'anon listar_pendencias_ativas_checklist'
);
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT * FROM public.listar_fotos_base_faltantes(''05000000-0000-4000-8000-000000000020''::uuid)',
    TRUE,
    'anon listar_fotos_base_faltantes'
);
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT public.sincronizar_rotinas_veiculo(''05000000-0000-4000-8000-000000000010''::uuid, now(), 1000)',
    TRUE,
    'anon sincronizar_rotinas_veiculo'
);
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT public.recalcular_rotina_veiculo((SELECT id FROM public.rotinas_veiculo WHERE veiculo_id = ''05000000-0000-4000-8000-000000000010''::uuid LIMIT 1))',
    TRUE,
    'anon recalcular_rotina_veiculo'
);
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT public.recalcular_status_operacional_veiculo(''05000000-0000-4000-8000-000000000010''::uuid)',
    TRUE,
    'anon recalcular_status_operacional_veiculo'
);
SELECT pg_temp.assert_role_call(
    'anon', NULL,
    'SELECT public.registrar_pendencias_herdadas_checklist(''05000000-0000-4000-8000-000000000020''::uuid)',
    TRUE,
    'anon registrar_pendencias_herdadas_checklist'
);

-- As tres RPCs publicas necessarias continuam funcionando para admin autenticado.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT * FROM public.listar_pendencias_ativas_checklist(''05000000-0000-4000-8000-000000000010''::uuid)',
    FALSE,
    'authenticated listar_pendencias_ativas_checklist'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT * FROM public.listar_fotos_base_faltantes(''05000000-0000-4000-8000-000000000020''::uuid)',
    FALSE,
    'authenticated listar_fotos_base_faltantes'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.recalcular_rotina_veiculo((SELECT id FROM public.rotinas_veiculo WHERE veiculo_id = ''05000000-0000-4000-8000-000000000010''::uuid LIMIT 1))',
    FALSE,
    'authenticated recalcular_rotina_veiculo'
);

-- Um usuario ativo sem modulo nao pode recalcular uma rotina arbitraria.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000002',
    'SELECT public.recalcular_rotina_veiculo((SELECT id FROM public.rotinas_veiculo WHERE veiculo_id = ''05000000-0000-4000-8000-000000000010''::uuid LIMIT 1))',
    TRUE,
    'authenticated sem modulo recalcular_rotina_veiculo'
);

-- Helpers internos/legados prioritarios nao sao RPCs diretas de authenticated.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.sincronizar_rotinas_veiculo(''05000000-0000-4000-8000-000000000010''::uuid, now(), 1000)',
    TRUE,
    'authenticated direto sincronizar_rotinas_veiculo'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.recalcular_status_operacional_veiculo(''05000000-0000-4000-8000-000000000010''::uuid)',
    TRUE,
    'authenticated direto recalcular_status_operacional_veiculo'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.registrar_pendencias_herdadas_checklist(''05000000-0000-4000-8000-000000000020''::uuid)',
    TRUE,
    'authenticated direto registrar_pendencias_herdadas_checklist'
);

-- Desde 058, o roteamento exige checklist concluído, inclusive para administradores.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT * FROM public.processar_roteamento_checklist(''05000000-0000-4000-8000-000000000020''::uuid)',
    TRUE,
    'checklist em andamento nao pode ser roteado'
);
UPDATE public.checklists SET status = 'concluido', data_conclusao = now()
WHERE id = '05000000-0000-4000-8000-000000000020';

-- Roteamento vazio exercita snapshot de pendencias e recalc de status internos.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT * FROM public.processar_roteamento_checklist(''05000000-0000-4000-8000-000000000020''::uuid)',
    FALSE,
    'checklist snapshot pendencias e status interno'
);

-- O trigger de veiculo tambem chama o recalc de status sem grant direto.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'UPDATE public.veiculos SET checklist_base_concluido = TRUE WHERE id = ''05000000-0000-4000-8000-000000000010''::uuid',
    FALSE,
    'trigger recalcular_status_operacional_veiculo'
);

-- Confirmacao offline e replay com a mesma identidade sao idempotentes.
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.registrar_marco_checklist_continuo_offline(''05000000-0000-4000-8000-000000000021''::uuid)',
    FALSE,
    'marco continuo offline com helpers internos privados'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.confirmar_checklist_offline(''05000000-0000-4000-8000-000000000021''::uuid, ''05000000-0000-4000-8000-000000000030''::uuid, repeat(''a'', 64))',
    FALSE,
    'confirmacao offline'
);
SELECT pg_temp.assert_role_call(
    'authenticated',
    '05000000-0000-4000-8000-000000000001',
    'SELECT public.confirmar_checklist_offline(''05000000-0000-4000-8000-000000000021''::uuid, ''05000000-0000-4000-8000-000000000030''::uuid, repeat(''a'', 64))',
    FALSE,
    'replay confirmacao offline'
);

ROLLBACK;

SELECT
    6 AS rpc_prioritarias_anon_negadas,
    3 AS rpc_authenticated_positivas,
    3 AS helpers_internos_authenticated_negados,
    1 AS authenticated_sem_modulo_negado,
    1 AS marco_offline_integrado,
    'PASS' AS rpc_hardening_smoke;
