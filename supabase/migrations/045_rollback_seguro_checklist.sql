BEGIN;

-- O fluxo de finalizacao cria o checklist como concluido e remove esse
-- registro caso uma etapa posterior falhe. Uma policy DELETE ampla permitiria
-- apagar historico fora desse fluxo; por isso o rollback fica encapsulado em
-- uma RPC curta, vinculada ao responsavel e limitada no tempo.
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

REVOKE ALL
ON FUNCTION public.remover_checklist_rollback(UUID)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.remover_checklist_rollback(UUID)
TO authenticated;

COMMIT;
