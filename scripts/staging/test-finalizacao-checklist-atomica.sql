\set ON_ERROR_STOP on

-- Execute no Supabase local com as contas do roteiro. Todas as escritas são revertidas.
BEGIN;
DO $$
DECLARE
    ator uuid;
    veiculo public.veiculos%ROWTYPE;
    modelo uuid;
    tentativa uuid := gen_random_uuid();
    dados jsonb;
BEGIN
    SELECT id INTO STRICT ator FROM auth.users
    WHERE email = 'qa-fluxo-coordenador@example.invalid';
    SELECT * INTO STRICT veiculo FROM public.veiculos WHERE placa = 'HML-CAV-001';
    SELECT t.versao_atual_id INTO STRICT modelo
    FROM public.checklist_perfis p JOIN public.checklist_templates t ON t.id = p.template_id
    WHERE p.id = veiculo.checklist_perfil_id;
    dados := jsonb_build_object('checklist', jsonb_build_object(
        'id', tentativa, 'veiculo_id', veiculo.id, 'checklist_perfil_id', veiculo.checklist_perfil_id,
        'template_version_id', modelo, 'tipo', 'operacional', 'km', veiculo.km_atual
    ), 'respostas', jsonb_build_array(jsonb_build_object('item_id', gen_random_uuid(), 'resposta', 'ok')));
    BEGIN
        PERFORM public.persistir_finalizacao_checklist(ator, repeat('a', 64), dados);
        RAISE EXCEPTION 'Resposta inexistente não poderia ser gravada.';
    EXCEPTION WHEN foreign_key_violation OR check_violation THEN
        NULL;
    END;
    IF EXISTS (SELECT 1 FROM public.checklists WHERE id = tentativa) OR EXISTS (
        SELECT 1 FROM public.ordem_trabalho_historico WHERE metadata->>'checklist_id' = tentativa::text
    ) THEN
        RAISE EXCEPTION 'Erro de finalização deixou efeitos da transação.';
    END IF;
END
$$;
ROLLBACK;
