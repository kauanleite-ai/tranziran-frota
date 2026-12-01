\set ON_ERROR_STOP on

-- Apenas no Supabase local descartável. A fixture e qualquer marco são revertidos.
BEGIN;

DO $$
BEGIN
    IF (SELECT count(*) FROM auth.users) <> 3 OR EXISTS (
        SELECT 1 FROM auth.users WHERE email IS NULL OR email NOT IN (
            'qa-fluxo-coordenador@example.invalid',
            'qa-fluxo-manutencao@example.invalid',
            'qa-fluxo-borracharia@example.invalid'
        )
    ) THEN
        RAISE EXCEPTION 'Use somente as três contas fictícias deste roteiro.';
    END IF;
END
$$;

SELECT set_config('test.checklist_id', gen_random_uuid()::text, true);

INSERT INTO public.checklists (
    id, veiculo_id, template_version_id, checklist_perfil_id,
    tipo, status, km, responsavel_id, data_inicio, data_conclusao,
    offline_operation_id, offline_payload_hash, offline_km_baseline, offline_sync_status
)
SELECT current_setting('test.checklist_id')::uuid, v.id, t.versao_atual_id, p.id,
       'inicial', 'concluido', v.km_atual, u.id, now(), now(),
       gen_random_uuid(), repeat('a', 64), v.km_atual, 'PROCESSING'
FROM public.veiculos v
JOIN public.checklist_perfis p ON p.id = v.checklist_perfil_id AND p.codigo = 'cavalo'
JOIN public.checklist_templates t ON t.id = p.template_id AND t.codigo_registro = 'REG.047'
JOIN auth.users u ON u.email = 'qa-fluxo-coordenador@example.invalid'
WHERE v.placa = 'HML-CAV-001';

SELECT set_config('request.jwt.claim.sub', responsavel_id::text, true)
FROM public.checklists
WHERE id = current_setting('test.checklist_id')::uuid;
SET LOCAL ROLE authenticated;

DO $$
BEGIN
    IF public.estabelecer_base_rotinas_checklist_offline(
        current_setting('test.checklist_id')::uuid
    ) < 1 THEN
        RAISE EXCEPTION 'O coordenador deve estabelecer as rotinas do seu checklist inicial offline.';
    END IF;
END
$$;
ROLLBACK;
