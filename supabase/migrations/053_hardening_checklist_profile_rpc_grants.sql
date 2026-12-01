-- ============================================================
-- TRZ FROTA
-- MIGRATION 053
-- HARDENING DOS GRANTS DAS RPCS DE PERFIL DE CHECKLIST
-- ============================================================

BEGIN;

-- A migration 050 adotou deny by default para functions public. O default ACL
-- do owner postgres ainda concedia EXECUTE automaticamente às API roles; por
-- isso, funções criadas depois da 050 recebiam grants antes dos REVOKEs locais.
-- Novas functions passam a depender exclusivamente de allowlist explícita.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

-- Remove os grants residuais materializados quando a migration 052 criou as
-- três functions. Os REVOKEs e GRANTs são idempotentes e limitados a elas.
REVOKE EXECUTE
ON FUNCTION public.usuario_tem_acesso_perfil_checklist(UUID)
FROM PUBLIC, anon, service_role;

REVOKE EXECUTE
ON FUNCTION public.listar_perfis_checklist_autorizados()
FROM PUBLIC, anon, service_role;

REVOKE EXECUTE
ON FUNCTION public.validar_perfil_checklist_da_operacao()
FROM PUBLIC, anon, authenticated, service_role;

-- Allowlist funcional da migration 052: somente as duas RPCs chamadas pela
-- aplicação são expostas à role authenticated. A trigger function é interna.
GRANT EXECUTE
ON FUNCTION public.usuario_tem_acesso_perfil_checklist(UUID)
TO authenticated;

GRANT EXECUTE
ON FUNCTION public.listar_perfis_checklist_autorizados()
TO authenticated;

COMMIT;
