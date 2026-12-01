\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
    ator uuid;
    outro_setor uuid;
    original public.ordens_trabalho%ROWTYPE;
    ordem uuid;
    caminho text;
    tratativas integer;
    vida integer;
    anexos integer;
BEGIN
    SELECT id INTO STRICT ator FROM auth.users WHERE email = 'qa-fluxo-borracharia@example.invalid';
    SELECT o.* INTO STRICT original FROM public.ordens_trabalho o
    JOIN public.modulos m ON m.id=o.modulo_id
    JOIN public.veiculos v ON v.id=o.veiculo_id
    WHERE m.codigo='borracharia' AND v.placa='HML-CAV-001'
    ORDER BY o.numero LIMIT 1;
    INSERT INTO public.ordens_trabalho(veiculo_id,setor_id,modulo_id,titulo,aberta_por)
    VALUES(original.veiculo_id,original.setor_id,original.modulo_id,'OS fictícia de regressão',ator)
    RETURNING id INTO ordem;
    caminho := ator::text || '/' || ordem::text || '/' || gen_random_uuid()::text || '.png';
    PERFORM set_config('request.jwt.claim.sub', ator::text, true);

    BEGIN
        PERFORM public.registrar_tratativa_os(ordem,'concluida','Tentativa de pular etapa','Informação de teste');
        RAISE EXCEPTION 'A OS aberta aceitou concluir sem resolução e sem evidência.';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    PERFORM public.registrar_tratativa_os(ordem,'em_execucao','Tratativa iniciada',NULL);
    BEGIN
        PERFORM public.registrar_tratativa_os(ordem,'resolvida','Tentativa sem anexo','Informação de teste');
        RAISE EXCEPTION 'A OS aceitou resolução sem evidência.';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO storage.objects (bucket_id, name, owner_id, metadata)
    VALUES ('os-evidencias', caminho, ator::text, jsonb_build_object('mimetype','image/png','size',256));
    PERFORM public.registrar_tratativa_os(ordem,'resolvida','Evidência fictícia anexada','Reparo validado',caminho);
    PERFORM public.registrar_tratativa_os(ordem,'concluida','Conclusão confirmada',NULL);

    SELECT count(*) INTO tratativas FROM public.ordem_trabalho_historico
    WHERE ordem_id=ordem AND usuario_id=ator AND status_anterior IS NOT NULL;
    SELECT count(*) INTO vida FROM public.eventos_vida WHERE origem_id=ordem
    AND origem_tipo='ordem_servico' AND usuario_id=ator AND tipo_evento<>'ordem_servico_aberta';
    SELECT count(*) INTO anexos FROM public.eventos_vida_anexos a JOIN public.eventos_vida e ON e.id=a.evento_id
    WHERE e.origem_id=ordem AND a.storage_path=caminho AND e.usuario_id=ator AND e.data_evento IS NOT NULL;
    IF (tratativas,vida,anexos) IS DISTINCT FROM (3,3,1) THEN
        RAISE EXCEPTION 'Esperados 3 históricos, 3 eventos e 1 anexo. Obtidos %, %, %.',tratativas,vida,anexos;
    END IF;
    IF NOT EXISTS (SELECT FROM public.ordens_trabalho WHERE id=ordem AND status='concluida'
        AND concluida_por=ator AND data_conclusao IS NOT NULL AND observacao_final='Reparo validado') THEN
        RAISE EXCEPTION 'Conclusão deve preservar evidência, autor, hora e solução.';
    END IF;
    SET LOCAL ROLE authenticated;
    IF NOT EXISTS (SELECT FROM storage.objects WHERE bucket_id='os-evidencias' AND name=caminho) THEN
        RAISE EXCEPTION 'Gestor não consegue ler a evidência de resolução da própria OS.';
    END IF;
    RESET ROLE;
    SELECT id INTO STRICT outro_setor FROM auth.users WHERE email='qa-fluxo-manutencao@example.invalid';
    PERFORM set_config('request.jwt.claim.sub', outro_setor::text, true);
    SET LOCAL ROLE authenticated;
    IF EXISTS (SELECT FROM storage.objects WHERE bucket_id='os-evidencias' AND name=caminho) THEN
        RAISE EXCEPTION 'Gestor leu evidência de resolução de uma OS de outro setor.';
    END IF;
    RESET ROLE;
END
$$;
ROLLBACK;
