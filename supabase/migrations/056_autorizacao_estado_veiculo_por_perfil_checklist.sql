-- ============================================================
-- TRZ FROTA
-- MIGRATION 056
-- AUTORIZACAO DO ESTADO DO VEICULO POR PERFIL DE CHECKLIST
-- ============================================================

BEGIN;

-- As policies originais permitiam escrita somente pelos enums historicos
-- admin/frota/motorista. A partir da migration 052, a autorizacao operacional
-- de checklist passou a ser explicita por usuario + modulo + perfil. Esta
-- migration alinha o estado atual e o historico com essa mesma matriz sem
-- conceder acesso generico ao enum coordenador (ou a qualquer outro enum).

DROP POLICY IF EXISTS insert_veiculo_estado_atual
ON public.veiculo_estado_atual;

CREATE POLICY insert_veiculo_estado_atual
ON public.veiculo_estado_atual
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_user_perfil() IN ('admin', 'frota', 'motorista')
    OR (
        (SELECT auth.uid()) IS NOT NULL
        AND veiculo_estado_atual.quem_atualizou = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.veiculos veiculo
            INNER JOIN public.checklists checklist
                ON checklist.id = veiculo_estado_atual.atualizado_por_checklist_id
               AND checklist.veiculo_id = veiculo.id
               AND checklist.checklist_perfil_id = veiculo.checklist_perfil_id
            INNER JOIN public.checklist_respostas resposta
                ON resposta.checklist_id = checklist.id
               AND resposta.item_id = veiculo_estado_atual.item_id
            WHERE veiculo.id = veiculo_estado_atual.veiculo_id
              AND veiculo.checklist_perfil_id IS NOT NULL
              AND checklist.responsavel_id = (SELECT auth.uid())
              AND checklist.status = 'concluido'
              AND public.usuario_tem_acesso_perfil_checklist(
                  veiculo.checklist_perfil_id
              )
        )
    )
);

DROP POLICY IF EXISTS update_veiculo_estado_atual
ON public.veiculo_estado_atual;

CREATE POLICY update_veiculo_estado_atual
ON public.veiculo_estado_atual
FOR UPDATE
TO authenticated
USING (
    public.get_user_perfil() IN ('admin', 'frota', 'motorista')
    OR (
        (SELECT auth.uid()) IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.veiculos veiculo
            WHERE veiculo.id = veiculo_estado_atual.veiculo_id
              AND veiculo.checklist_perfil_id IS NOT NULL
              AND public.usuario_tem_acesso_perfil_checklist(
                  veiculo.checklist_perfil_id
              )
        )
    )
)
WITH CHECK (
    public.get_user_perfil() IN ('admin', 'frota', 'motorista')
    OR (
        (SELECT auth.uid()) IS NOT NULL
        AND veiculo_estado_atual.quem_atualizou = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.veiculos veiculo
            INNER JOIN public.checklists checklist
                ON checklist.id = veiculo_estado_atual.atualizado_por_checklist_id
               AND checklist.veiculo_id = veiculo.id
               AND checklist.checklist_perfil_id = veiculo.checklist_perfil_id
            INNER JOIN public.checklist_respostas resposta
                ON resposta.checklist_id = checklist.id
               AND resposta.item_id = veiculo_estado_atual.item_id
            WHERE veiculo.id = veiculo_estado_atual.veiculo_id
              AND veiculo.checklist_perfil_id IS NOT NULL
              AND checklist.responsavel_id = (SELECT auth.uid())
              AND checklist.status = 'concluido'
              AND public.usuario_tem_acesso_perfil_checklist(
                  veiculo.checklist_perfil_id
              )
        )
    )
);

DROP POLICY IF EXISTS insert_veiculo_estado_historico
ON public.veiculo_estado_historico;

CREATE POLICY insert_veiculo_estado_historico
ON public.veiculo_estado_historico
FOR INSERT
TO authenticated
WITH CHECK (
    public.get_user_perfil() IN ('admin', 'frota', 'motorista', 'manutencao')
    OR (
        (SELECT auth.uid()) IS NOT NULL
        AND veiculo_estado_historico.quem_alterou = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.veiculos veiculo
            INNER JOIN public.checklists checklist
                ON checklist.id = veiculo_estado_historico.checklist_id
               AND checklist.veiculo_id = veiculo.id
               AND checklist.checklist_perfil_id = veiculo.checklist_perfil_id
            INNER JOIN public.checklist_respostas resposta
                ON resposta.checklist_id = checklist.id
               AND resposta.item_id = veiculo_estado_historico.item_id
            WHERE veiculo.id = veiculo_estado_historico.veiculo_id
              AND veiculo.checklist_perfil_id IS NOT NULL
              AND checklist.responsavel_id = (SELECT auth.uid())
              AND checklist.status = 'concluido'
              AND public.usuario_tem_acesso_perfil_checklist(
                  veiculo.checklist_perfil_id
              )
        )
    )
);

COMMIT;
