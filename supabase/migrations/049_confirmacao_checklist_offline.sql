BEGIN;

-- A conclusão idempotente não deve exigir UPDATE direto na tabela para a role
-- authenticated. A função restringe a transição ao responsável autenticado,
-- ao UUID definitivo e ao mesmo par operação/fingerprint congelado no cliente.
CREATE OR REPLACE FUNCTION public.confirmar_checklist_offline(
    p_checklist_id UUID,
    p_operation_id UUID,
    p_payload_hash TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $confirmacao_offline$
DECLARE
    v_usuario_id UUID;
    v_checklist_id UUID;
BEGIN
    v_usuario_id := auth.uid();

    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'OFFLINE_AUTH_REQUIRED: usuario nao autenticado.';
    END IF;

    UPDATE public.checklists
    SET offline_sync_status = 'COMPLETED'
    WHERE id = p_checklist_id
      AND responsavel_id = v_usuario_id
      AND offline_operation_id = p_operation_id
      AND offline_payload_hash = p_payload_hash
      AND offline_sync_status IN ('PROCESSING', 'COMPLETED')
    RETURNING id
    INTO v_checklist_id;

    IF v_checklist_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE =
                'OFFLINE_CONFLICT: checklist, operacao ou fingerprint divergente na confirmacao.';
    END IF;

    RETURN v_checklist_id;
END;
$confirmacao_offline$;

REVOKE ALL
ON FUNCTION public.confirmar_checklist_offline(UUID, UUID, TEXT)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.confirmar_checklist_offline(UUID, UUID, TEXT)
TO authenticated;

COMMENT ON FUNCTION public.confirmar_checklist_offline(UUID, UUID, TEXT) IS
    'Confirma de forma idempotente um checklist offline do proprio responsavel.';

COMMIT;
