BEGIN;

-- ============================================================
-- TRZ FROTA
-- P5.6-D9
--
-- FILA OPERACIONAL CONSOLIDADA
--
-- FONTES DA VERDADE:
--
-- rotina      -> vw_rotinas_veiculo_status
-- revisao     -> vw_revisao_cavalos
-- OS          -> ordens_trabalho
-- custodia    -> ciclos_custodia
-- divergencia -> custodia_divergencias + ocorrencias
--
-- ESTA MIGRATION NAO CRIA:
--
-- - nova OS;
-- - nova ocorrencia;
-- - novo bloqueio;
-- - nova rotina;
-- - nova custodia.
--
-- A FILA E SOMENTE UMA CAMADA DE LEITURA OPERACIONAL.
-- ============================================================


-- ============================================================
-- 1. REVISAO DOS CAVALOS
--
-- Remove o hardcode de 2.000 km.
--
-- A antecedencia passa a vir de:
--
-- rotinas_preventivas.antecedencia_alerta_km
-- ============================================================

CREATE OR REPLACE VIEW vw_revisao_cavalos
WITH (
    security_invoker = TRUE
)
AS

SELECT
    v.id AS veiculo_id,

    v.placa,

    v.codigo_frota,

    v.fabricante,

    v.modelo,

    v.ano,

    v.km_atual,

    cp.codigo AS perfil_codigo,

    pr.id AS plano_id,

    pr.codigo AS plano_codigo,

    pr.nome AS plano_nome,

    pr.intervalo_km,

    vpr.km_ultima_revisao,

    rv.id AS rotina_veiculo_id,

    rv.base_calculo_km,

    rv.ultima_execucao_km,

    rv.proxima_execucao_km,

    CASE

        WHEN pr.id IS NULL
        THEN
            'sem_plano'

        WHEN rv.proxima_execucao_km IS NULL
        THEN
            'sem_base'

        WHEN COALESCE(
            v.km_atual,
            0
        ) >=
            rv.proxima_execucao_km
        THEN
            'vencida'

        WHEN COALESCE(
            v.km_atual,
            0
        ) >=
            rv.proxima_execucao_km -
            COALESCE(
                rp.antecedencia_alerta_km,
                2000
            )
        THEN
            'proxima'

        ELSE
            'em_dia'

    END AS status_revisao,

    CASE

        WHEN rv.proxima_execucao_km IS NULL
        THEN
            NULL

        ELSE
            rv.proxima_execucao_km -
            COALESCE(
                v.km_atual,
                0
            )

    END AS km_restantes,

    COALESCE(
        rp.antecedencia_alerta_km,
        2000
    ) AS antecedencia_alerta_km

FROM veiculos v

JOIN checklist_perfis cp
  ON cp.id =
    v.checklist_perfil_id

LEFT JOIN veiculo_plano_revisao vpr
  ON vpr.veiculo_id =
    v.id

LEFT JOIN planos_revisao_km pr
  ON pr.id =
    vpr.plano_id

LEFT JOIN rotinas_preventivas rp
  ON rp.codigo =
    'cavalo_revisao_preventiva'

LEFT JOIN rotinas_veiculo rv
  ON rv.veiculo_id =
    v.id

 AND rv.rotina_id =
    rp.id

WHERE cp.codigo =
    'cavalo';


-- ============================================================
-- 2. FILA OPERACIONAL POR MODULO
-- ============================================================

CREATE OR REPLACE FUNCTION
carregar_fila_operacional_modulo(
    p_modulo_codigo TEXT
)

RETURNS JSONB

LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public

AS $$

DECLARE
    v_usuario UUID;

    v_modulo_id UUID;
    v_modulo_nome TEXT;

    v_rotinas JSONB;
    v_os JSONB;
    v_custodias JSONB;
    v_divergencias JSONB;

    v_rotinas_vencidas INTEGER;
    v_rotinas_proximas INTEGER;
    v_rotinas_sem_base INTEGER;

    v_os_abertas INTEGER;
    v_os_bloqueantes INTEGER;

    v_custodias_abertas INTEGER;

    v_divergencias_abertas INTEGER;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN
        RAISE EXCEPTION
            'Usuario nao autenticado.';
    END IF;


    IF p_modulo_codigo IS NULL
       OR BTRIM(
            p_modulo_codigo
          ) = ''
    THEN
        RAISE EXCEPTION
            'Modulo nao informado.';
    END IF;


    SELECT
        id,
        nome

    INTO
        v_modulo_id,
        v_modulo_nome

    FROM modulos

    WHERE codigo =
        p_modulo_codigo

      AND ativo =
        TRUE;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Modulo operacional nao encontrado.';
    END IF;


    IF NOT COALESCE(
        usuario_tem_modulo_id(
            v_modulo_id,
            'visualizar'
        ),
        FALSE
    )
    THEN
        RAISE EXCEPTION
            'Usuario sem permissao para visualizar este modulo.';
    END IF;


    -- ========================================================
    -- RESUMO DAS ROTINAS
    -- ========================================================

    SELECT
        COUNT(*) FILTER (
            WHERE status_calculado =
                'vencida'
        ),

        COUNT(*) FILTER (
            WHERE status_calculado =
                'proxima'
        ),

        COUNT(*) FILTER (
            WHERE status_calculado =
                'sem_base'
        )

    INTO
        v_rotinas_vencidas,
        v_rotinas_proximas,
        v_rotinas_sem_base

    FROM vw_rotinas_veiculo_status

    WHERE modulo_gestor_codigo =
        p_modulo_codigo;


    -- ========================================================
    -- ROTINAS PRIORITARIAS
    --
    -- O restante continua na Central de Rotinas normal.
    -- ========================================================

    SELECT
        COALESCE(
            JSONB_AGG(
                fila.objeto
                ORDER BY
                    fila.prioridade,
                    fila.placa,
                    fila.rotina_nome
            ),
            '[]'::JSONB
        )

    INTO
        v_rotinas

    FROM (

        SELECT
            CASE status_calculado

                WHEN 'vencida'
                THEN 0

                WHEN 'proxima'
                THEN 1

                WHEN 'sem_base'
                THEN 2

                ELSE 3

            END AS prioridade,

            placa,

            rotina_nome,

            JSONB_BUILD_OBJECT(
                'rotina_veiculo_id',
                    rotina_veiculo_id,

                'veiculo_id',
                    veiculo_id,

                'placa',
                    placa,

                'codigo_frota',
                    codigo_frota,

                'rotina_codigo',
                    rotina_codigo,

                'rotina_nome',
                    rotina_nome,

                'periodicidade_tipo',
                    periodicidade_tipo,

                'status',
                    status_calculado,

                'proxima_execucao_em',
                    proxima_execucao_em,

                'proxima_execucao_km',
                    proxima_execucao_km,

                'dias_restantes',
                    dias_restantes,

                'km_restantes',
                    km_restantes,

                'executor',
                    modulo_executor_nome
            ) AS objeto

        FROM vw_rotinas_veiculo_status

        WHERE modulo_gestor_codigo =
            p_modulo_codigo

          AND status_calculado IN (
                'vencida',
                'proxima',
                'sem_base'
              )

        ORDER BY
            CASE status_calculado
                WHEN 'vencida' THEN 0
                WHEN 'proxima' THEN 1
                ELSE 2
            END,

            placa,

            rotina_nome

        LIMIT 30

    ) AS fila;


    -- ========================================================
    -- OS ABERTAS
    -- ========================================================

    SELECT
        COUNT(*),

        COUNT(*) FILTER (
            WHERE COALESCE(
                bloqueia_veiculo,
                FALSE
            ) =
                TRUE
        )

    INTO
        v_os_abertas,
        v_os_bloqueantes

    FROM ordens_trabalho

    WHERE modulo_id =
        v_modulo_id

      AND status NOT IN (
            'concluida',
            'cancelada'
          );


    SELECT
        COALESCE(
            JSONB_AGG(
                fila.objeto
                ORDER BY
                    fila.prioridade_ordem,
                    fila.criado_em
            ),
            '[]'::JSONB
        )

    INTO
        v_os

    FROM (

        SELECT
            CASE ordem.prioridade

                WHEN 'critica'
                THEN 0

                WHEN 'alta'
                THEN 1

                WHEN 'media'
                THEN 2

                ELSE 3

            END AS prioridade_ordem,

            ordem.criado_em,

            JSONB_BUILD_OBJECT(
                'id',
                    ordem.id,

                'numero',
                    ordem.numero,

                'veiculo_id',
                    ordem.veiculo_id,

                'placa',
                    veiculo.placa,

                'codigo_frota',
                    veiculo.codigo_frota,

                'titulo',
                    ordem.titulo,

                'prioridade',
                    ordem.prioridade,

                'status',
                    ordem.status,

                'bloqueia_veiculo',
                    ordem.bloqueia_veiculo,

                'prazo_em',
                    ordem.prazo_em,

                'criado_em',
                    ordem.criado_em,

                'origem_tipo',
                    ordem.origem_tipo
            ) AS objeto

        FROM ordens_trabalho ordem

        JOIN veiculos veiculo
          ON veiculo.id =
            ordem.veiculo_id

        WHERE ordem.modulo_id =
            v_modulo_id

          AND ordem.status NOT IN (
                'concluida',
                'cancelada'
              )

        ORDER BY
            CASE ordem.prioridade
                WHEN 'critica' THEN 0
                WHEN 'alta' THEN 1
                WHEN 'media' THEN 2
                ELSE 3
            END,

            ordem.criado_em ASC

        LIMIT 30

    ) AS fila;


    -- ========================================================
    -- CUSTODIAS ABERTAS
    --
    -- Controlador do perfil define em qual fila ela aparece.
    -- ========================================================

    SELECT
        COUNT(*)

    INTO
        v_custodias_abertas

    FROM ciclos_custodia ciclo

    JOIN checklist_perfis perfil
      ON perfil.id =
        ciclo.checklist_perfil_id

    WHERE ciclo.status =
        'aberto'

      AND perfil.controlador_modulo_id =
        v_modulo_id;


    SELECT
        COALESCE(
            JSONB_AGG(
                fila.objeto
                ORDER BY
                    fila.aberto_em
            ),
            '[]'::JSONB
        )

    INTO
        v_custodias

    FROM (

        SELECT
            ciclo.aberto_em,

            JSONB_BUILD_OBJECT(
                'ciclo_id',
                    ciclo.id,

                'veiculo_id',
                    ciclo.veiculo_id,

                'placa',
                    veiculo.placa,

                'codigo_frota',
                    veiculo.codigo_frota,

                'perfil_codigo',
                    perfil.codigo,

                'perfil_nome',
                    perfil.nome,

                'custodiante_id',
                    ciclo.custodiante_atual_id,

                'custodiante_nome',
                    motorista.nome,

                'cavalo_id',
                    ciclo.cavalo_atual_id,

                'cavalo_placa',
                    cavalo.placa,

                'aberto_em',
                    ciclo.aberto_em,

                'km_saida',
                    ciclo.km_saida,

                'baseline_atual_id',
                    ciclo.baseline_atual_id
            ) AS objeto

        FROM ciclos_custodia ciclo

        JOIN checklist_perfis perfil
          ON perfil.id =
            ciclo.checklist_perfil_id

        JOIN veiculos veiculo
          ON veiculo.id =
            ciclo.veiculo_id

        LEFT JOIN motoristas motorista
          ON motorista.id =
            ciclo.custodiante_atual_id

        LEFT JOIN veiculos cavalo
          ON cavalo.id =
            ciclo.cavalo_atual_id

        WHERE ciclo.status =
            'aberto'

          AND perfil.controlador_modulo_id =
            v_modulo_id

        ORDER BY
            ciclo.aberto_em ASC

        LIMIT 30

    ) AS fila;


    -- ========================================================
    -- DIVERGENCIAS DE CUSTODIA AINDA ABERTAS
    --
    -- A ocorrencia continua sendo a fonte de tratativa.
    -- A fila apenas mostra a divergencia vinculada.
    -- ========================================================

    SELECT
        COUNT(*)

    INTO
        v_divergencias_abertas

    FROM custodia_divergencias divergencia

    JOIN ciclos_custodia ciclo
      ON ciclo.id =
        divergencia.ciclo_id

    JOIN checklist_perfis perfil
      ON perfil.id =
        ciclo.checklist_perfil_id

    JOIN ocorrencias ocorrencia
      ON ocorrencia.id =
        divergencia.ocorrencia_id

    WHERE perfil.controlador_modulo_id =
        v_modulo_id

      AND ocorrencia.status NOT IN (
            'resolvida',
            'reprovada',
            'cancelada'
          )

      AND COALESCE(
            ocorrencia.status_tratativa,
            ''
          ) NOT IN (
            'validada_liberada',
            'liberado_apos_validacao',
            'liberada_apos_validacao',
            'cancelada'
          );


    SELECT
        COALESCE(
            JSONB_AGG(
                fila.objeto
                ORDER BY
                    fila.registrado_em DESC
            ),
            '[]'::JSONB
        )

    INTO
        v_divergencias

    FROM (

        SELECT
            divergencia.registrado_em,

            JSONB_BUILD_OBJECT(
                'divergencia_id',
                    divergencia.id,

                'ocorrencia_id',
                    ocorrencia.id,

                'ocorrencia_numero',
                    ocorrencia.numero,

                'ciclo_id',
                    divergencia.ciclo_id,

                'movimentacao_id',
                    divergencia.movimentacao_id,

                'baseline_id',
                    divergencia.baseline_referencia_id,

                'veiculo_id',
                    ciclo.veiculo_id,

                'placa',
                    veiculo.placa,

                'codigo_frota',
                    veiculo.codigo_frota,

                'item_id',
                    divergencia.item_id,

                'item_nome',
                    item.nome,

                'condicao_referencia',
                    divergencia.condicao_referencia,

                'condicao_encontrada',
                    divergencia.condicao_encontrada,

                'observacao',
                    divergencia.observacao,

                'custodiante_id',
                    ocorrencia.custodia_custodiante_id,

                'custodiante_nome',
                    motorista.nome,

                'status_ocorrencia',
                    ocorrencia.status,

                'status_tratativa',
                    ocorrencia.status_tratativa,

                'bloqueante',
                    ocorrencia.bloqueante,

                'registrado_em',
                    divergencia.registrado_em
            ) AS objeto

        FROM custodia_divergencias divergencia

        JOIN ciclos_custodia ciclo
          ON ciclo.id =
            divergencia.ciclo_id

        JOIN checklist_perfis perfil
          ON perfil.id =
            ciclo.checklist_perfil_id

        JOIN veiculos veiculo
          ON veiculo.id =
            ciclo.veiculo_id

        JOIN ocorrencias ocorrencia
          ON ocorrencia.id =
            divergencia.ocorrencia_id

        LEFT JOIN checklist_items item
          ON item.id =
            divergencia.item_id

        LEFT JOIN motoristas motorista
          ON motorista.id =
            ocorrencia.custodia_custodiante_id

        WHERE perfil.controlador_modulo_id =
            v_modulo_id

          AND ocorrencia.status NOT IN (
                'resolvida',
                'reprovada',
                'cancelada'
              )

          AND COALESCE(
                ocorrencia.status_tratativa,
                ''
              ) NOT IN (
                'validada_liberada',
                'liberado_apos_validacao',
                'liberada_apos_validacao',
                'cancelada'
              )

        ORDER BY
            divergencia.registrado_em DESC

        LIMIT 30

    ) AS fila;


    -- ========================================================
    -- RESULTADO
    -- ========================================================

    RETURN JSONB_BUILD_OBJECT(
        'modulo_codigo',
            p_modulo_codigo,

        'modulo_nome',
            v_modulo_nome,

        'resumo',
            JSONB_BUILD_OBJECT(
                'rotinas_vencidas',
                    COALESCE(
                        v_rotinas_vencidas,
                        0
                    ),

                'rotinas_proximas',
                    COALESCE(
                        v_rotinas_proximas,
                        0
                    ),

                'rotinas_sem_base',
                    COALESCE(
                        v_rotinas_sem_base,
                        0
                    ),

                'os_abertas',
                    COALESCE(
                        v_os_abertas,
                        0
                    ),

                'os_bloqueantes',
                    COALESCE(
                        v_os_bloqueantes,
                        0
                    ),

                'custodias_abertas',
                    COALESCE(
                        v_custodias_abertas,
                        0
                    ),

                'divergencias_abertas',
                    COALESCE(
                        v_divergencias_abertas,
                        0
                    )
            ),

        'rotinas_prioritarias',
            COALESCE(
                v_rotinas,
                '[]'::JSONB
            ),

        'os_abertas',
            COALESCE(
                v_os,
                '[]'::JSONB
            ),

        'custodias_abertas',
            COALESCE(
                v_custodias,
                '[]'::JSONB
            ),

        'divergencias_abertas',
            COALESCE(
                v_divergencias,
                '[]'::JSONB
            )
    );

END;

$$;


REVOKE ALL
ON FUNCTION carregar_fila_operacional_modulo(TEXT)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION carregar_fila_operacional_modulo(TEXT)
TO authenticated;


COMMIT;