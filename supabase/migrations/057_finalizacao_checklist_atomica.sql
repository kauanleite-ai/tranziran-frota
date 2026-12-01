BEGIN;

ALTER TABLE public.checklists
    ADD COLUMN finalizacao_hash text,
    ADD COLUMN finalizacao_resultado jsonb,
    ADD CONSTRAINT checklist_finalizacao_coerente CHECK (
        (finalizacao_hash IS NULL) = (finalizacao_resultado IS NULL)
    );

CREATE OR REPLACE FUNCTION public.persistir_finalizacao_checklist(
    p_ator uuid, p_hash text, p_dados jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    ficha public.checklists%ROWTYPE;
    anterior public.checklists%ROWTYPE;
    veiculo public.veiculos%ROWTYPE;
    bloco jsonb;
    resposta public.checklist_respostas%ROWTYPE;
    foto public.checklist_fotos%ROWTYPE;
    pneu public.checklist_resposta_pneus%ROWTYPE;
    ultima_foto text;
    defeito uuid;
    slot uuid;
    vinculo uuid;
    motorista_atual uuid;
    dia date;
    natureza text;
    origem public.veiculo_estado_historico.origem%TYPE;
    ordens jsonb;
    solicitacao jsonb;
    pendencia_id uuid;
    validacoes jsonb := '[]';
    resultado jsonb;
BEGIN
    IF p_ator IS NULL OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR NOT EXISTS (
        SELECT FROM public.usuarios_perfis WHERE user_id = p_ator AND ativo
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Operação de checklist sem usuário ativo.';
    END IF;
    PERFORM set_config('request.jwt.claim.sub', p_ator::text, true);
    ficha := jsonb_populate_record(NULL::public.checklists, p_dados->'checklist');
    IF ficha.id IS NULL OR ficha.veiculo_id IS NULL THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Identificação da tentativa obrigatória.';
    END IF;

    -- O lock existe durante toda a transação e não depende do processo da aplicação.
    PERFORM pg_advisory_xact_lock(hashtextextended(ficha.id::text, 917));
    SELECT * INTO anterior FROM public.checklists
    WHERE id = ficha.id OR (ficha.offline_operation_id IS NOT NULL
                           AND offline_operation_id = ficha.offline_operation_id)
    ORDER BY (id = ficha.id) DESC LIMIT 1;
    IF FOUND THEN
        IF anterior.id <> ficha.id OR anterior.responsavel_id <> p_ator THEN
            RAISE EXCEPTION 'CHECKLIST_CONFLICT: tentativa de finalização divergente.';
        END IF;
        IF anterior.finalizacao_hash = p_hash AND anterior.finalizacao_resultado IS NOT NULL THEN
            RETURN anterior.finalizacao_resultado || jsonb_build_object('idempotentReplay', true);
        END IF;
        IF anterior.finalizacao_hash IS NULL AND ficha.offline_operation_id IS NOT NULL
           AND anterior.offline_operation_id = ficha.offline_operation_id
           AND anterior.offline_payload_hash = ficha.offline_payload_hash
           AND anterior.offline_sync_status = 'COMPLETED' THEN
            RETURN jsonb_build_object('checklistId', anterior.id, 'ordensGeradas', '[]'::jsonb,
                'validacoesPendencias', '[]'::jsonb, 'dataProximaAuditoria', null, 'idempotentReplay', true);
        END IF;
        RAISE EXCEPTION 'CHECKLIST_CONFLICT: tentativa de finalização divergente.';
    END IF;

    SELECT * INTO veiculo FROM public.veiculos WHERE id = ficha.veiculo_id FOR UPDATE;
    IF NOT FOUND OR ficha.checklist_perfil_id IS DISTINCT FROM veiculo.checklist_perfil_id
       OR NOT public.usuario_tem_acesso_perfil_checklist(ficha.checklist_perfil_id) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Veículo fora do perfil autorizado.';
    END IF;
    IF ficha.offline_operation_id IS NOT NULL
       AND ficha.offline_km_baseline IS DISTINCT FROM veiculo.km_atual THEN
        RAISE EXCEPTION 'OFFLINE_CONFLICT_KM: KM remoto mudou desde o snapshot.';
    END IF;
    IF ficha.motorista_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.motoristas WHERE id = ficha.motorista_id AND status = 'ativo'
    ) THEN
        RAISE EXCEPTION 'Motorista informado não está ativo ou não existe.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(coalesce(p_dados->'caminhos_fotos', '[]')) AS fotos(caminho)
        WHERE split_part(fotos.caminho, '/', 1) <> ficha.veiculo_id::text
           OR right(split_part(fotos.caminho, '/', 2), 37) <> '-' || ficha.id::text
           OR NOT EXISTS (SELECT FROM storage.objects o WHERE o.name = fotos.caminho
               AND o.bucket_id = 'checklist-fotos' AND o.owner_id = p_ator::text)
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
            MESSAGE = 'Uma ou mais evidências não pertencem a esta tentativa de checklist.';
    END IF;

    natureza := CASE ficha.tipo::text
        WHEN 'base' THEN 'inicial' WHEN 'saida' THEN 'operacional'
        WHEN 'retorno' THEN 'operacional' ELSE ficha.tipo::text END;
    origem := CASE natureza WHEN 'inicial' THEN 'checklist_base'
        WHEN 'periodico' THEN 'checklist_periodico' ELSE 'checklist_operacional' END;
    INSERT INTO public.checklists (
        id, veiculo_id, motorista_id, template_version_id, checklist_perfil_id, contexto_id, tipo,
        status, km, observacoes_gerais, responsavel_id, data_inicio, data_conclusao, latitude, longitude,
        offline_operation_id, offline_payload_hash, offline_snapshot_version, offline_snapshot_at,
        offline_km_baseline, offline_sync_status
    ) VALUES (
        ficha.id, ficha.veiculo_id, ficha.motorista_id, ficha.template_version_id,
        ficha.checklist_perfil_id, ficha.contexto_id, ficha.tipo, 'concluido', ficha.km,
        ficha.observacoes_gerais, p_ator, coalesce(ficha.data_inicio, now()), coalesce(ficha.data_conclusao, now()),
        ficha.latitude, ficha.longitude, ficha.offline_operation_id, ficha.offline_payload_hash,
        ficha.offline_snapshot_version, ficha.offline_snapshot_at, ficha.offline_km_baseline,
        CASE WHEN ficha.offline_operation_id IS NOT NULL THEN 'PROCESSING' ELSE NULL END
    );

    FOR bloco IN SELECT value FROM jsonb_array_elements(coalesce(p_dados->'fotos_base', '[]'))
    LOOP
        foto := jsonb_populate_record(NULL::public.checklist_fotos, bloco);
        slot := (bloco->>'slot_id')::uuid;
        INSERT INTO public.checklist_fotos (checklist_id, storage_path, nome_original,
            tamanho_bytes, mime_type, descricao, enviado_por)
        VALUES (ficha.id, foto.storage_path, foto.nome_original, foto.tamanho_bytes, foto.mime_type,
            'Foto-base do estado inicial do equipamento', p_ator) RETURNING id INTO foto.id;
        INSERT INTO public.checklist_fotos_base (checklist_id, slot_id, foto_id, criado_por)
        VALUES (ficha.id, slot, foto.id, p_ator);
    END LOOP;
    IF natureza = 'inicial' AND EXISTS (SELECT FROM public.listar_fotos_base_faltantes(ficha.id)) THEN
        RAISE EXCEPTION 'Checklist-base não possui todas as fotos obrigatórias.';
    END IF;

    IF p_dados->'avarias' IS NOT NULL THEN
        PERFORM public.registrar_avarias_visuais_checklist(ficha.id,
            (p_dados->'avarias'->>'possui_avarias')::boolean, p_dados->'avarias'->'avarias');
    END IF;

    FOR bloco IN SELECT value FROM jsonb_array_elements(p_dados->'respostas')
    LOOP
        resposta := jsonb_populate_record(NULL::public.checklist_respostas, bloco);
        IF NOT EXISTS (
            SELECT FROM public.checklist_items i JOIN public.checklist_categorias c ON c.id = i.categoria_id
            WHERE i.id = resposta.item_id AND c.template_version_id = ficha.template_version_id
        ) THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Item não pertence ao template do checklist.';
        END IF;
        INSERT INTO public.checklist_respostas (checklist_id, item_id, resposta, observacao, gera_ocorrencia)
        VALUES (ficha.id, resposta.item_id, resposta.resposta, resposta.observacao, false)
        RETURNING id INTO resposta.id;

        INSERT INTO public.checklist_resposta_defeitos (resposta_id, defeito_id, ordem, contexto)
        SELECT resposta.id, id::uuid, ordem::integer, coalesce(bloco->'defeitos_contexto'->id, '{}')
        FROM jsonb_array_elements_text(coalesce(bloco->'defeito_ids', '[]')) WITH ORDINALITY AS d(id, ordem);

        FOR pneu IN SELECT * FROM jsonb_populate_recordset(NULL::public.checklist_resposta_pneus,
            coalesce(bloco->'pneus', '[]'))
        LOOP
            INSERT INTO public.checklist_resposta_pneus (resposta_id, defeito_id, lado, eixo, posicao, ordem)
            VALUES (resposta.id, pneu.defeito_id, pneu.lado, pneu.eixo, pneu.posicao, pneu.ordem);
        END LOOP;

        ultima_foto := NULL;
        FOR foto IN SELECT * FROM jsonb_populate_recordset(NULL::public.checklist_fotos,
            coalesce(bloco->'fotos', '[]'))
        LOOP
            INSERT INTO public.checklist_fotos (checklist_id, resposta_id, storage_path, nome_original,
                tamanho_bytes, mime_type, enviado_por)
            VALUES (ficha.id, resposta.id, foto.storage_path, foto.nome_original,
                foto.tamanho_bytes, foto.mime_type, p_ator);
            ultima_foto := foto.storage_path;
        END LOOP;

        IF resposta.resposta IS NOT NULL THEN
            INSERT INTO public.veiculo_estado_atual (veiculo_id, item_id, resposta,
                observacao, ultima_foto_path, atualizado_por_checklist_id, data_atualizacao, quem_atualizou)
            VALUES (ficha.veiculo_id, resposta.item_id, resposta.resposta,
                resposta.observacao, ultima_foto, ficha.id, now(), p_ator)
            ON CONFLICT (veiculo_id, item_id) DO UPDATE SET
                resposta = EXCLUDED.resposta, observacao = EXCLUDED.observacao,
                ultima_foto_path = EXCLUDED.ultima_foto_path, data_atualizacao = EXCLUDED.data_atualizacao,
                atualizado_por_checklist_id = EXCLUDED.atualizado_por_checklist_id, quem_atualizou = p_ator;

            INSERT INTO public.veiculo_estado_historico (veiculo_id, item_id, resposta_nova,
                observacao_nova, foto_nova_path, origem, checklist_id, quem_alterou)
            VALUES (ficha.veiculo_id, resposta.item_id, resposta.resposta, resposta.observacao,
                ultima_foto, origem, ficha.id, p_ator);
        END IF;
    END LOOP;

    IF ficha.motorista_id IS NOT NULL THEN
        SELECT v.id, v.motorista_id INTO vinculo, motorista_atual
        FROM public.veiculo_motorista_vinculos v WHERE v.veiculo_id = ficha.veiculo_id AND v.ativo
        ORDER BY v.data_inicio DESC LIMIT 1;
        IF motorista_atual IS DISTINCT FROM ficha.motorista_id THEN
            dia := (now() AT TIME ZONE 'UTC')::date;
            UPDATE public.veiculo_motorista_vinculos SET ativo = false, data_fim = dia
            WHERE id = vinculo;
            INSERT INTO public.veiculo_motorista_vinculos (veiculo_id, motorista_id, data_inicio, ativo)
            VALUES (ficha.veiculo_id, ficha.motorista_id, dia, true);
        END IF;
    END IF;

    PERFORM public.registrar_snapshot_documental_checklist(ficha.id);
    SELECT coalesce(jsonb_agg(to_jsonb(o)), '[]') INTO ordens
    FROM public.processar_roteamento_checklist(ficha.id) o;

    FOR solicitacao IN SELECT value FROM jsonb_array_elements(coalesce(p_dados->'pendencias_validacao', '[]'))
    LOOP
        SELECT h.id INTO pendencia_id FROM public.checklist_pendencias_herdadas h
        WHERE h.checklist_id = ficha.id AND h.resposta_id IS NULL
          AND h.ordem_id = (solicitacao->>'ordem_id')::uuid
          AND h.item_id = (solicitacao->>'item_id')::uuid
          AND h.defeito_id = (solicitacao->>'defeito_id')::uuid
          AND h.contexto_chave = coalesce(solicitacao->'contexto_chave', '{}')
        LIMIT 1;
        IF pendencia_id IS NULL THEN
            validacoes := validacoes || jsonb_build_array(jsonb_build_object(
                'ordem_id', solicitacao->>'ordem_id', 'status', 'erro', 'erro', 'Snapshot da pendência não localizado.'));
        ELSE
            BEGIN
                PERFORM public.solicitar_validacao_pendencia_checklist(pendencia_id, solicitacao->>'observacao');
                validacoes := validacoes || jsonb_build_array(jsonb_build_object(
                    'ordem_id', solicitacao->>'ordem_id', 'status', 'solicitada'));
            EXCEPTION WHEN raise_exception OR insufficient_privilege THEN
                validacoes := validacoes || jsonb_build_array(jsonb_build_object(
                    'ordem_id', solicitacao->>'ordem_id', 'status', 'erro', 'A solicitação não foi registrada.'));
            END;
        END IF;
    END LOOP;

    IF natureza = 'inicial' THEN
        IF ficha.offline_operation_id IS NULL THEN
            PERFORM public.estabelecer_base_rotinas_checklist(ficha.id);
        ELSE
            PERFORM public.estabelecer_base_rotinas_checklist_offline(ficha.id);
        END IF;
    ELSE
        IF ficha.offline_operation_id IS NULL THEN
            PERFORM public.registrar_marco_checklist_continuo(ficha.id);
        ELSE
            PERFORM public.registrar_marco_checklist_continuo_offline(ficha.id);
        END IF;
    END IF;
    IF ficha.offline_operation_id IS NOT NULL THEN
        PERFORM public.confirmar_checklist_offline(ficha.id, ficha.offline_operation_id, ficha.offline_payload_hash);
    END IF;

    resultado := jsonb_build_object('checklistId', ficha.id, 'ordensGeradas', ordens,
        'validacoesPendencias', validacoes, 'idempotentReplay', false,
        'dataProximaAuditoria', (SELECT data_proxima_auditoria FROM public.veiculos
            WHERE id = ficha.veiculo_id AND natureza <> 'operacional'));
    UPDATE public.checklists SET finalizacao_hash = p_hash, finalizacao_resultado = resultado
    WHERE id = ficha.id;
    RETURN resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.persistir_finalizacao_checklist(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.persistir_finalizacao_checklist(uuid, text, jsonb) TO service_role;

-- A API de Storage realiza a remoção física. A consulta só devolve arquivos
-- da tentativa/autor que continuam sem referência após um rollback confirmado.
CREATE FUNCTION public.fotos_checklist_revertido(
    p_ator uuid, p_tentativa uuid, p_veiculo uuid, p_paths text[]
)
RETURNS text[]
LANGUAGE sql SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT coalesce(array_agg(o.name), ARRAY[]::text[])
    FROM storage.objects o
    WHERE o.bucket_id = 'checklist-fotos' AND o.owner_id = p_ator::text
      AND o.name = ANY(p_paths)
      AND split_part(o.name, '/', 1) = p_veiculo::text
      AND right(split_part(o.name, '/', 2), 37) = '-' || p_tentativa::text
      AND NOT EXISTS (SELECT FROM public.checklists c WHERE c.id = p_tentativa)
      AND NOT EXISTS (SELECT FROM public.checklist_fotos f WHERE f.storage_path = o.name);
$$;
REVOKE ALL ON FUNCTION public.fotos_checklist_revertido(uuid, uuid, uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fotos_checklist_revertido(uuid, uuid, uuid, text[]) TO service_role;

-- A rotina interna só é chamada por funções que verificaram o escopo.
CREATE SCHEMA IF NOT EXISTS trz_privado;
REVOKE ALL ON SCHEMA trz_privado FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION trz_privado.recalcular_rotina_veiculo(
    p_rotina_veiculo_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_tipo TEXT;
    v_intervalo_dias INTEGER;
    v_intervalo_km INTEGER;
    v_base_data TIMESTAMPTZ;
    v_base_km INTEGER;
    v_modulo_gestor_id UUID;
    v_modulo_executor_id UUID;
BEGIN
    SELECT
        rotina.periodicidade_tipo,
        COALESCE(rotina_veiculo.intervalo_dias_override, rotina.intervalo_dias),
        COALESCE(rotina_veiculo.intervalo_km_override, rotina.intervalo_km),
        COALESCE(rotina_veiculo.ultima_execucao_em, rotina_veiculo.base_calculo_em),
        COALESCE(rotina_veiculo.ultima_execucao_km, rotina_veiculo.base_calculo_km),
        rotina.modulo_gestor_id,
        rotina.modulo_executor_id
    INTO
        v_tipo,
        v_intervalo_dias,
        v_intervalo_km,
        v_base_data,
        v_base_km,
        v_modulo_gestor_id,
        v_modulo_executor_id
    FROM public.rotinas_veiculo rotina_veiculo
    JOIN public.rotinas_preventivas rotina
      ON rotina.id = rotina_veiculo.rotina_id
    WHERE rotina_veiculo.id = p_rotina_veiculo_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rotina do veiculo nao encontrada.';
    END IF;

    IF v_tipo = 'dias' THEN
        UPDATE public.rotinas_veiculo
        SET
            proxima_execucao_em = CASE
                WHEN v_intervalo_dias IS NOT NULL AND v_base_data IS NOT NULL
                THEN v_base_data + make_interval(days => v_intervalo_dias)
                ELSE NULL
            END,
            proxima_execucao_km = NULL,
            atualizado_em = NOW()
        WHERE id = p_rotina_veiculo_id;
    ELSE
        UPDATE public.rotinas_veiculo
        SET
            proxima_execucao_km = CASE
                WHEN v_intervalo_km IS NOT NULL AND v_base_km IS NOT NULL
                THEN v_base_km + v_intervalo_km
                ELSE NULL
            END,
            proxima_execucao_em = NULL,
            atualizado_em = NOW()
        WHERE id = p_rotina_veiculo_id;
    END IF;
END;
$function$;
REVOKE ALL ON FUNCTION trz_privado.recalcular_rotina_veiculo(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.recalcular_rotina_veiculo(
    p_rotina_veiculo_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
    v_tipo TEXT;
    v_intervalo_dias INTEGER;
    v_intervalo_km INTEGER;
    v_base_data TIMESTAMPTZ;
    v_base_km INTEGER;
    v_modulo_gestor_id UUID;
    v_modulo_executor_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Usuario nao autenticado.'
            USING ERRCODE = '42501';
    END IF;

    SELECT
        rotina.periodicidade_tipo,
        COALESCE(rotina_veiculo.intervalo_dias_override, rotina.intervalo_dias),
        COALESCE(rotina_veiculo.intervalo_km_override, rotina.intervalo_km),
        COALESCE(rotina_veiculo.ultima_execucao_em, rotina_veiculo.base_calculo_em),
        COALESCE(rotina_veiculo.ultima_execucao_km, rotina_veiculo.base_calculo_km),
        rotina.modulo_gestor_id,
        rotina.modulo_executor_id
    INTO
        v_tipo,
        v_intervalo_dias,
        v_intervalo_km,
        v_base_data,
        v_base_km,
        v_modulo_gestor_id,
        v_modulo_executor_id
    FROM public.rotinas_veiculo rotina_veiculo
    JOIN public.rotinas_preventivas rotina
      ON rotina.id = rotina_veiculo.rotina_id
    WHERE rotina_veiculo.id = p_rotina_veiculo_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rotina do veiculo nao encontrada.';
    END IF;

    IF NOT (
        COALESCE(public.get_user_perfil() = 'admin', FALSE)
        OR COALESCE(
            public.usuario_tem_modulo_id(v_modulo_gestor_id, 'editar'),
            FALSE
        )
        OR (
            v_modulo_executor_id IS NOT NULL
            AND COALESCE(
                public.usuario_tem_modulo_id(v_modulo_executor_id, 'editar'),
                FALSE
            )
        )
    ) THEN
        RAISE EXCEPTION 'Usuario sem permissao para recalcular esta rotina.'
            USING ERRCODE = '42501';
    END IF;

    PERFORM trz_privado.recalcular_rotina_veiculo(p_rotina_veiculo_id);
END;
$function$;

CREATE OR REPLACE FUNCTION
    public.estabelecer_base_rotinas_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_veiculo_id UUID;

    v_km INTEGER;

    v_data TIMESTAMPTZ;

    v_tipo TEXT;

    v_status TEXT;

    v_responsavel_id UUID;

    v_checklist_perfil_id UUID;

    v_veiculo_perfil_id UUID;

    v_modulo_controlador_id UUID;

    v_intervalo_dias INTEGER;

    v_km_atual INTEGER;

    v_quantidade INTEGER :=
        0;

    v_rotina RECORD;

BEGIN

    -- ========================================================
    -- AUTENTICACAO
    -- ========================================================

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    -- ========================================================
    -- CARREGAR CHECKLIST + VEICULO
    -- ========================================================

    SELECT

        c.veiculo_id,

        c.km,

        COALESCE(
            c.data_conclusao,
            c.data_inicio,
            NOW()
        ),

        c.tipo::TEXT,

        c.status::TEXT,

        c.responsavel_id,

        c.checklist_perfil_id,

        v.checklist_perfil_id

    INTO

        v_veiculo_id,

        v_km,

        v_data,

        v_tipo,

        v_status,

        v_responsavel_id,

        v_checklist_perfil_id,

        v_veiculo_perfil_id

    FROM checklists c

    JOIN veiculos v
      ON v.id =
        c.veiculo_id

    WHERE c.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    -- ========================================================
    -- SOMENTE CHECKLIST FINALIZADO
    -- ========================================================

    IF v_status IS DISTINCT FROM
        'concluido'
    THEN

        RAISE EXCEPTION
            'O checklist precisa estar concluido para estabelecer o marco das rotinas.';

    END IF;


    -- ========================================================
    -- SOMENTE BASE / INICIAL
    -- ========================================================

    IF v_tipo NOT IN (
        'base',
        'inicial'
    ) THEN

        RAISE EXCEPTION
            'Somente checklist base/inicial pode estabelecer o marco das rotinas.';

    END IF;


    -- ========================================================
    -- PERFIL EXPLICITO
    -- ========================================================

    IF v_veiculo_perfil_id IS NULL THEN

        RAISE EXCEPTION
            'Veiculo sem perfil de checklist configurado.';

    END IF;


    IF
        v_checklist_perfil_id IS NOT NULL

        AND v_checklist_perfil_id
            IS DISTINCT FROM
            v_veiculo_perfil_id
    THEN

        RAISE EXCEPTION
            'O perfil do checklist nao corresponde ao perfil atual do veiculo.';

    END IF;


    SELECT

        cp.controlador_modulo_id,

        cp.intervalo_dias

    INTO

        v_modulo_controlador_id,

        v_intervalo_dias

    FROM checklist_perfis cp

    WHERE cp.id =
        v_veiculo_perfil_id

      AND cp.ativo =
        TRUE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Perfil de checklist nao encontrado ou inativo.';

    END IF;


    -- ========================================================
    -- AUTORIZACAO
    --
    -- O responsavel que acabou de concluir o checklist pode
    -- registrar o marco do proprio checklist.
    --
    -- Administrador/controlador com permissao de editar tambem
    -- pode reprocessar o marco de forma idempotente.
    -- ========================================================

    IF NOT (
        (v_responsavel_id = auth.uid()
         AND public.usuario_tem_acesso_perfil_checklist(v_veiculo_perfil_id))
        OR coalesce(public.get_user_perfil() = 'admin', false)
        OR coalesce(public.usuario_tem_modulo_id(v_modulo_controlador_id, 'editar'), false)
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501',
            MESSAGE = 'Usuario sem permissao para estabelecer o marco deste checklist.';
    END IF;

    -- ========================================================
    -- SINCRONIZAR ROTINAS DO PERFIL
    -- ========================================================

    PERFORM sincronizar_rotinas_veiculo(

        v_veiculo_id,

        v_data,

        v_km
    );


    -- ========================================================
    -- BASE IMUTAVEL
    --
    -- COALESCE impede que um novo processamento reinicie
    -- a periodicidade que ja possui base.
    -- ========================================================

    UPDATE rotinas_veiculo

    SET

        base_calculo_em =
            COALESCE(
                base_calculo_em,
                v_data
            ),

        base_calculo_km =
            COALESCE(
                base_calculo_km,
                v_km
            ),

        atualizado_em =
            NOW()

    WHERE veiculo_id =
        v_veiculo_id

      AND ativo =
        TRUE;


    -- ========================================================
    -- RECALCULAR PROXIMAS EXECUCOES
    -- ========================================================

    FOR v_rotina IN

        SELECT rv.id

        FROM rotinas_veiculo rv

        WHERE rv.veiculo_id =
            v_veiculo_id

          AND rv.ativo =
            TRUE

    LOOP

        PERFORM trz_privado.recalcular_rotina_veiculo(
            v_rotina.id
        );


        v_quantidade :=
            v_quantidade +
            1;

    END LOOP;


    -- ========================================================
    -- KM CONFIAVEL DO CHECKLIST-BASE
    --
    -- NAO chama atualizar_km_veiculo(), pois aquela funcao
    -- exige permissao operacional de edicao do modulo.
    --
    -- Aqui a autorizacao esta vinculada ao proprio checklist.
    -- ========================================================

    IF v_km IS NOT NULL THEN

        SELECT v.km_atual

        INTO v_km_atual

        FROM veiculos v

        WHERE v.id =
            v_veiculo_id

        FOR UPDATE;


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'Veiculo nao encontrado ao registrar KM.';

        END IF;


        IF
            v_km_atual IS NOT NULL

            AND v_km <
                v_km_atual
        THEN

            RAISE EXCEPTION
                'KM do checklist (%) e menor que o KM atual do veiculo (%).',
                v_km,
                v_km_atual;

        END IF;


        IF
            v_km_atual IS DISTINCT FROM
            v_km
        THEN

            UPDATE veiculos

            SET km_atual =
                v_km

            WHERE id =
                v_veiculo_id;

        END IF;


        -- ----------------------------------------------------
        -- HISTORICO IMUTAVEL
        --
        -- Um mesmo checklist gera no maximo um marco de KM.
        -- ----------------------------------------------------

        IF NOT EXISTS (

            SELECT 1

            FROM veiculo_km_historico h

            WHERE h.origem =
                'checklist_base'

              AND h.origem_id =
                p_checklist_id

        ) THEN

            INSERT INTO veiculo_km_historico (

                veiculo_id,

                km_anterior,

                km_novo,

                origem,

                origem_id,

                registrado_por,

                registrado_em
            )

            VALUES (

                v_veiculo_id,

                v_km_atual,

                v_km,

                'checklist_base',

                p_checklist_id,

                auth.uid(),

                NOW()
            );

        END IF;

    END IF;


    -- ========================================================
    -- MARCAR BASE DO VEICULO
    --
    -- Isso acontece SOMENTE depois que rotinas e KM foram
    -- processados dentro desta mesma transacao SQL.
    -- ========================================================

    UPDATE veiculos

    SET

        checklist_base_concluido =
            TRUE,

        data_checklist_base =
            COALESCE(
                data_checklist_base,
                v_data
            ),

        data_proxima_auditoria =
            CASE

                WHEN
                    v_intervalo_dias IS NOT NULL
                    AND v_intervalo_dias > 0

                THEN
                    v_data::DATE +
                    v_intervalo_dias

                ELSE
                    data_proxima_auditoria

            END

    WHERE id =
        v_veiculo_id;


    RETURN v_quantidade;

END;

$$;

CREATE OR REPLACE FUNCTION public.remover_checklist_rollback(
    p_checklist_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $rollback_seguro$
DECLARE
    v_usuario_id UUID;
    v_checklist_removido_id UUID;
BEGIN
    v_usuario_id := auth.uid();

    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'Usuario nao autenticado para rollback de checklist.';
    END IF;

    DELETE FROM checklists
    WHERE id = p_checklist_id
      AND responsavel_id = v_usuario_id
      AND status = 'concluido'
      AND finalizacao_resultado IS NULL
      AND criado_em >= NOW() - INTERVAL '30 minutes'
    RETURNING id
    INTO v_checklist_removido_id;

    IF v_checklist_removido_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE =
                'Checklist inexistente ou nao elegivel para rollback.';
    END IF;

    RETURN v_checklist_removido_id;
END;
$rollback_seguro$;

COMMIT;
