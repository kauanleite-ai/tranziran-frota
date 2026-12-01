-- ============================================================
-- TRZ FROTA
-- MIGRATION 051
-- HARDENING DOS PRIVILEGIOS DE TABELA NO SUPABASE CLOUD
--
-- Normaliza os grants de objetos da aplicacao no schema public.
-- A matriz abaixo consolida somente os grants explicitamente
-- declarados pelas migrations 016 e 031-043.
--
-- service_role e postgres nao sao alterados: o cliente admin da
-- aplicacao depende dos privilegios gerenciados pelo Supabase.
-- ============================================================

BEGIN;

-- Os defaults do Cloud concedem privilegios amplos em objetos novos.
-- As migrations da aplicacao sao executadas por postgres, portanto o
-- ajuste fica restrito a esse owner e ao schema public.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL PRIVILEGES ON SEQUENCES FROM PUBLIC, anon, authenticated;

-- Remove os grants amplos herdados pelos objetos ja existentes.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public
FROM PUBLIC, anon, authenticated;

REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public
FROM PUBLIC, anon, authenticated;

-- Leitura direta exigida pela aplicacao autenticada.
GRANT SELECT
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_avaria_visual_fotos,
    public.checklist_avarias_resumo,
    public.checklist_avarias_visuais,
    public.checklist_categorias,
    public.checklist_contextos,
    public.checklist_documentos_snapshot,
    public.checklist_fotos,
    public.checklist_fotos_base,
    public.checklist_item_defeitos,
    public.checklist_item_documento_regras,
    public.checklist_item_foto_politicas,
    public.checklist_items,
    public.checklist_pendencias_herdadas,
    public.checklist_perfil_contextos,
    public.checklist_perfil_foto_slots,
    public.checklist_perfis,
    public.checklist_respostas,
    public.checklist_template_versions,
    public.checklist_templates,
    public.checklists,
    public.ciclos_custodia,
    public.custodia_baselines,
    public.custodia_divergencias,
    public.custodia_movimentacoes,
    public.documento_tipos,
    public.documentos,
    public.empresas,
    public.eventos_vida,
    public.manutencao_areas,
    public.manutencao_causas,
    public.manutencao_defeitos,
    public.manutencao_grupos,
    public.manutencao_origens_os,
    public.manutencao_servicos,
    public.modulos,
    public.motoristas,
    public.ocorrencia_historico,
    public.ocorrencias,
    public.ordem_servico_itens,
    public.ordem_trabalho_historico,
    public.ordens_trabalho,
    public.planos_revisao_km,
    public.rotina_execucoes,
    public.rotinas_preventivas,
    public.rotinas_veiculo,
    public.unidades,
    public.usuario_modulos,
    public.usuarios_perfis,
    public.veiculo_checklist_perfil_historico,
    public.veiculo_estado_atual,
    public.veiculo_km_historico,
    public.veiculo_motorista_vinculos,
    public.veiculo_plano_revisao,
    public.veiculos,
    public.vw_documentos_controle,
    public.vw_revisao_cavalos,
    public.vw_rotinas_veiculo_status
TO authenticated;

-- Escrita direta exigida pelos fluxos protegidos por RLS.
GRANT INSERT
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_categorias,
    public.checklist_fotos,
    public.checklist_fotos_base,
    public.checklist_items,
    public.checklist_resposta_defeitos,
    public.checklist_resposta_pneus,
    public.checklist_respostas,
    public.checklist_template_versions,
    public.checklist_templates,
    public.checklists,
    public.ciclos_custodia,
    public.custodia_divergencias,
    public.custodia_movimentacoes,
    public.documento_tipos,
    public.documentos,
    public.empresas,
    public.manutencao_areas,
    public.manutencao_causas,
    public.manutencao_defeitos,
    public.manutencao_grupos,
    public.manutencao_origens_os,
    public.manutencao_servicos,
    public.motoristas,
    public.ocorrencia_historico,
    public.ocorrencias,
    public.ordens_trabalho,
    public.rotina_execucoes,
    public.rotinas_veiculo,
    public.unidades,
    public.veiculo_estado_atual,
    public.veiculo_estado_historico,
    public.veiculo_motorista_vinculos,
    public.veiculo_plano_revisao,
    public.veiculos
TO authenticated;

GRANT UPDATE
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_categorias,
    public.checklist_fotos,
    public.checklist_fotos_base,
    public.checklist_items,
    public.checklist_template_versions,
    public.checklist_templates,
    public.ciclos_custodia,
    public.custodia_divergencias,
    public.custodia_movimentacoes,
    public.documento_tipos,
    public.documentos,
    public.empresas,
    public.manutencao_areas,
    public.manutencao_causas,
    public.manutencao_defeitos,
    public.manutencao_grupos,
    public.manutencao_origens_os,
    public.manutencao_servicos,
    public.motoristas,
    public.ocorrencias,
    public.rotinas_veiculo,
    public.unidades,
    public.veiculo_estado_atual,
    public.veiculo_motorista_vinculos,
    public.veiculo_plano_revisao,
    public.veiculos
TO authenticated;

GRANT DELETE
ON
    public.checklist_categorias,
    public.checklist_fotos_base,
    public.checklist_items,
    public.checklists,
    public.motoristas,
    public.rotinas_veiculo,
    public.veiculos
TO authenticated;

GRANT USAGE
ON SEQUENCE
    public.ocorrencias_numero_seq,
    public.ordens_trabalho_numero_seq
TO authenticated;

COMMIT;
