\set ON_ERROR_STOP on
BEGIN READ ONLY;

DO $$
DECLARE
    divergencia text;
BEGIN
    WITH catalogo AS (
        SELECT t.codigo_registro,i.id,i.nome,
            count(r.id) AS regras,
            max(m.codigo) AS destino,
            EXISTS (
                SELECT FROM public.checklist_item_defeitos d
                JOIN public.manutencao_defeitos df ON df.id=d.defeito_id AND df.ativo
                WHERE d.item_id=i.id AND d.ativo
            ) AS tem_defeito
        FROM public.checklist_templates t
        JOIN public.checklist_categorias c ON c.template_version_id=t.versao_atual_id AND c.ativo
        JOIN public.checklist_items i ON i.categoria_id=c.id AND i.ativo
        LEFT JOIN public.regras_roteamento r ON r.item_id=i.id AND r.ativo AND r.gerar_ordem AND r.resposta_gatilho='nao_ok'
        LEFT JOIN public.modulos m ON m.id=r.modulo_id AND m.ativo AND m.setor_id=r.setor_id
        WHERE t.codigo_registro IN ('REG.002','REG.003') AND t.ativo
        GROUP BY t.codigo_registro,i.id
    ), totais AS (
        SELECT codigo_registro, count(*) AS itens,
            count(*) FILTER (WHERE destino='borracharia') AS pneus
        FROM catalogo GROUP BY codigo_registro
    )
    SELECT string_agg(problema, ', ') INTO divergencia FROM (
        SELECT codigo_registro || '/' || nome AS problema FROM catalogo
        WHERE CASE
            WHEN nome IN ('Documentos','Licenças / Autorizações','CTF','CRLV','CNH')
                THEN regras<>0 OR tem_defeito
            WHEN nome IN ('Pneus em uso','Pneu do estepe')
                THEN regras<>1 OR destino IS DISTINCT FROM 'borracharia' OR NOT tem_defeito
            ELSE regras<>1 OR destino IS DISTINCT FROM 'manutencao_leves' OR NOT tem_defeito
        END
        UNION ALL
        SELECT codigo_registro || ': total divergente' FROM totais
        WHERE pneus<>2 OR itens<>CASE codigo_registro WHEN 'REG.002' THEN 32 ELSE 28 END
    ) erros;
    IF divergencia IS NOT NULL THEN
        RAISE EXCEPTION 'Cobertura e destinos dos leves divergentes: %', divergencia;
    END IF;
    IF NOT EXISTS (
        SELECT FROM public.modulos m JOIN public.setores s ON s.id=m.setor_id AND s.ativo
        WHERE m.codigo='manutencao_leves' AND m.ativo AND s.codigo='manutencao_leves'
          AND m.rota_base='/manutencao-leves/os'
    ) THEN
        RAISE EXCEPTION 'Fila setorial de Manutenção de Leves ausente';
    END IF;
END
$$;

ROLLBACK;
