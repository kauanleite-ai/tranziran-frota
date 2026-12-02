BEGIN;

INSERT INTO public.setores (codigo, nome, descricao, ordem)
VALUES ('manutencao_leves', 'Manutenção de Leves', 'Oficina de Gol e Fiorino', 45);

INSERT INTO public.modulos (setor_id, codigo, nome, descricao, rota_base, icone, ordem)
SELECT id, 'manutencao_leves', 'Manutenção de Leves', 'Fila de ordens de serviço de veículos leves',
    '/manutencao-leves/os', 'wrench', 45
FROM public.setores WHERE codigo = 'manutencao_leves';

DO $$
DECLARE
    destinos record;
    versao record;
    rodas record;
    grupo uuid;
    base_itens uuid[];
    novos_itens uuid[] := '{}';
    total_modelos integer := 0;
    documentais constant text[] := ARRAY['Documentos','Licenças / Autorizações','CTF','CRLV','CNH'];
BEGIN
    SELECT o.id AS oficina, o.setor_id AS setor_oficina,
           b.id AS borracharia, b.setor_id AS setor_borracharia
    INTO STRICT destinos
    FROM public.modulos o
    JOIN public.setores so ON so.id=o.setor_id AND so.ativo
    CROSS JOIN public.modulos b
    JOIN public.setores sb ON sb.id=b.setor_id AND sb.ativo
    WHERE o.codigo='manutencao_leves' AND o.ativo AND b.codigo='borracharia' AND b.ativo;

    FOR versao IN
        SELECT t.codigo_registro, v.id
        FROM public.checklist_templates t
        JOIN public.checklist_template_versions v ON v.id=t.versao_atual_id AND v.publicado
        WHERE t.codigo_registro IN ('REG.002','REG.003') AND t.ativo
    LOOP
        total_modelos := total_modelos + 1;
        SELECT array_agg(i.id) INTO base_itens
        FROM public.checklist_items i
        JOIN public.checklist_categorias c ON c.id=i.categoria_id AND c.ativo
        WHERE c.template_version_id=versao.id AND i.ativo AND NOT (i.nome=ANY(documentais));
        IF coalesce(cardinality(base_itens),0) <>
            (CASE versao.codigo_registro WHEN 'REG.002' THEN 27 ELSE 24 END) THEN
            RAISE EXCEPTION 'Catálogo físico de % diverge da versão homologada', versao.codigo_registro;
        END IF;

        IF EXISTS (
            SELECT FROM public.regras_roteamento WHERE item_id=ANY(base_itens) AND resposta_gatilho='nao_ok'
        ) OR EXISTS (
            SELECT FROM public.checklist_item_defeitos WHERE item_id=ANY(base_itens)
        ) THEN
            RAISE EXCEPTION 'Catálogo de % já possui configuração. Revise antes de aplicar', versao.codigo_registro;
        END IF;

        SELECT i.categoria_id, i.ordem, i.aplica_cavalo, i.aplica_carreta, i.aplica_bau, i.aplica_truck,
            i.aplica_carro_passeio, i.aplica_guindaste
        INTO STRICT rodas
        FROM public.checklist_items i
        WHERE i.id=ANY(base_itens) AND i.nome='Rodas (Condições / Parafusos)';

        WITH pneus AS (
            INSERT INTO public.checklist_items (
                categoria_id,nome,descricao,ordem,aplica_cavalo,aplica_carreta,aplica_bau,
                aplica_truck,aplica_carro_passeio,aplica_guindaste
            )
            SELECT rodas.categoria_id, p.nome, p.descricao, rodas.ordem, rodas.aplica_cavalo,
                rodas.aplica_carreta, rodas.aplica_bau, rodas.aplica_truck,
                rodas.aplica_carro_passeio, rodas.aplica_guindaste
            FROM (VALUES
                ('Pneus em uso','Inspecione a borracha dos pneus. Em caso de defeito, informe a posição na observação.'),
                ('Pneu do estepe','Inspecione a borracha do estepe. Use o item Estepe para a roda e a fixação.')
            ) p(nome,descricao)
            RETURNING id
        )
        SELECT novos_itens || base_itens || array_agg(id) INTO novos_itens FROM pneus;

        UPDATE public.checklist_items
        SET descricao=CASE nome
            WHEN 'Estepe' THEN 'Inspecione a roda e a fixação. Registre defeitos na borracha no item Pneu do estepe.'
            ELSE 'Inspecione rodas e parafusos. Registre defeitos na borracha no item Pneus em uso.'
        END
        WHERE id=ANY(base_itens) AND nome IN ('Estepe','Rodas (Condições / Parafusos)');
    END LOOP;

    IF total_modelos<>2 THEN
        RAISE EXCEPTION 'Os dois templates publicados de veículos leves são necessários';
    END IF;

    INSERT INTO public.manutencao_grupos(nome)
    VALUES ('Inspeção de veículos leves (REG.002 e REG.003)')
    RETURNING id INTO grupo;

    WITH catalogo(item,defeitos) AS (
        VALUES
        ('Sistema de Freio', ARRAY['Freio com funcionamento irregular']),
        ('Fluído de Freio', ARRAY['Nível ou condição do fluido de freio inadequados']),
        ('Suspensão', ARRAY['Suspensão danificada ou com folga']),
        ('Câmbio / Embreagem', ARRAY['Câmbio ou embreagem com funcionamento irregular']),
        ('Vazamento (água / óleo)', ARRAY['Vazamento de água','Vazamento de óleo']),
        ('Elétrica (Faróis, Giroflex, Luzes Intermitentes)', ARRAY['Farol, giroflex ou luz intermitente inoperante']),
        ('Elétrica', ARRAY['Falha elétrica externa']),
        ('Rodas (Condições / Parafusos)', ARRAY['Roda danificada','Parafuso da roda solto, ausente ou danificado']),
        ('Pneus em uso', ARRAY['Pneu em uso furado ou perdendo pressão','Pneu em uso cortado, com bolha ou desgaste excessivo']),
        ('Pneu do estepe', ARRAY['Pneu do estepe furado ou perdendo pressão','Pneu do estepe cortado, com bolha ou desgaste excessivo']),
        ('Água / Óleo (Nível e Pressão)', ARRAY['Nível ou pressão de água ou óleo inadequados']),
        ('Vidros, Limpador, Espelhos', ARRAY['Vidro, limpador ou espelho danificado ou inoperante']),
        ('Portas (Maçanetas, Elevador)', ARRAY['Porta, maçaneta ou elevador de vidro com defeito']),
        ('Boca de Lobo', ARRAY['Boca de lobo danificada ou inoperante']),
        ('Painel (Condições)', ARRAY['Painel ou instrumentação com falha']),
        ('Bancos Dianteiros (Condições)', ARRAY['Banco dianteiro ou ajuste danificado']),
        ('Banco Traseiro (Condições)', ARRAY['Banco traseiro ou fixação danificada']),
        ('Forração / Tapetes (Condições)', ARRAY['Forração ou tapete danificado']),
        ('Elétrica (Salão, Painel, Buzina)', ARRAY['Iluminação interna, painel ou buzina inoperante']),
        ('Som / Autofalante', ARRAY['Som ou alto-falante inoperante']),
        ('Cama (Carro Batedor)', ARRAY['Cama do batedor ausente ou danificada']),
        ('Limpeza', ARRAY['Limpeza do veículo insuficiente']),
        ('Limpeza do Baú', ARRAY['Limpeza do baú insuficiente']),
        ('Rastreamento', ARRAY['Rastreador inoperante']),
        ('Cones (Batedor)', ARRAY['Cone do batedor ausente ou danificado']),
        ('Bandeirolas (Batedor)', ARRAY['Bandeirola do batedor ausente ou danificada']),
        ('Tampa da Mala', ARRAY['Tampa da mala ou fecho danificado']),
        ('Estepe', ARRAY['Roda do estepe ausente ou danificada','Fixação do estepe solta ou danificada']),
        ('Triângulo', ARRAY['Triângulo ausente ou danificado']),
        ('Macaco', ARRAY['Macaco ausente ou danificado']),
        ('Extintor', ARRAY['Extintor ausente, vencido ou danificado']),
        ('Chave de Roda', ARRAY['Chave de roda ausente ou danificada']),
        ('Calota', ARRAY['Calota ausente ou danificada'])
    ), associados AS (
        SELECT i.id AS item_id, d.nome, d.ordem
        FROM public.checklist_items i
        JOIN catalogo c ON c.item=i.nome
        CROSS JOIN LATERAL unnest(c.defeitos) WITH ORDINALITY d(nome,ordem)
        WHERE i.id=ANY(novos_itens)
    ), defeitos AS (
        INSERT INTO public.manutencao_defeitos(grupo_id,nome)
        SELECT DISTINCT grupo,nome FROM associados
        RETURNING id,nome
    )
    INSERT INTO public.checklist_item_defeitos(item_id,defeito_id,ordem)
    SELECT a.item_id,d.id,a.ordem FROM associados a JOIN defeitos d USING(nome);

    IF EXISTS (
        SELECT FROM unnest(novos_itens) item(id)
        WHERE NOT EXISTS (SELECT FROM public.checklist_item_defeitos WHERE item_id=item.id AND ativo)
    ) THEN
        RAISE EXCEPTION 'Há um item de veículos leves sem defeito mapeado';
    END IF;

    INSERT INTO public.regras_roteamento (
        item_id,setor_id,modulo_id,resposta_gatilho,gerar_ordem,exige_foto,exige_observacao,enviar_email
    )
    SELECT i.id,
        CASE WHEN p.pneu THEN destinos.setor_borracharia ELSE destinos.setor_oficina END,
        CASE WHEN p.pneu THEN destinos.borracharia ELSE destinos.oficina END,
        'nao_ok',true,true,true,false
    FROM public.checklist_items i
    CROSS JOIN LATERAL (SELECT i.nome IN ('Pneus em uso','Pneu do estepe') AS pneu) p
    WHERE i.id=ANY(novos_itens);
END
$$;

COMMIT;
