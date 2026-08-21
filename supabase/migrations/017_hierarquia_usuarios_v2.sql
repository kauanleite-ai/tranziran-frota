-- ============================================================
-- TRZ FROTA V2
-- MIGRATION 017 - HIERARQUIA DE USUARIOS
--
-- Nova hierarquia funcional:
-- admin
-- diretoria
-- gestor
-- coordenador
-- motorista
--
-- Valores legados permanecem temporariamente
-- para compatibilidade com registros existentes.
-- ============================================================

ALTER TYPE perfil_usuario
    ADD VALUE IF NOT EXISTS 'diretoria';

ALTER TYPE perfil_usuario
    ADD VALUE IF NOT EXISTS 'coordenador';

COMMENT ON TYPE perfil_usuario IS
'Hierarquia de acesso do Tranziran Frota. Hierarquia V2: admin, diretoria, gestor, coordenador e motorista. Valores legados permanecem temporariamente para compatibilidade.';