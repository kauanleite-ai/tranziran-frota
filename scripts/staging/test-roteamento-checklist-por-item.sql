\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
    ator uuid;
    veh uuid;
    resposta_veiculo public.veiculos%ROWTYPE;
    modelo uuid;
    contexto uuid;
    c1 uuid := gen_random_uuid();
    c2 uuid := gen_random_uuid();
    c3 uuid := gen_random_uuid();
    cabe jsonb;
    respostas jsonb;
    pneu_item uuid;
    tanque_item uuid;
    tanque_defeito uuid;
    alvo_abastecimento uuid;
    setor_abastecimento uuid;
    destinos text[];
BEGIN
    SELECT id INTO STRICT ator FROM auth.users
    WHERE email = 'qa-fluxo-coordenador@example.invalid';
    SELECT * INTO STRICT resposta_veiculo FROM public.veiculos WHERE placa = 'HML-CAV-001';
    SELECT t.versao_atual_id INTO STRICT modelo
    FROM public.checklist_perfis p JOIN public.checklist_templates t ON t.id = p.template_id
    WHERE p.id = resposta_veiculo.checklist_perfil_id;
    SELECT contexto_id INTO contexto FROM public.checklists
    WHERE veiculo_id = resposta_veiculo.id AND contexto_id IS NOT NULL LIMIT 1;
    INSERT INTO public.veiculos (placa, codigo_frota, empresa_id, unidade_id, tipo, status, km_atual, checklist_perfil_id)
    VALUES ('QA057OS', 'QA057OS', resposta_veiculo.empresa_id, resposta_veiculo.unidade_id,
        resposta_veiculo.tipo, 'ativo', 2000, resposta_veiculo.checklist_perfil_id) RETURNING id INTO veh;

    cabe := jsonb_build_object('veiculo_id', veh, 'checklist_perfil_id', resposta_veiculo.checklist_perfil_id,
        'template_version_id', modelo, 'contexto_id', contexto, 'tipo', 'operacional', 'km', 2001);
    WITH itens AS (
        SELECT i.id, i.nome, (array_agg(d.defeito_id ORDER BY d.ordem, d.id))[1] defeito
        FROM public.checklist_items i
        JOIN public.checklist_categorias c ON c.id = i.categoria_id AND c.template_version_id = modelo
        JOIN public.checklist_item_defeitos d ON d.item_id = i.id AND d.ativo
        WHERE i.nome IN ('Painel', 'Bancos', 'Pneus')
        GROUP BY i.id,i.nome
    )
    SELECT jsonb_agg(jsonb_build_object('item_id', id, 'resposta', 'nao_ok', 'defeito_ids', jsonb_build_array(defeito),
        'pneus', CASE WHEN nome = 'Pneus' THEN jsonb_build_array(jsonb_build_object(
            'defeito_id', defeito, 'lado', 'E', 'eixo', 1, 'posicao', 'externo', 'ordem', 1
        )) ELSE '[]'::jsonb END))
    INTO respostas FROM itens;
    IF jsonb_array_length(respostas) IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'Fixtures dos três itens ausentes.'; END IF;

    PERFORM public.persistir_finalizacao_checklist(ator, repeat('1',64), jsonb_build_object(
        'checklist', cabe || jsonb_build_object('id', c1), 'respostas', respostas));
    SELECT array_agg(m.codigo ORDER BY m.codigo) INTO destinos
    FROM public.ordens_trabalho o JOIN public.modulos m ON m.id=o.modulo_id
    WHERE o.checklist_id=c1;
    IF destinos IS DISTINCT FROM ARRAY['borracharia','manutencao_cavalos','manutencao_cavalos'] THEN
        RAISE EXCEPTION 'Esperadas três OS por item. Destinos observados: %', destinos;
    END IF;
    IF (SELECT count(DISTINCT item_id) FROM public.ordens_trabalho WHERE checklist_id=c1 AND veiculo_id=veh) <> 3 THEN
        RAISE EXCEPTION 'As OS devem guardar placa, checklist e item de origem.';
    END IF;

    PERFORM public.persistir_finalizacao_checklist(ator, repeat('1',64), jsonb_build_object(
        'checklist', cabe || jsonb_build_object('id', c1), 'respostas', respostas));
    PERFORM public.persistir_finalizacao_checklist(ator, repeat('2',64), jsonb_build_object(
        'checklist', cabe || jsonb_build_object('id', c2, 'km', 2002), 'respostas', respostas));
    IF (SELECT count(*) FROM public.checklists WHERE veiculo_id=veh) <> 2
       OR (SELECT count(*) FROM public.ordens_trabalho WHERE veiculo_id=veh) <> 3 THEN
        RAISE EXCEPTION 'Uma nova inspeção deve ser registrada sem duplicar pendências abertas.';
    END IF;

    SELECT i.id, d.defeito_id INTO STRICT tanque_item, tanque_defeito
    FROM public.checklist_items i
    JOIN public.checklist_categorias c ON c.id=i.categoria_id AND c.template_version_id=modelo
    JOIN public.checklist_item_defeitos d ON d.item_id=i.id AND d.ativo
    WHERE i.nome='Tanque - lado direito' ORDER BY d.ordem,d.id LIMIT 1;
    SELECT id,setor_id INTO STRICT alvo_abastecimento,setor_abastecimento
    FROM public.modulos WHERE codigo='abastecimento' AND ativo;
    UPDATE public.regras_roteamento SET modulo_id=alvo_abastecimento,setor_id=setor_abastecimento
    WHERE item_id=tanque_item AND ativo AND gerar_ordem AND resposta_gatilho='nao_ok';
    IF NOT FOUND THEN RAISE EXCEPTION 'Fixture de roteamento para Abastecimento não pôde ser aplicada.'; END IF;
    PERFORM public.persistir_finalizacao_checklist(ator, repeat('3',64), jsonb_build_object(
        'checklist', cabe || jsonb_build_object('id', c3, 'km', 2003),
        'respostas', jsonb_build_array(jsonb_build_object('item_id',tanque_item,
            'resposta','nao_ok','defeito_ids',jsonb_build_array(tanque_defeito)))));
    IF (SELECT count(*) FROM public.ordens_trabalho WHERE checklist_id=c3 AND veiculo_id=veh
        AND item_id=tanque_item AND modulo_id=alvo_abastecimento AND setor_id=setor_abastecimento) <> 1 THEN
        RAISE EXCEPTION 'Um item explicitamente mapeado deve criar uma OS de Abastecimento.';
    END IF;
END
$$;
ROLLBACK;
