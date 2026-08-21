BEGIN;

-- PostgreSQL nao oferece o agregado MIN para UUID. A funcao precisa apenas
-- manter um identificador representativo entre as ocorrencias legadas
-- bloqueantes; o cast para texto preserva a escolha deterministica e o
-- resultado volta imediatamente ao tipo UUID.
CREATE OR REPLACE FUNCTION public.recalcular_status_operacional_veiculo(
    p_veiculo_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $correcao_min_uuid$
DECLARE
    v_bloqueantes_os INTEGER := 0;
    v_bloqueantes_legados INTEGER := 0;
    v_total_bloqueantes INTEGER := 0;
    v_os_em_execucao BOOLEAN := FALSE;
    v_os_aguardando_validacao BOOLEAN := FALSE;
    v_legado_em_oficina BOOLEAN := FALSE;
    v_legado_aguardando_validacao BOOLEAN := FALSE;
    v_ocorrencia_legada_id UUID;
    v_checklist_inicial BOOLEAN := FALSE;
    v_proximo_checklist DATE;
    v_status TEXT;
BEGIN
    SELECT
        COALESCE(veiculo.checklist_base_concluido, FALSE),
        veiculo.data_proxima_auditoria::DATE
    INTO
        v_checklist_inicial,
        v_proximo_checklist
    FROM veiculos veiculo
    WHERE veiculo.id = p_veiculo_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Veiculo nao encontrado: %',
            p_veiculo_id;
    END IF;

    SELECT
        COUNT(*)::INTEGER,
        COALESCE(
            BOOL_OR(ordem.status = 'em_execucao'),
            FALSE
        ),
        COALESCE(
            BOOL_OR(ordem.status = 'aguardando_validacao'),
            FALSE
        )
    INTO
        v_bloqueantes_os,
        v_os_em_execucao,
        v_os_aguardando_validacao
    FROM ordens_trabalho ordem
    WHERE ordem.veiculo_id = p_veiculo_id
      AND ordem.bloqueia_veiculo = TRUE
      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          );

    SELECT
        COUNT(*)::INTEGER,
        MIN(ocorrencia.id::TEXT)::UUID,
        COALESCE(
            BOOL_OR(
                ocorrencia.status_tratativa = 'em_oficina'
            ),
            FALSE
        ),
        COALESCE(
            BOOL_OR(
                ocorrencia.status_tratativa =
                    'resolvido_aguardando_validacao'
            ),
            FALSE
        )
    INTO
        v_bloqueantes_legados,
        v_ocorrencia_legada_id,
        v_legado_em_oficina,
        v_legado_aguardando_validacao
    FROM ocorrencias ocorrencia
    WHERE ocorrencia.veiculo_id = p_veiculo_id
      AND ocorrencia.bloqueante = TRUE
      AND ocorrencia.status NOT IN (
            'resolvida',
            'cancelada'
          )
      AND NOT EXISTS (
          SELECT 1
          FROM ordens_trabalho ordem
          WHERE ordem.ocorrencia_id = ocorrencia.id
            AND ordem.status NOT IN (
                'concluida',
                'cancelada'
            )
      );

    v_total_bloqueantes :=
        v_bloqueantes_os +
        v_bloqueantes_legados;

    IF v_total_bloqueantes > 0 THEN
        IF
            v_os_em_execucao
            OR v_legado_em_oficina
        THEN
            v_status := 'em_oficina';
        ELSIF
            v_os_aguardando_validacao
            OR v_legado_aguardando_validacao
        THEN
            v_status := 'aguardando_validacao';
        ELSE
            v_status := 'bloqueado';
        END IF;
    ELSIF NOT COALESCE(v_checklist_inicial, FALSE) THEN
        v_status := 'aguardando_avaliacao';
    ELSIF (
        v_proximo_checklist IS NOT NULL
        AND v_proximo_checklist < CURRENT_DATE
    ) THEN
        v_status := 'checklist_vencido';
    ELSE
        v_status := 'liberado';
    END IF;

    UPDATE veiculos
    SET
        status_operacional = v_status,
        bloqueado_checklist = (v_total_bloqueantes > 0),
        ocorrencia_bloqueante_id = v_ocorrencia_legada_id,
        bloqueio_motivo =
            CASE
                WHEN
                    v_bloqueantes_os > 0
                    AND v_bloqueantes_legados > 0
                THEN
                    'Existem pendências operacionais bloqueantes em aberto.'
                WHEN v_bloqueantes_os > 0
                THEN
                    'Existe Ordem de Serviço bloqueante em aberto.'
                WHEN v_bloqueantes_legados > 0
                THEN
                    'Existe ocorrência bloqueante legada em aberto.'
                ELSE
                    NULL
            END,
        data_bloqueio =
            CASE
                WHEN
                    v_total_bloqueantes > 0
                    AND data_bloqueio IS NULL
                THEN
                    NOW()
                WHEN v_total_bloqueantes = 0
                THEN
                    NULL
                ELSE
                    data_bloqueio
            END,
        data_liberacao_operacional =
            CASE
                WHEN
                    v_status = 'liberado'
                    AND status_operacional IS DISTINCT FROM 'liberado'
                THEN
                    NOW()
                ELSE
                    data_liberacao_operacional
            END
    WHERE id = p_veiculo_id;

    RETURN v_status;
END;
$correcao_min_uuid$;

COMMIT;
