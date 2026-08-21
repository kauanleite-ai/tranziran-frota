-- ============================================================
-- TRZ FROTA
-- MIGRATION 043
-- CORRECAO DOS GRANTS DA APLICACAO AUTENTICADA
--
-- GRANT autoriza a operacao no PostgreSQL.
-- As policies RLS continuam decidindo quais usuarios e registros
-- podem executar cada operacao.
-- ============================================================

BEGIN;


GRANT SELECT
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_categorias,
    public.checklist_fotos,
    public.checklist_item_defeitos,
    public.checklist_items,
    public.checklist_respostas,
    public.checklist_template_versions,
    public.checklist_templates,
    public.checklists,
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
    public.unidades,
    public.usuario_modulos,
    public.usuarios_perfis,
    public.veiculo_estado_atual,
    public.veiculo_motorista_vinculos,
    public.veiculos
TO authenticated;


GRANT INSERT
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_categorias,
    public.checklist_fotos,
    public.checklist_items,
    public.checklist_resposta_defeitos,
    public.checklist_resposta_pneus,
    public.checklist_respostas,
    public.checklist_template_versions,
    public.checklist_templates,
    public.checklists,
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
    public.unidades,
    public.veiculo_estado_atual,
    public.veiculo_estado_historico,
    public.veiculo_motorista_vinculos,
    public.veiculos
TO authenticated;


GRANT UPDATE
ON
    public.auditoria_agendamentos,
    public.auditoria_respostas,
    public.auditorias,
    public.checklist_categorias,
    public.checklist_fotos,
    public.checklist_items,
    public.checklist_template_versions,
    public.checklist_templates,
    public.empresas,
    public.manutencao_areas,
    public.manutencao_causas,
    public.manutencao_defeitos,
    public.manutencao_grupos,
    public.manutencao_origens_os,
    public.manutencao_servicos,
    public.motoristas,
    public.ocorrencias,
    public.unidades,
    public.veiculo_estado_atual,
    public.veiculo_motorista_vinculos,
    public.veiculos
TO authenticated;


GRANT DELETE
ON
    public.checklist_categorias,
    public.checklist_items,
    public.checklists,
    public.motoristas,
    public.veiculos
TO authenticated;


GRANT USAGE
ON SEQUENCE
    public.ocorrencias_numero_seq,
    public.ordens_trabalho_numero_seq
TO authenticated;


COMMIT;
