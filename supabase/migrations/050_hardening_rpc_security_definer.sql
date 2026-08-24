-- Hardening aditivo das functions public antes da exposicao em staging.
-- A politica e deny by default: nenhuma function e executavel por PUBLIC/anon.

BEGIN;

CREATE OR REPLACE FUNCTION public.listar_pendencias_ativas_checklist(
    p_veiculo_id UUID
)
RETURNS TABLE (
    ordem_id UUID,
    ordem_numero BIGINT,
    modulo_id UUID,
    modulo_codigo TEXT,
    modulo_nome TEXT,
    item_id UUID,
    item_nome TEXT,
    defeito_id UUID,
    defeito_nome TEXT,
    status_ordem TEXT,
    bloqueia_veiculo BOOLEAN,
    contexto_chave JSONB,
    criado_em TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    IF auth.uid() IS NULL OR public.get_user_perfil() IS NULL THEN
        RAISE EXCEPTION 'Usuario autenticado e ativo obrigatorio.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        ordem.id,
        ordem.numero,
        ordem.modulo_id,
        modulo.codigo,
        modulo.nome,
        COALESCE(
            resposta.item_id,
            ordem.item_id,
            NULLIF(item_os.metadata ->> 'item_id', '')::UUID
        ) AS item_id,
        COALESCE(
            item.nome,
            item_os.metadata ->> 'item_nome',
            'Item'
        ) AS item_nome,
        item_os.defeito_id,
        defeito.nome AS defeito_nome,
        ordem.status,
        ordem.bloqueia_veiculo,
        public.contexto_tecnico_item_os(item_os.id),
        ordem.criado_em
    FROM public.ordens_trabalho ordem
    JOIN public.ordem_servico_itens item_os
      ON item_os.ordem_id = ordem.id
    LEFT JOIN public.checklist_respostas resposta
      ON resposta.id = item_os.checklist_resposta_id
    LEFT JOIN public.checklist_items item
      ON item.id = COALESCE(
          resposta.item_id,
          ordem.item_id,
          NULLIF(item_os.metadata ->> 'item_id', '')::UUID
      )
    LEFT JOIN public.manutencao_defeitos defeito
      ON defeito.id = item_os.defeito_id
    LEFT JOIN public.modulos modulo
      ON modulo.id = ordem.modulo_id
    WHERE ordem.veiculo_id = p_veiculo_id
      AND ordem.status NOT IN ('concluida', 'cancelada')
      AND item_os.defeito_id IS NOT NULL
      AND COALESCE(
          resposta.item_id,
          ordem.item_id,
          NULLIF(item_os.metadata ->> 'item_id', '')::UUID
      ) IS NOT NULL
    ORDER BY
        ordem.criado_em,
        ordem.numero,
        item_nome,
        defeito_nome;
END;
$function$;

CREATE OR REPLACE FUNCTION public.listar_fotos_base_faltantes(
    p_checklist_id UUID
)
RETURNS TABLE (
    slot_id UUID,
    codigo TEXT,
    nome TEXT,
    ordem SMALLINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
    IF auth.uid() IS NULL OR public.get_user_perfil() IS NULL THEN
        RAISE EXCEPTION 'Usuario autenticado e ativo obrigatorio.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY
    SELECT
        slot.id,
        slot.codigo,
        slot.nome,
        slot.ordem
    FROM public.checklists checklist
    JOIN public.checklist_perfis perfil
      ON perfil.id = checklist.checklist_perfil_id
    JOIN public.checklist_perfil_foto_slots slot
      ON slot.perfil_id = perfil.id
     AND slot.ativo = TRUE
     AND slot.obrigatoria = TRUE
    LEFT JOIN public.checklist_fotos_base foto_base
      ON foto_base.checklist_id = checklist.id
     AND foto_base.slot_id = slot.id
    WHERE checklist.id = p_checklist_id
      AND checklist.tipo::TEXT IN ('base', 'inicial')
      AND foto_base.id IS NULL
    ORDER BY slot.ordem;
END;
$function$;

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

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public
FROM PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- RPCs chamadas diretamente pela aplicacao autenticada.
GRANT EXECUTE ON FUNCTION public.abrir_ciclo_custodia(UUID, UUID, UUID, UUID, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.associar_foto_base_checklist(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.atribuir_perfil_checklist_veiculo(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.carregar_avarias_visuais_checklist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.carregar_documentos_checklist(UUID, UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.carregar_fila_operacional_modulo(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.configurar_plano_revisao_cavalo(UUID, UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirmar_checklist_offline(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.criar_os_manutencao_v2(UUID, TEXT, TEXT, UUID, UUID, TEXT, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, BOOLEAN, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.diagnosticar_configuracao_perfis_checklist() TO authenticated;
GRANT EXECUTE ON FUNCTION public.encerrar_ciclo_custodia(UUID, INTEGER, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.estabelecer_base_rotinas_checklist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.estabelecer_base_rotinas_checklist_offline(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_custodias_abertas_retorno() TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_fotos_base_faltantes(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_pendencias_ativas_checklist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preparar_retorno_custodia(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preparar_transferencia_custodia(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.processar_roteamento_checklist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.recalcular_rotina_veiculo(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_acompanhamento_frota_os(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_avarias_visuais_checklist(UUID, BOOLEAN, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_execucao_rotina(UUID, INTEGER, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_marco_checklist_continuo(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_marco_checklist_continuo_offline(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_marco_revisao_cavalo(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_retorno_custodia(UUID, INTEGER, BOOLEAN, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_snapshot_documental_checklist(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_tratativa_os(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remover_checklist_rollback(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_validacao_pendencia_checklist(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transferir_ciclo_custodia(UUID, UUID, UUID, BOOLEAN, INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transferir_ciclo_custodia_comparativo(UUID, UUID, UUID, BOOLEAN, INTEGER, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_pode_modulo_codigo(TEXT, TEXT) TO authenticated;

-- Helpers executados pelas policies RLS como usuario authenticated.
GRANT EXECUTE ON FUNCTION public.get_user_perfil() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_frota() TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_pode_catalogo_manutencao(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_pode_modulo_id(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_tem_modulo_codigo(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_tem_modulo_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_tem_modulo_id(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.usuario_tem_setor(UUID) TO authenticated;

COMMIT;
