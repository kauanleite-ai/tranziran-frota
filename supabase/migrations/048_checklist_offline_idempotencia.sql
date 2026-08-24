BEGIN;

-- O UUID do checklist continua sendo a identidade definitiva. A chave abaixo
-- registra a intenção offline e permite distinguir replay legítimo de colisão.
ALTER TABLE public.checklists
    ADD COLUMN IF NOT EXISTS offline_operation_id UUID,
    ADD COLUMN IF NOT EXISTS offline_payload_hash TEXT,
    ADD COLUMN IF NOT EXISTS offline_snapshot_version TEXT,
    ADD COLUMN IF NOT EXISTS offline_snapshot_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS offline_km_baseline INTEGER,
    ADD COLUMN IF NOT EXISTS offline_sync_status TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS checklists_offline_operation_unique_idx
    ON public.checklists (offline_operation_id)
    WHERE offline_operation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS checklists_offline_sync_status_idx
    ON public.checklists (offline_sync_status)
    WHERE offline_sync_status IS NOT NULL;

DO $offline_constraints$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'checklists_offline_sync_status_check'
    ) THEN
        ALTER TABLE public.checklists
            ADD CONSTRAINT checklists_offline_sync_status_check
            CHECK (
                offline_sync_status IS NULL
                OR offline_sync_status IN ('PROCESSING', 'COMPLETED')
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'checklists_offline_identity_check'
    ) THEN
        ALTER TABLE public.checklists
            ADD CONSTRAINT checklists_offline_identity_check
            CHECK (
                (
                    offline_operation_id IS NULL
                    AND offline_payload_hash IS NULL
                    AND offline_sync_status IS NULL
                )
                OR (
                    offline_operation_id IS NOT NULL
                    AND offline_payload_hash IS NOT NULL
                    AND offline_sync_status IS NOT NULL
                )
            );
    END IF;
END;
$offline_constraints$;

COMMENT ON COLUMN public.checklists.offline_operation_id IS
    'Chave estável da operação criada no dispositivo para replay idempotente.';

COMMENT ON COLUMN public.checklists.offline_payload_hash IS
    'SHA-256 canônico do payload congelado no dispositivo.';

COMMENT ON COLUMN public.checklists.offline_km_baseline IS
    'KM observado no snapshot; usado para detectar concorrência na sincronização.';

CREATE OR REPLACE FUNCTION public.estabelecer_base_rotinas_checklist_offline(
    p_checklist_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $base_rotinas_offline$
DECLARE
    v_veiculo_id UUID;
    v_operation_id UUID;
    v_km_baseline INTEGER;
    v_km_atual INTEGER;
BEGIN
    SELECT
        checklist.veiculo_id,
        checklist.offline_operation_id,
        checklist.offline_km_baseline
    INTO
        v_veiculo_id,
        v_operation_id,
        v_km_baseline
    FROM public.checklists checklist
    WHERE checklist.id = p_checklist_id;

    IF NOT FOUND OR v_operation_id IS NULL THEN
        RAISE EXCEPTION
            'OFFLINE_CONFLICT: checklist offline nao encontrado.';
    END IF;

    SELECT veiculo.km_atual
    INTO v_km_atual
    FROM public.veiculos veiculo
    WHERE veiculo.id = v_veiculo_id
    FOR UPDATE;

    IF NOT FOUND OR v_km_atual IS DISTINCT FROM v_km_baseline THEN
        RAISE EXCEPTION
            'OFFLINE_CONFLICT_KM: KM remoto mudou desde o snapshot (% -> %).',
            COALESCE(v_km_baseline::TEXT, 'sem KM'),
            COALESCE(v_km_atual::TEXT, 'sem KM');
    END IF;

    RETURN public.estabelecer_base_rotinas_checklist(p_checklist_id);
END;
$base_rotinas_offline$;

REVOKE ALL
ON FUNCTION public.estabelecer_base_rotinas_checklist_offline(UUID)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.estabelecer_base_rotinas_checklist_offline(UUID)
TO authenticated;

-- O lock e a validação acontecem na mesma transação da RPC de marco contínuo.
-- Assim uma atualização de KM posterior ao snapshot não pode ser sobrescrita
-- entre a validação feita na aplicação e o registro definitivo do histórico.
CREATE OR REPLACE FUNCTION public.registrar_marco_checklist_continuo_offline(
    p_checklist_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $marco_continuo_offline$
DECLARE
    v_veiculo_id UUID;
    v_operation_id UUID;
    v_km_baseline INTEGER;
    v_km_atual INTEGER;
BEGIN
    SELECT
        checklist.veiculo_id,
        checklist.offline_operation_id,
        checklist.offline_km_baseline
    INTO
        v_veiculo_id,
        v_operation_id,
        v_km_baseline
    FROM public.checklists checklist
    WHERE checklist.id = p_checklist_id;

    IF NOT FOUND OR v_operation_id IS NULL THEN
        RAISE EXCEPTION
            'OFFLINE_CONFLICT: checklist offline nao encontrado.';
    END IF;

    SELECT veiculo.km_atual
    INTO v_km_atual
    FROM public.veiculos veiculo
    WHERE veiculo.id = v_veiculo_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'OFFLINE_CONFLICT: veiculo nao encontrado.';
    END IF;

    IF v_km_atual IS DISTINCT FROM v_km_baseline THEN
        RAISE EXCEPTION
            'OFFLINE_CONFLICT_KM: KM remoto mudou desde o snapshot (% -> %).',
            COALESCE(v_km_baseline::TEXT, 'sem KM'),
            COALESCE(v_km_atual::TEXT, 'sem KM');
    END IF;

    RETURN public.registrar_marco_checklist_continuo(p_checklist_id);
END;
$marco_continuo_offline$;

REVOKE ALL
ON FUNCTION public.registrar_marco_checklist_continuo_offline(UUID)
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.registrar_marco_checklist_continuo_offline(UUID)
TO authenticated;

COMMIT;
