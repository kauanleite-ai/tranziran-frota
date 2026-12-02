BEGIN;

ALTER TYPE public.perfil_usuario ADD VALUE IF NOT EXISTS 'supervisor';

UPDATE public.modulos AS m SET possui_mobile = true, rota_mobile = rotas.rota
FROM (VALUES
    ('manutencao_carretas', '/mobile/carretas'),
    ('manutencao_cavalos', '/mobile/manutencao'),
    ('manutencao_leves', '/mobile/leves'),
    ('borracharia', '/mobile/borracharia'),
    ('frota', '/mobile/frota'),
    ('lavagem', '/mobile/lavagem'),
    ('rastreamento', '/mobile/rastreamento'),
    ('abastecimento', '/mobile/abastecimento')
) AS rotas(codigo, rota)
WHERE m.codigo = rotas.codigo;

CREATE FUNCTION public.usuario_solicitante_os(p_checklist_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT coalesce(public.get_user_perfil()::text IN ('coordenador', 'supervisor'), false)
        AND EXISTS (
            SELECT 1 FROM public.checklists c
            WHERE c.id = p_checklist_id AND c.responsavel_id = auth.uid()
              AND public.usuario_tem_acesso_perfil_checklist(c.checklist_perfil_id)
        );
$$;
REVOKE ALL ON FUNCTION public.usuario_solicitante_os(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_solicitante_os(uuid) TO authenticated;

CREATE FUNCTION public.usuario_pode_operar_os(p_setor_id uuid, p_modulo_id uuid, p_acao text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
    SELECT CASE
        WHEN public.get_user_perfil()::text = 'admin' THEN true
        WHEN public.get_user_perfil() IS NULL
          OR public.get_user_perfil()::text IN ('coordenador', 'supervisor', 'motorista') THEN false
        ELSE public.usuario_tem_setor_operacional_os(p_setor_id)
            AND coalesce(public.usuario_pode_modulo_id(p_modulo_id, 'visualizar'), false)
            AND coalesce(public.usuario_pode_modulo_id(p_modulo_id, p_acao), false)
    END;
$$;
REVOKE ALL ON FUNCTION public.usuario_pode_operar_os(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_pode_operar_os(uuid,uuid,text) TO authenticated;

DROP POLICY ordens_trabalho_select ON public.ordens_trabalho;
CREATE POLICY ordens_trabalho_select ON public.ordens_trabalho FOR SELECT TO authenticated USING (
    CASE WHEN (SELECT public.get_user_perfil()::text) IN ('coordenador','supervisor')
      THEN public.usuario_solicitante_os(checklist_id)
      ELSE (SELECT public.usuario_tem_visao_transversal_os())
        OR (public.usuario_tem_setor_operacional_os(setor_id)
          AND public.usuario_pode_modulo_id(modulo_id,'visualizar'))
    END
);

DROP POLICY ordem_servico_itens_select ON public.ordem_servico_itens;
CREATE POLICY ordem_servico_itens_select ON public.ordem_servico_itens FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id = ordem_id AND (
        (SELECT public.get_user_perfil()) = 'admin' OR public.usuario_solicitante_os(o.checklist_id)
        OR public.usuario_pode_modulo_id(o.modulo_id, 'visualizar')))
);

-- A visibilidade de cada evento de OS segue a ordem pai para os solicitantes.
CREATE POLICY eventos_vida_escopo_solicitante ON public.eventos_vida AS RESTRICTIVE
FOR SELECT TO authenticated USING (
    (SELECT public.get_user_perfil()::text) NOT IN ('coordenador','supervisor')
    OR origem_tipo IS DISTINCT FROM 'ordem_servico'
    OR EXISTS (SELECT 1 FROM public.ordens_trabalho WHERE id = origem_id)
);
CREATE POLICY eventos_vida_os_solicitada ON public.eventos_vida FOR SELECT TO authenticated USING (
    (SELECT public.get_user_perfil()::text) IN ('coordenador','supervisor')
    AND origem_tipo = 'ordem_servico'
    AND EXISTS (SELECT 1 FROM public.ordens_trabalho WHERE id = origem_id)
);

CREATE POLICY checklists_escopo_campo ON public.checklists AS RESTRICTIVE FOR SELECT TO authenticated USING (
    coalesce((SELECT public.get_user_perfil()::text), '') NOT IN ('coordenador','supervisor','motorista')
    OR public.usuario_tem_acesso_perfil_checklist(coalesce(checklist_perfil_id,
        (SELECT v.checklist_perfil_id FROM public.veiculos v WHERE v.id = veiculo_id)))
);
CREATE POLICY respostas_escopo_campo ON public.checklist_respostas AS RESTRICTIVE FOR SELECT TO authenticated USING (
    coalesce((SELECT public.get_user_perfil()::text), '') NOT IN ('coordenador','supervisor','motorista')
    OR EXISTS (SELECT 1 FROM public.checklists c WHERE c.id = checklist_id)
);
CREATE POLICY fotos_escopo_campo ON public.checklist_fotos AS RESTRICTIVE FOR SELECT TO authenticated USING (
    coalesce((SELECT public.get_user_perfil()::text), '') NOT IN ('coordenador','supervisor','motorista')
    OR checklist_id IS NULL OR EXISTS (SELECT 1 FROM public.checklists c WHERE c.id = checklist_id)
);

DROP POLICY ordens_trabalho_update ON public.ordens_trabalho;
CREATE POLICY ordens_trabalho_update ON public.ordens_trabalho FOR UPDATE TO authenticated
USING (public.usuario_pode_operar_os(setor_id, modulo_id, 'editar'))
WITH CHECK (public.usuario_pode_operar_os(setor_id, modulo_id, 'editar'));

DROP POLICY os_evidencias_insert ON storage.objects;
CREATE POLICY os_evidencias_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'os-evidencias' AND split_part(name, '/', 1) = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id::text = split_part(name, '/', 2)
        AND public.usuario_pode_operar_os(o.setor_id, o.modulo_id, 'editar'))
);

CREATE TABLE trz_privado.operacoes_tratativa_os (
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    operacao_id uuid NOT NULL,
    ordem_id uuid NOT NULL REFERENCES public.ordens_trabalho(id) ON DELETE CASCADE,
    assinatura text NOT NULL,
    status_atual text NOT NULL,
    PRIMARY KEY (usuario_id, operacao_id)
);
REVOKE ALL ON TABLE trz_privado.operacoes_tratativa_os FROM PUBLIC, anon, authenticated, service_role;

-- Mantém a transação e as evidências da migration 059 como única implementação de escrita.
ALTER FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text) SET SCHEMA trz_privado;
REVOKE ALL ON FUNCTION trz_privado.registrar_tratativa_os(uuid,text,text,text,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.registrar_tratativa_os(
    p_ordem_id uuid, p_status text, p_tratativa text, p_solucao text,
    p_evidencia_path text, p_operacao_id uuid
)
RETURNS TABLE (ordem_id uuid, status_atual text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    ator uuid := auth.uid();
    ordem public.ordens_trabalho%ROWTYPE;
    assinatura_atual text := md5(jsonb_build_array(p_ordem_id, p_status,
        btrim(p_tratativa), nullif(btrim(p_solucao), ''), p_evidencia_path)::text);
    anterior trz_privado.operacoes_tratativa_os%ROWTYPE;
    resultado record;
BEGIN
    SELECT * INTO ordem FROM public.ordens_trabalho o WHERE o.id = p_ordem_id FOR UPDATE;
    IF NOT FOUND OR NOT public.usuario_pode_operar_os(ordem.setor_id, ordem.modulo_id, 'editar') THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Ordem indisponível para tratativa.';
    END IF;

    IF p_operacao_id IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended(ator::text || ':' || p_operacao_id::text, 0));
        SELECT * INTO anterior FROM trz_privado.operacoes_tratativa_os t
        WHERE t.usuario_id = ator AND t.operacao_id = p_operacao_id;
        IF FOUND THEN
            IF anterior.ordem_id <> p_ordem_id OR anterior.assinatura <> assinatura_atual THEN
                RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A operação foi usada com dados diferentes.';
            END IF;
            RETURN QUERY SELECT anterior.ordem_id, anterior.status_atual;
            RETURN;
        END IF;
    END IF;

    SELECT r.ordem_id, r.status_atual INTO STRICT resultado
    FROM trz_privado.registrar_tratativa_os(p_ordem_id, p_status, p_tratativa, p_solucao, p_evidencia_path) r;
    IF p_operacao_id IS NOT NULL THEN
        INSERT INTO trz_privado.operacoes_tratativa_os VALUES
            (ator, p_operacao_id, resultado.ordem_id, assinatura_atual, resultado.status_atual);
    END IF;
    RETURN QUERY SELECT resultado.ordem_id, resultado.status_atual;
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text,uuid) TO authenticated;

CREATE FUNCTION public.registrar_tratativa_os(
    p_ordem_id uuid, p_status text, p_tratativa text, p_solucao text, p_evidencia_path text
)
RETURNS TABLE (ordem_id uuid, status_atual text)
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
    SELECT * FROM public.registrar_tratativa_os(p_ordem_id,p_status,p_tratativa,p_solucao,p_evidencia_path,NULL::uuid);
$$;
REVOKE ALL ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.registrar_tratativa_os(
    p_ordem_id uuid, p_status text, p_tratativa text, p_solucao text DEFAULT NULL
)
RETURNS TABLE (ordem_id uuid, status_atual text)
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
    SELECT * FROM public.registrar_tratativa_os(p_ordem_id,p_status,p_tratativa,p_solucao,NULL::text,NULL::uuid);
$$;

ALTER FUNCTION public.priorizar_os_carretas(uuid,text) SET SCHEMA trz_privado;
REVOKE ALL ON FUNCTION trz_privado.priorizar_os_carretas(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.priorizar_os_carretas(p_ordem_id uuid, p_prioridade text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id = p_ordem_id
        AND public.usuario_pode_operar_os(o.setor_id, o.modulo_id, 'aprovar')) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Ordem indisponível para priorização.';
    END IF;
    PERFORM trz_privado.priorizar_os_carretas(p_ordem_id, p_prioridade);
END;
$$;
REVOKE ALL ON FUNCTION public.priorizar_os_carretas(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.priorizar_os_carretas(uuid,text) TO authenticated;

ALTER FUNCTION public.registrar_acompanhamento_frota_os(uuid,text) SET SCHEMA trz_privado;
REVOKE ALL ON FUNCTION trz_privado.registrar_acompanhamento_frota_os(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.registrar_acompanhamento_frota_os(p_ordem_id uuid, p_observacao text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id = p_ordem_id
        AND public.usuario_pode_operar_os(o.setor_id, o.modulo_id, 'editar')) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Ordem indisponível para acompanhamento.';
    END IF;
    RETURN trz_privado.registrar_acompanhamento_frota_os(p_ordem_id, p_observacao);
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_acompanhamento_frota_os(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_acompanhamento_frota_os(uuid,text) TO authenticated;

COMMIT;
