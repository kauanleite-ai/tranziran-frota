BEGIN;

-- Itens físicos do REG.048 aprovados para o fluxo de Manutenção de Carretas.
-- A lista explícita mantém os itens documentais e futuros fora deste cadastro.
DO $$
DECLARE
    nomes constant text[] := ARRAY[
        'Adesivo ANTT', 'Faixas Refletivas', 'Assoalho', 'Tampas L/D', 'Tampas L/E',
        'Tampa de Sinalização', 'Lateral L/D', 'Lateral L/E', 'Fueiros L/D', 'Fueiros L/E',
        'Pé da Carreta L/D', 'Pé da Carreta L/E', 'Paralama L/D', 'Paralama L/E',
        'Parachoque', 'Placa', 'Lacre da Placa', 'Estepe', 'Pneus', 'Engate Rápido',
        'Lanterna Traseira L/D', 'Lanterna Traseira L/E', 'Lanterna Lateral L/D',
        'Lanterna Lateral L/E', 'Parte Elétrica', 'Tomada da Carreta', 'Cuícas de Freio',
        'Mangueiras', 'Lonas de Freio', 'Fechos de Mola', 'Pinos de Centro', 'Pinos Lock'
    ];
    itens uuid[];
    modulo uuid;
    setor uuid;
    grupo uuid;
    pneu uuid;
BEGIN
    SELECT array_agg(i.id) INTO itens
    FROM unnest(nomes) AS esperado(nome)
    CROSS JOIN public.checklist_templates t
    JOIN public.checklist_template_versions v ON v.id=t.versao_atual_id AND v.publicado
    JOIN public.checklist_categorias c ON c.template_version_id=v.id AND c.ativo
    JOIN public.checklist_items i ON i.categoria_id=c.id AND i.ativo AND i.nome=esperado.nome
    WHERE t.codigo_registro='REG.048' AND t.ativo;

    IF coalesce(cardinality(itens), 0) <> cardinality(nomes)
       OR (SELECT count(DISTINCT nome) FROM public.checklist_items WHERE id=ANY(itens)) <> cardinality(nomes) THEN
        RAISE EXCEPTION 'Itens físicos do REG.048 divergentes do catálogo esperado';
    END IF;

    SELECT m.id, s.id INTO STRICT modulo, setor
    FROM public.modulos m JOIN public.setores s ON s.id=m.setor_id AND s.ativo
    WHERE m.codigo='manutencao_carretas' AND m.ativo;

    IF EXISTS (
        SELECT 1 FROM public.regras_roteamento
        WHERE item_id=ANY(itens) AND resposta_gatilho='nao_ok'
    ) THEN
        RAISE EXCEPTION 'REG.048 possui roteamento prévio. Revise o catálogo antes de aplicar esta migration';
    END IF;

    INSERT INTO public.manutencao_grupos(nome)
    VALUES ('Inspeção de carretas (REG.048)')
    ON CONFLICT DO NOTHING;
    SELECT id INTO STRICT grupo FROM public.manutencao_grupos
    WHERE lower(nome)=lower('Inspeção de carretas (REG.048)') AND ativo;

    INSERT INTO public.manutencao_defeitos(grupo_id,nome)
    SELECT grupo,'Falha em ' || i.nome
    FROM public.checklist_items i WHERE i.id=ANY(itens) AND i.nome<>'Pneus'
    ON CONFLICT DO NOTHING;

    INSERT INTO public.checklist_item_defeitos(item_id,defeito_id,padrao)
    SELECT i.id,d.id,true FROM public.checklist_items i
    JOIN public.manutencao_defeitos d ON d.grupo_id=grupo AND d.nome='Falha em ' || i.nome AND d.ativo
    WHERE i.id=ANY(itens) AND i.nome<>'Pneus'
    ON CONFLICT (item_id,defeito_id) DO NOTHING;

    SELECT id INTO STRICT pneu FROM public.checklist_items WHERE id=ANY(itens) AND nome='Pneus';
    INSERT INTO public.checklist_item_defeitos(item_id,defeito_id,padrao,ordem)
    SELECT pneu,d.id,bool_or(l.padrao),min(l.ordem)
    FROM public.checklist_templates t
    JOIN public.checklist_categorias c ON c.template_version_id=t.versao_atual_id AND c.ativo
    JOIN public.checklist_items i ON i.categoria_id=c.id AND i.nome='Pneus' AND i.ativo
    JOIN public.checklist_item_defeitos l ON l.item_id=i.id AND l.ativo
    JOIN public.manutencao_defeitos d ON d.id=l.defeito_id AND d.ativo
    WHERE t.codigo_registro='REG.047' AND t.ativo
    GROUP BY d.id
    ON CONFLICT (item_id,defeito_id) DO NOTHING;

    IF EXISTS (
        SELECT 1 FROM unnest(itens) item(id) WHERE NOT EXISTS (
            SELECT 1 FROM public.checklist_item_defeitos l
            JOIN public.manutencao_defeitos d ON d.id=l.defeito_id AND d.ativo
            WHERE l.item_id=item.id AND l.ativo
        )
    ) THEN
        RAISE EXCEPTION 'Item físico do REG.048 sem defeito ativo';
    END IF;

    INSERT INTO public.regras_roteamento(
        item_id,setor_id,modulo_id,resposta_gatilho,gerar_ordem,prioridade,
        exige_foto,exige_observacao,enviar_email
    )
    SELECT i.id,setor,modulo,'nao_ok',true,'media',i.exige_foto,i.exige_obs_se_nao_ok,false
    FROM public.checklist_items i WHERE i.id=ANY(itens);
END;
$$;

CREATE FUNCTION public.bloquear_prioridade_direta_carretas()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
    IF current_user IN ('authenticated','anon')
       AND OLD.prioridade IS DISTINCT FROM NEW.prioridade
       AND EXISTS (SELECT FROM public.modulos
           WHERE codigo='manutencao_carretas' AND id IN (OLD.modulo_id, NEW.modulo_id)) THEN
        RAISE EXCEPTION 'Use a operação de priorização de carretas' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.bloquear_prioridade_direta_carretas() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER carretas_prioridade_controlada
BEFORE UPDATE OF prioridade ON public.ordens_trabalho
FOR EACH ROW EXECUTE FUNCTION public.bloquear_prioridade_direta_carretas();

CREATE FUNCTION public.priorizar_os_carretas(p_ordem_id uuid,p_prioridade text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    ordem public.ordens_trabalho%ROWTYPE;
    ator uuid := auth.uid();
    perfil text;
    momento timestamptz := clock_timestamp();
    observacao text;
    dados jsonb;
BEGIN
    SELECT up.perfil::text INTO perfil FROM public.usuarios_perfis up
    WHERE up.user_id=ator AND up.ativo;

    SELECT o.* INTO ordem FROM public.ordens_trabalho o
    JOIN public.modulos m ON m.id=o.modulo_id AND m.codigo='manutencao_carretas' AND m.ativo
    WHERE o.id=p_ordem_id FOR UPDATE OF o;

    IF perfil IS NULL OR ordem.id IS NULL OR (
        perfil <> 'admin' AND NOT (
            public.usuario_tem_setor_operacional_os(ordem.setor_id)
            AND coalesce(public.usuario_pode_modulo_id(ordem.modulo_id,'visualizar'),false)
            AND coalesce(public.usuario_pode_modulo_id(ordem.modulo_id,'aprovar'),false)
        )
    ) THEN
        RAISE EXCEPTION 'Sem permissão para priorizar esta OS' USING ERRCODE='42501';
    END IF;

    IF ordem.status IN ('concluida','cancelada') OR p_prioridade IS NULL
       OR p_prioridade NOT IN ('baixa','media','alta','critica') THEN
        RAISE EXCEPTION 'Prioridade inválida ou OS encerrada' USING ERRCODE='22023';
    END IF;
    IF ordem.prioridade=p_prioridade THEN RETURN; END IF;

    UPDATE public.ordens_trabalho SET prioridade=p_prioridade, atualizado_em=momento
    WHERE id=ordem.id;

    observacao := 'Prioridade alterada de ' || ordem.prioridade || ' para ' || p_prioridade;
    dados := jsonb_build_object('tipo','prioridade','prioridade_anterior',ordem.prioridade,
        'prioridade_nova',p_prioridade,'numero',ordem.numero);
    INSERT INTO public.ordem_trabalho_historico(
        ordem_id,status_anterior,status_novo,observacao,usuario_id,metadata,criado_em
    ) VALUES (ordem.id,ordem.status,ordem.status,observacao,ator,dados,momento);
    INSERT INTO public.eventos_vida(
        veiculo_id,setor_id,modulo_id,tipo_evento,titulo,descricao,origem_tipo,origem_id,
        km,usuario_id,data_evento,metadata
    ) VALUES (ordem.veiculo_id,ordem.setor_id,ordem.modulo_id,'ordem_servico_prioridade',
        'OS #' || ordem.numero || ' - prioridade alterada',observacao,'ordem_servico',ordem.id,
        ordem.km_abertura,ator,momento,dados);
END;
$$;
REVOKE ALL ON FUNCTION public.priorizar_os_carretas(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.priorizar_os_carretas(uuid,text) TO authenticated;

COMMIT;
