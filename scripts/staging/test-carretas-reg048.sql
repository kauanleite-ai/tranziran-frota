\set ON_ERROR_STOP on
BEGIN READ ONLY;

DO $$
DECLARE
    itens_fisicos integer;
    documentos integer;
    tanques integer;
BEGIN
    WITH configuracao AS (
        SELECT i.id, i.nome,
            count(r.id) AS regras,
            count(r.id) FILTER (WHERE m.codigo='manutencao_carretas' AND m.setor_id=r.setor_id) AS regras_carretas,
            EXISTS (
                SELECT FROM public.checklist_item_defeitos l
                JOIN public.manutencao_defeitos d ON d.id=l.defeito_id AND d.ativo
                WHERE l.item_id=i.id AND l.ativo
            ) AS defeito_ativo
        FROM public.checklist_templates t
        JOIN public.checklist_categorias c ON c.template_version_id=t.versao_atual_id AND c.ativo
        JOIN public.checklist_items i ON i.categoria_id=c.id AND i.ativo
        LEFT JOIN public.regras_roteamento r ON r.item_id=i.id AND r.ativo AND r.gerar_ordem AND r.resposta_gatilho='nao_ok'
        LEFT JOIN public.modulos m ON m.id=r.modulo_id AND m.ativo
        WHERE t.codigo_registro='REG.048' AND t.ativo
        GROUP BY i.id
    )
    SELECT count(*) FILTER (WHERE regras=1 AND regras_carretas=1 AND defeito_ativo
            AND nome NOT IN ('Documento','Laudo de Vistoria','Permissão do Porto')),
           count(*) FILTER (WHERE regras=0 AND nome IN ('Documento','Laudo de Vistoria','Permissão do Porto'))
    INTO itens_fisicos,documentos FROM configuracao;
    IF itens_fisicos<>32 OR documentos<>3 THEN
        RAISE EXCEPTION 'Esperados 32 itens físicos com rota única e três itens documentais sem OS';
    END IF;

    SELECT count(*) INTO tanques FROM public.checklist_templates t
    JOIN public.checklist_categorias c ON c.template_version_id=t.versao_atual_id AND c.ativo
    JOIN public.checklist_items i ON i.categoria_id=c.id AND i.ativo
    JOIN public.regras_roteamento r ON r.item_id=i.id AND r.ativo AND r.gerar_ordem AND r.resposta_gatilho='nao_ok'
    JOIN public.modulos m ON m.id=r.modulo_id AND m.codigo='manutencao_cavalos'
    WHERE t.codigo_registro='REG.047' AND t.ativo
      AND i.nome IN ('Tanque - lado esquerdo','Tanque - lado direito','Tanque / sistema ARLA');
    IF tanques<>3 THEN
        RAISE EXCEPTION 'Tanques ou ARLA não estão em Manutenção de Cavalos';
    END IF;

    IF has_function_privilege('anon','public.priorizar_os_carretas(uuid,text)','EXECUTE')
       OR NOT has_function_privilege('authenticated','public.priorizar_os_carretas(uuid,text)','EXECUTE') THEN
        RAISE EXCEPTION 'Grants de priorização divergentes';
    END IF;
END
$$;

ROLLBACK;
