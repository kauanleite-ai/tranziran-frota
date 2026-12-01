BEGIN;

-- "Resolvida" é a etapa comprovada de aguardando_validacao. Mantém o
-- estado operacional já usado por filas, pendências e bloqueios da frota.
ALTER TABLE public.ordens_trabalho
    ADD COLUMN resolvida_em timestamptz,
    ADD COLUMN resolvida_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN resolucao_evidencia_path text;

CREATE OR REPLACE FUNCTION public.usuario_tem_setor_operacional_os(p_setor_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.usuario_setores us
        JOIN public.setores s ON s.id=us.setor_id AND s.ativo
        JOIN public.usuarios_perfis up ON up.user_id=us.user_id AND up.ativo
        WHERE us.user_id=auth.uid() AND us.setor_id=p_setor_id AND us.ativo
    );
$$;
REVOKE ALL ON FUNCTION public.usuario_tem_setor_operacional_os(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_tem_setor_operacional_os(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.usuario_tem_visao_transversal_os()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
    SELECT auth.uid() IS NOT NULL AND (
        coalesce(public.get_user_perfil() IN ('admin', 'frota', 'auditor', 'diretoria'), false)
        OR EXISTS (SELECT 1 FROM public.setores s WHERE s.codigo = 'gestao'
            AND s.ativo AND public.usuario_tem_setor_operacional_os(s.id))
    );
$$;
REVOKE ALL ON FUNCTION public.usuario_tem_visao_transversal_os() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usuario_tem_visao_transversal_os() TO authenticated;

DROP POLICY eventos_vida_select ON public.eventos_vida;
CREATE POLICY eventos_vida_select ON public.eventos_vida FOR SELECT TO authenticated USING (
    (SELECT public.usuario_tem_visao_transversal_os())
    OR public.usuario_tem_setor_operacional_os(setor_id)
);

DROP POLICY ordens_trabalho_select ON public.ordens_trabalho;
CREATE POLICY ordens_trabalho_select ON public.ordens_trabalho FOR SELECT TO authenticated USING (
    (SELECT public.usuario_tem_visao_transversal_os())
    OR (public.usuario_tem_setor_operacional_os(setor_id) AND public.usuario_pode_modulo_id(modulo_id, 'visualizar'))
);

DROP POLICY ordem_trabalho_historico_select ON public.ordem_trabalho_historico;
CREATE POLICY ordem_trabalho_historico_select ON public.ordem_trabalho_historico
FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id = ordem_id));

DROP POLICY ordens_trabalho_update ON public.ordens_trabalho;
CREATE POLICY ordens_trabalho_update ON public.ordens_trabalho FOR UPDATE TO authenticated
USING (public.get_user_perfil() = 'admin'
    OR (public.usuario_tem_setor_operacional_os(setor_id) AND public.usuario_pode_modulo_id(modulo_id,'editar')))
WITH CHECK (public.get_user_perfil() = 'admin'
    OR (public.usuario_tem_setor_operacional_os(setor_id) AND public.usuario_pode_modulo_id(modulo_id,'editar')));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('os-evidencias', 'os-evidencias', false, 10485760,
    ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY os_evidencias_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'os-evidencias' AND split_part(name, '/', 1) = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.ordens_trabalho o WHERE o.id::text = split_part(name, '/', 2)
        AND (public.get_user_perfil() = 'admin' OR
            (public.usuario_tem_setor_operacional_os(o.setor_id) AND public.usuario_pode_modulo_id(o.modulo_id,'editar'))))
);
CREATE POLICY os_evidencias_select ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'os-evidencias' AND EXISTS (SELECT 1 FROM public.ordens_trabalho o
        WHERE o.id::text = split_part(name, '/', 2) AND
            (owner_id = (SELECT auth.uid())::text OR o.resolucao_evidencia_path = name))
);
CREATE POLICY os_evidencias_delete_proprias ON storage.objects FOR DELETE TO authenticated USING (
    bucket_id = 'os-evidencias' AND owner_id = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.ordens_trabalho o
        WHERE o.id::text = split_part(name, '/', 2) AND o.resolucao_evidencia_path IS DISTINCT FROM name)
);

CREATE FUNCTION trz_privado.validar_etapa_os()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.resolvida_em IS NOT NULL OR NEW.resolvida_por IS NOT NULL
           OR NEW.resolucao_evidencia_path IS NOT NULL OR NEW.status = 'concluida' THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A ordem deve ser criada antes de resolver ou concluir.';
        END IF;
        RETURN NEW;
    END IF;

    IF (NEW.resolvida_em IS DISTINCT FROM OLD.resolvida_em
        OR NEW.resolucao_evidencia_path IS DISTINCT FROM OLD.resolucao_evidencia_path
        OR (NEW.resolvida_por IS DISTINCT FROM OLD.resolvida_por AND
            (NEW.resolvida_por IS NOT NULL OR pg_trigger_depth() = 1)))
       AND current_setting('trz.tratativa_ordem', true) IS DISTINCT FROM NEW.id::text THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Resolva a ordem pela tratativa com evidência.';
    END IF;
    IF NEW.status = 'concluida' AND OLD.status IS DISTINCT FROM NEW.status AND (
        OLD.status <> 'aguardando_validacao' OR OLD.resolvida_em IS NULL
        OR OLD.resolucao_evidencia_path IS NULL
        OR current_setting('trz.tratativa_ordem', true) IS DISTINCT FROM NEW.id::text
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A ordem precisa estar Resolvida com evidência antes de concluir.';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION trz_privado.validar_etapa_os() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER ordem_trabalho_validar_etapa BEFORE INSERT OR UPDATE ON public.ordens_trabalho
FOR EACH ROW EXECUTE FUNCTION trz_privado.validar_etapa_os();

CREATE FUNCTION public.registrar_tratativa_os(
    p_ordem_id uuid, p_status text, p_tratativa text, p_solucao text, p_evidencia_path text
)
RETURNS TABLE (ordem_id uuid, status_atual text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    ator uuid := auth.uid();
    v_os public.ordens_trabalho%ROWTYPE;
    arquivo storage.objects%ROWTYPE;
    tratativa text := nullif(btrim(p_tratativa), '');
    solucao text := nullif(btrim(p_solucao), '');
    destino text;
    etapa_anterior text;
    evento uuid;
    momento timestamptz;
    metadados jsonb;
    flag_anterior text := current_setting('trz.tratativa_ordem', true);
BEGIN
    IF ator IS NULL OR NOT EXISTS (SELECT FROM public.usuarios_perfis WHERE user_id = ator AND ativo) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Usuário não autenticado ou inativo.';
    END IF;
    SELECT * INTO v_os FROM public.ordens_trabalho WHERE id=p_ordem_id FOR UPDATE;
    IF NOT FOUND OR NOT (coalesce(public.get_user_perfil() = 'admin',false) OR
        (public.usuario_tem_setor_operacional_os(v_os.setor_id) AND public.usuario_pode_modulo_id(v_os.modulo_id,'editar'))) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Ordem indisponível para tratativa.';
    END IF;
    IF v_os.status IN ('concluida','cancelada') THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Esta Ordem de Serviço já está encerrada.';
    END IF;
    IF coalesce(length(tratativa),0) < 3 THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Informe a tratativa realizada.';
    END IF;
    etapa_anterior := CASE WHEN v_os.status='aguardando_validacao' AND v_os.resolvida_em IS NOT NULL
        THEN 'resolvida' ELSE v_os.status END;
    destino := CASE WHEN p_status='resolvida' THEN 'aguardando_validacao' ELSE p_status END;

    IF p_status = 'resolvida' THEN
        IF v_os.status <> 'em_execucao' OR coalesce(length(solucao),0) < 3 OR p_evidencia_path IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514',
                MESSAGE = 'Inicie o tratamento e informe a solução e a evidência para resolver a OS.';
        END IF;
        SELECT * INTO arquivo FROM storage.objects o
        WHERE o.bucket_id='os-evidencias' AND o.name=p_evidencia_path
          AND o.owner_id=ator::text AND split_part(o.name,'/',1)=ator::text
          AND split_part(o.name,'/',2)=v_os.id::text
          AND o.metadata->>'mimetype' IN ('image/jpeg','image/png','image/webp','application/pdf')
        FOR SHARE;
        IF NOT FOUND OR EXISTS (SELECT FROM public.eventos_vida_anexos WHERE storage_path=p_evidencia_path) THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Envie uma evidência nova para esta OS.';
        END IF;
    ELSIF p_status = 'concluida' THEN
        IF etapa_anterior <> 'resolvida' OR v_os.resolucao_evidencia_path IS NULL THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A OS precisa estar Resolvida com evidência antes da conclusão.';
        END IF;
        solucao := v_os.observacao_final;
    ELSIF p_status IS NULL OR etapa_anterior = 'resolvida' OR p_status NOT IN (
        'aberta','triagem','em_execucao','aguardando_peca','aguardando_terceiro','aguardando_validacao'
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transição inválida para tratativa.';
    END IF;

    momento := clock_timestamp();
    PERFORM set_config('trz.tratativa_ordem', v_os.id::text, true);
    UPDATE public.ordens_trabalho SET status=destino,
        responsavel_id=coalesce(responsavel_id, ator),
        data_inicio=CASE WHEN destino<>'aberta' THEN coalesce(data_inicio,momento) ELSE data_inicio END,
        resolvida_em=CASE WHEN p_status='resolvida' THEN momento ELSE resolvida_em END,
        resolvida_por=CASE WHEN p_status='resolvida' THEN ator ELSE resolvida_por END,
        resolucao_evidencia_path=CASE WHEN p_status='resolvida' THEN p_evidencia_path ELSE resolucao_evidencia_path END,
        observacao_final=CASE WHEN p_status='resolvida' THEN solucao ELSE observacao_final END,
        concluida_por=CASE WHEN p_status='concluida' THEN ator ELSE concluida_por END,
        data_conclusao=CASE WHEN p_status='concluida' THEN momento ELSE data_conclusao END
    WHERE id=v_os.id;
    PERFORM set_config('trz.tratativa_ordem', coalesce(flag_anterior, ''), true);

    metadados := jsonb_strip_nulls(jsonb_build_object('tipo','tratativa','solucao',solucao,
        'status_anterior',etapa_anterior,'status_novo',p_status,
        'evidencia_path',CASE WHEN p_status='resolvida' THEN p_evidencia_path END));
    INSERT INTO public.ordem_trabalho_historico (
        ordem_id,status_anterior,status_novo,observacao,usuario_id,metadata,criado_em
    ) VALUES (v_os.id,etapa_anterior,p_status,tratativa,ator,metadados,momento);
    INSERT INTO public.eventos_vida (
        veiculo_id,setor_id,modulo_id,tipo_evento,titulo,descricao,origem_tipo,origem_id,km,usuario_id,data_evento,metadata
    ) VALUES (v_os.veiculo_id,v_os.setor_id,v_os.modulo_id,'ordem_servico_tratativa',
        'OS #'||v_os.numero||' - tratativa registrada',tratativa,'ordem_servico',v_os.id,v_os.km_abertura,
        ator,momento,metadados || jsonb_build_object('numero',v_os.numero))
    RETURNING id INTO evento;
    IF p_status='resolvida' THEN
        INSERT INTO public.eventos_vida_anexos (evento_id,storage_path,nome_original,mime_type,tamanho_bytes,descricao)
        VALUES (evento,p_evidencia_path,split_part(p_evidencia_path,'/',3),arquivo.metadata->>'mimetype',
            (arquivo.metadata->>'size')::integer,'Evidência da resolução da OS');
    END IF;
    RETURN QUERY SELECT v_os.id,p_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.registrar_tratativa_os(
    p_ordem_id uuid, p_status text, p_tratativa text, p_solucao text DEFAULT NULL
)
RETURNS TABLE (ordem_id uuid, status_atual text)
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
    SELECT * FROM public.registrar_tratativa_os(p_ordem_id,p_status,p_tratativa,p_solucao,NULL::text);
$$;
REVOKE ALL ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_tratativa_os(uuid,text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.registrar_historico_ordem_servico()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_usuario UUID;
BEGIN

    -- A RPC registra a tratativa e o evento com os detalhes e a evidência.
    IF TG_OP = 'UPDATE' AND current_setting('trz.tratativa_ordem', true) = NEW.id::text THEN
        RETURN NEW;
    END IF;

    v_usuario := COALESCE(
        auth.uid(),
        NEW.concluida_por,
        NEW.responsavel_id,
        NEW.aberta_por
    );

    -- ========================================================
    -- ABERTURA
    -- ========================================================

    IF TG_OP = 'INSERT' THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            observacao,
            usuario_id,
            metadata
        )
        VALUES (
            NEW.id,
            NULL,
            NEW.status,
            'OS aberta.',
            v_usuario,
            jsonb_build_object(
                'origem_tipo',
                NEW.origem_tipo,
                'prioridade',
                NEW.prioridade
            )
        );


        INSERT INTO eventos_vida (
            veiculo_id,
            setor_id,
            modulo_id,
            tipo_evento,
            titulo,
            descricao,
            origem_tipo,
            origem_id,
            km,
            usuario_id,
            data_evento,
            metadata
        )
        VALUES (
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            'ordem_servico_aberta',
            'OS #' || NEW.numero::TEXT || ' - ' || NEW.titulo,
            NEW.descricao,
            'ordem_servico',
            NEW.id,
            NEW.km_abertura,
            v_usuario,
            NOW(),
            jsonb_build_object(
                'numero',
                NEW.numero,
                'status',
                NEW.status,
                'prioridade',
                NEW.prioridade,
                'origem_tipo',
                NEW.origem_tipo
            )
        );

        RETURN NEW;
    END IF;


    -- ========================================================
    -- ALTERACAO DE STATUS
    -- ========================================================

    IF OLD.status IS DISTINCT FROM NEW.status THEN

        INSERT INTO ordem_trabalho_historico (
            ordem_id,
            status_anterior,
            status_novo,
            observacao,
            usuario_id,
            metadata
        )
        VALUES (
            NEW.id,
            OLD.status,
            NEW.status,
            'Status da OS alterado.',
            v_usuario,
            jsonb_build_object(
                'status_anterior',
                OLD.status,
                'status_novo',
                NEW.status
            )
        );


        INSERT INTO eventos_vida (
            veiculo_id,
            setor_id,
            modulo_id,
            tipo_evento,
            titulo,
            descricao,
            origem_tipo,
            origem_id,
            km,
            usuario_id,
            data_evento,
            metadata
        )
        VALUES (
            NEW.veiculo_id,
            NEW.setor_id,
            NEW.modulo_id,
            'ordem_servico_status',
            'OS #' || NEW.numero::TEXT || ' - status atualizado',
            NEW.titulo,
            'ordem_servico',
            NEW.id,
            NEW.km_abertura,
            v_usuario,
            NOW(),
            jsonb_build_object(
                'numero',
                NEW.numero,
                'status_anterior',
                OLD.status,
                'status_novo',
                NEW.status
            )
        );

    END IF;

    RETURN NEW;
END;
$$;


COMMIT;
