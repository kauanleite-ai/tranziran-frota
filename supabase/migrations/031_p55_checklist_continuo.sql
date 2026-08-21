-- ============================================================
-- P5.5
-- CHECKLIST CONTINUO + STATUS OPERACIONAL
--
-- Esta migration NAO remove historico.
-- Auditorias antigas continuam preservadas.
-- ============================================================


-- ============================================================
-- 1. NOVOS TIPOS DE CHECKLIST
-- ============================================================

ALTER TYPE tipo_checklist
    ADD VALUE IF NOT EXISTS 'inicial';

ALTER TYPE tipo_checklist
    ADD VALUE IF NOT EXISTS 'periodico';

ALTER TYPE tipo_checklist
    ADD VALUE IF NOT EXISTS 'operacional';


BEGIN;


ALTER TYPE origem_estado
    ADD VALUE IF NOT EXISTS 'checklist_periodico';

ALTER TYPE origem_estado
    ADD VALUE IF NOT EXISTS 'checklist_operacional';


-- ============================================================
-- 2. PERFIS DE CHECKLIST
-- ============================================================

CREATE TABLE IF NOT EXISTS checklist_perfis (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo TEXT NOT NULL UNIQUE,

    nome TEXT NOT NULL,

    descricao TEXT,

    intervalo_dias INTEGER NOT NULL
        DEFAULT 15
        CHECK (
            intervalo_dias > 0
        ),

    exige_inicial BOOLEAN NOT NULL
        DEFAULT TRUE,

    permite_operacional BOOLEAN NOT NULL
        DEFAULT TRUE,

    ativo BOOLEAN NOT NULL
        DEFAULT TRUE,

    ordem SMALLINT NOT NULL
        DEFAULT 0,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW()
);


DROP TRIGGER IF EXISTS
    set_updated_at_checklist_perfis
ON checklist_perfis;


CREATE TRIGGER
    set_updated_at_checklist_perfis

BEFORE UPDATE
ON checklist_perfis

FOR EACH ROW

EXECUTE FUNCTION
    trigger_set_updated_at();


-- ============================================================
-- 4. PERFIL NO VEICULO
-- ============================================================

ALTER TABLE veiculos

    ADD COLUMN IF NOT EXISTS
        checklist_perfil_id UUID;


DO $p55_fk$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM pg_constraint

        WHERE conname =
            'veiculos_checklist_perfil_fk'

    ) THEN

        ALTER TABLE veiculos

            ADD CONSTRAINT
                veiculos_checklist_perfil_fk

            FOREIGN KEY (
                checklist_perfil_id
            )

            REFERENCES checklist_perfis(id)

            ON DELETE SET NULL;

    END IF;

END

$p55_fk$;


CREATE INDEX IF NOT EXISTS
    veiculos_checklist_perfil_idx

ON veiculos (
    checklist_perfil_id
);


-- P5.5-B
--
-- Nao atribuimos perfil automaticamente aos veiculos.
--
-- O perfil passa a ser configuracao explicita:
--
-- veiculo
--   -> perfil
--   -> template
--   -> controlador
--   -> layout
--   -> contextos
--
-- Isso evita inferencias perigosas, especialmente em
-- carro_passeio, onde Gol e Fiorino possuem checklists distintos.


-- ============================================================
-- 5. NOVOS STATUS OPERACIONAIS
-- ============================================================

ALTER TABLE veiculos

    DROP CONSTRAINT IF EXISTS
        veiculos_status_operacional_check;


ALTER TABLE veiculos

    ADD CONSTRAINT
        veiculos_status_operacional_check

    CHECK (

        status_operacional IN (

            'aguardando_avaliacao',

            'liberado',

            'checklist_vencido',

            'bloqueado',

            'em_oficina',

            'aguardando_validacao',

            -- Legado
            'nao_conformidade_aberta',

            'encaminhado_manutencao',

            'aguardando_devolutiva_manutencao',

            'aguardando_envio_oficina',

            'resolvido_aguardando_validacao'
        )
    );


ALTER TABLE veiculos

    ALTER COLUMN status_operacional

    SET DEFAULT
        'aguardando_avaliacao';


UPDATE veiculos

SET
    status_operacional =
        'aguardando_avaliacao'

WHERE COALESCE(
        checklist_base_concluido,
        FALSE
      ) =
        FALSE

  AND status_operacional =
        'liberado';


-- ============================================================
-- 6. MODULO ABASTECIMENTO
-- ============================================================

INSERT INTO setores (

    codigo,
    nome,
    descricao,
    ordem
)

VALUES (

    'abastecimento',

    'Abastecimento',

    'Controle operacional de abastecimentos, consumo e divergências.',

    55
)

ON CONFLICT (codigo)

DO UPDATE SET

    nome =
        EXCLUDED.nome,

    descricao =
        EXCLUDED.descricao,

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE;


INSERT INTO modulos (

    codigo,
    nome,
    descricao,
    setor_id,
    rota_base,
    icone,
    possui_mobile,
    rota_mobile,
    ordem
)

VALUES (

    'abastecimento',

    'Abastecimento',

    'Controle operacional de abastecimentos e consumo.',

    (
        SELECT id

        FROM setores

        WHERE codigo =
            'abastecimento'
    ),

    '/abastecimento',

    'Fuel',

    FALSE,

    NULL,

    65
)

ON CONFLICT (codigo)

DO UPDATE SET

    nome =
        EXCLUDED.nome,

    descricao =
        EXCLUDED.descricao,

    setor_id =
        EXCLUDED.setor_id,

    rota_base =
        EXCLUDED.rota_base,

    icone =
        EXCLUDED.icone,

    possui_mobile =
        EXCLUDED.possui_mobile,

    rota_mobile =
        EXCLUDED.rota_mobile,

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE;


-- ============================================================
-- 7. PERMISSOES INICIAIS ABASTECIMENTO
-- ============================================================

INSERT INTO usuario_modulos (

    user_id,
    modulo_id,

    pode_visualizar,
    pode_criar,
    pode_editar,
    pode_aprovar,
    pode_excluir,

    ativo
)

SELECT

    perfil.user_id,

    modulo.id,

    TRUE,

    CASE
        WHEN perfil.perfil IN (
            'admin',
            'frota'
        )
        THEN TRUE
        ELSE FALSE
    END,

    CASE
        WHEN perfil.perfil IN (
            'admin',
            'frota'
        )
        THEN TRUE
        ELSE FALSE
    END,

    CASE
        WHEN perfil.perfil IN (
            'admin',
            'frota'
        )
        THEN TRUE
        ELSE FALSE
    END,

    CASE
        WHEN perfil.perfil =
            'admin'
        THEN TRUE
        ELSE FALSE
    END,

    TRUE

FROM usuarios_perfis perfil

JOIN modulos modulo
  ON modulo.codigo =
        'abastecimento'

WHERE perfil.ativo =
        TRUE

  AND perfil.perfil IN (
        'admin',
        'gestor',
        'frota'
      )

ON CONFLICT (
    user_id,
    modulo_id
)

DO UPDATE SET

    pode_visualizar =
        EXCLUDED.pode_visualizar,

    pode_criar =
        EXCLUDED.pode_criar,

    pode_editar =
        EXCLUDED.pode_editar,

    pode_aprovar =
        EXCLUDED.pode_aprovar,

    pode_excluir =
        EXCLUDED.pode_excluir,

    ativo =
        TRUE,

    atualizado_em =
        NOW();


-- ============================================================
-- 8. PENDENCIAS HERDADAS
--
-- Representa uma NC encontrada novamente em um novo checklist
-- quando ja existe uma OS ativa para:
--
-- veiculo + item + defeito.
--
-- A finalidade e preservar a continuidade sem gerar um novo
-- problema operacional para o mesmo defeito.
-- ============================================================

CREATE TABLE IF NOT EXISTS
    checklist_pendencias_herdadas (

        id UUID PRIMARY KEY
            DEFAULT gen_random_uuid(),

        checklist_id UUID NOT NULL

            REFERENCES checklists(id)
            ON DELETE CASCADE,

        veiculo_id UUID NOT NULL

            REFERENCES veiculos(id)
            ON DELETE RESTRICT,

        resposta_id UUID NOT NULL

            REFERENCES checklist_respostas(id)
            ON DELETE CASCADE,

        item_id UUID NOT NULL

            REFERENCES checklist_items(id)
            ON DELETE RESTRICT,

        defeito_id UUID NOT NULL

            REFERENCES manutencao_defeitos(id)
            ON DELETE RESTRICT,

        ordem_id UUID NOT NULL

            REFERENCES ordens_trabalho(id)
            ON DELETE RESTRICT,

        modulo_id UUID

            REFERENCES modulos(id)
            ON DELETE SET NULL,

        status_ordem TEXT NOT NULL,

        contexto JSONB NOT NULL
            DEFAULT '{}'::JSONB,

        criado_em TIMESTAMPTZ NOT NULL
            DEFAULT NOW(),

        UNIQUE (
            checklist_id,
            resposta_id,
            defeito_id,
            ordem_id
        )
    );


-- ============================================================
-- 9. INDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS
    checklist_pendencias_veiculo_idx

ON checklist_pendencias_herdadas (
    veiculo_id,
    criado_em DESC
);


CREATE INDEX IF NOT EXISTS
    checklist_pendencias_checklist_idx

ON checklist_pendencias_herdadas (
    checklist_id
);


CREATE INDEX IF NOT EXISTS
    checklist_pendencias_ordem_idx

ON checklist_pendencias_herdadas (
    ordem_id
);


CREATE INDEX IF NOT EXISTS
    checklist_pendencias_item_defeito_idx

ON checklist_pendencias_herdadas (
    item_id,
    defeito_id
);


-- ============================================================
-- 10. LISTAR PENDENCIAS ATIVAS DO VEICULO
-- ============================================================

CREATE OR REPLACE FUNCTION
    listar_pendencias_ativas_checklist(
        p_veiculo_id UUID
    )

RETURNS TABLE (

    ordem_id UUID,

    ordem_numero BIGINT,

    modulo_id UUID,

    modulo_codigo TEXT,

    item_id UUID,

    defeito_id UUID,

    status_ordem TEXT,

    bloqueia_veiculo BOOLEAN
)

LANGUAGE sql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55_pendencias$

    SELECT DISTINCT

        ordem.id
            AS ordem_id,

        ordem.numero
            AS ordem_numero,

        ordem.modulo_id,

        modulo.codigo
            AS modulo_codigo,

        COALESCE(
            resposta.item_id,
            ordem.item_id
        )
            AS item_id,

        item_os.defeito_id,

        ordem.status
            AS status_ordem,

        ordem.bloqueia_veiculo

    FROM ordens_trabalho ordem

    JOIN ordem_servico_itens item_os
      ON item_os.ordem_id =
            ordem.id

    LEFT JOIN checklist_respostas resposta
      ON resposta.id =
            item_os.checklist_resposta_id

    LEFT JOIN modulos modulo
      ON modulo.id =
            ordem.modulo_id

    WHERE ordem.veiculo_id =
            p_veiculo_id

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          )

      AND item_os.defeito_id
            IS NOT NULL

      AND COALESCE(
            resposta.item_id,
            ordem.item_id
          )
            IS NOT NULL;

$p55_pendencias$;


-- ============================================================
-- 11. REGISTRAR PENDENCIAS HERDADAS
--
-- Esta funcao e a base para a etapa seguinte do motor.
-- Ela nao apaga nem encerra nenhuma OS.
-- ============================================================

CREATE OR REPLACE FUNCTION
    registrar_pendencias_herdadas_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55_herdadas$

DECLARE

    v_veiculo_id UUID;

    v_total INTEGER :=
        0;

BEGIN

    SELECT
        checklist.veiculo_id

    INTO
        v_veiculo_id

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF v_veiculo_id IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao encontrado: %',
            p_checklist_id;

    END IF;


    INSERT INTO checklist_pendencias_herdadas (

        checklist_id,

        veiculo_id,

        resposta_id,

        item_id,

        defeito_id,

        ordem_id,

        modulo_id,

        status_ordem,

        contexto
    )

    SELECT

        p_checklist_id,

        v_veiculo_id,

        resposta.id,

        resposta.item_id,

        selecionado.defeito_id,

        pendencia.ordem_id,

        pendencia.modulo_id,

        pendencia.status_ordem,

        jsonb_build_object(

            'origem',
            'pendencia_preexistente',

            'ordem_numero',
            pendencia.ordem_numero,

            'modulo_codigo',
            pendencia.modulo_codigo
        )

    FROM checklist_respostas resposta

    JOIN checklist_resposta_defeitos selecionado
      ON selecionado.resposta_id =
            resposta.id

    JOIN listar_pendencias_ativas_checklist(
        v_veiculo_id
    ) pendencia

      ON pendencia.item_id =
            resposta.item_id

     AND pendencia.defeito_id =
            selecionado.defeito_id

    WHERE resposta.checklist_id =
        p_checklist_id

    ON CONFLICT (
        checklist_id,
        resposta_id,
        defeito_id,
        ordem_id
    )

    DO UPDATE SET

        status_ordem =
            EXCLUDED.status_ordem,

        contexto =
            EXCLUDED.contexto;


    GET DIAGNOSTICS
        v_total =
            ROW_COUNT;


    RETURN v_total;

END

$p55_herdadas$;


-- ============================================================
-- 12. REGRAS DE CONTINUIDADE
--
-- Nesta etapa a tabela e as RPCs sao preparadas.
-- O roteamento existente permanece preservado.
--
-- A integracao definitiva da heranca ao motor de OS sera feita
-- sem apagar o historico das migrations 024-030.
-- ============================================================


-- ============================================================
-- 13. STATUS INICIAL DOS VEICULOS
-- ============================================================

UPDATE veiculos

SET
    status_operacional =
        'aguardando_avaliacao'

WHERE COALESCE(
        checklist_base_concluido,
        FALSE
      ) =
        FALSE

  AND status_operacional NOT IN (
        'em_oficina',
        'aguardando_validacao'
      );


-- ============================================================
-- 14. MOTOR DE STATUS OPERACIONAL
-- ============================================================

CREATE OR REPLACE FUNCTION
    recalcular_status_operacional_veiculo(
        p_veiculo_id UUID
    )

RETURNS TEXT

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55_status$

DECLARE

    v_bloqueantes INTEGER :=
        0;

    v_em_execucao BOOLEAN :=
        FALSE;

    v_aguardando_validacao BOOLEAN :=
        FALSE;

    v_checklist_inicial BOOLEAN :=
        FALSE;

    v_proximo_checklist DATE;

    v_status TEXT;

BEGIN

    SELECT

        COALESCE(
            veiculo.checklist_base_concluido,
            FALSE
        ),

        veiculo.data_proxima_auditoria

    INTO

        v_checklist_inicial,

        v_proximo_checklist

    FROM veiculos veiculo

    WHERE veiculo.id =
        p_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo nao encontrado: %',
            p_veiculo_id;

    END IF;


    SELECT

        COUNT(*)::INTEGER,

        COALESCE(
            BOOL_OR(
                ordem.status =
                    'em_execucao'
            ),
            FALSE
        ),

        COALESCE(
            BOOL_OR(
                ordem.status =
                    'aguardando_validacao'
            ),
            FALSE
        )

    INTO

        v_bloqueantes,

        v_em_execucao,

        v_aguardando_validacao

    FROM ordens_trabalho ordem

    WHERE ordem.veiculo_id =
            p_veiculo_id

      AND ordem.bloqueia_veiculo =
            TRUE

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          );


    IF v_bloqueantes > 0 THEN

        IF v_em_execucao THEN

            v_status :=
                'em_oficina';

        ELSIF v_aguardando_validacao THEN

            v_status :=
                'aguardando_validacao';

        ELSE

            v_status :=
                'bloqueado';

        END IF;


    ELSIF NOT COALESCE(
        v_checklist_inicial,
        FALSE
    ) THEN

        v_status :=
            'aguardando_avaliacao';


    ELSIF (
        v_proximo_checklist IS NOT NULL
        AND v_proximo_checklist <
            CURRENT_DATE
    ) THEN

        v_status :=
            'checklist_vencido';


    ELSE

        v_status :=
            'liberado';

    END IF;


    UPDATE veiculos

    SET

        status_operacional =
            v_status,

        -- Campo legado mantido como indicador de
        -- bloqueio operacional.
        -- NAO deve mais impedir novo checklist.
        bloqueado_checklist =
            (v_bloqueantes > 0),

        bloqueio_motivo =
            CASE

                WHEN v_bloqueantes > 0
                THEN
                    'Existe Ordem de Servico bloqueante em aberto.'

                ELSE
                    NULL

            END,

        data_bloqueio =
            CASE

                WHEN v_bloqueantes > 0
                     AND data_bloqueio IS NULL
                THEN
                    NOW()

                WHEN v_bloqueantes = 0
                THEN
                    NULL

                ELSE
                    data_bloqueio

            END,

        data_liberacao_operacional =
            CASE

                WHEN v_status = 'liberado'
                     AND status_operacional
                         IS DISTINCT FROM
                         'liberado'
                THEN
                    NOW()

                ELSE
                    data_liberacao_operacional

            END

    WHERE id =
        p_veiculo_id;


    RETURN v_status;

END

$p55_status$;


-- ============================================================
-- 15. STATUS DO VEICULO ACOMPANHA A OS
-- ============================================================

CREATE OR REPLACE FUNCTION
    trg_recalcular_status_operacional_os()

RETURNS TRIGGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55_trigger$

BEGIN

    IF TG_OP = 'DELETE' THEN

        PERFORM
            recalcular_status_operacional_veiculo(
                OLD.veiculo_id
            );

        RETURN OLD;

    END IF;


    PERFORM
        recalcular_status_operacional_veiculo(
            NEW.veiculo_id
        );


    IF (
        TG_OP = 'UPDATE'
        AND OLD.veiculo_id IS DISTINCT FROM
            NEW.veiculo_id
    ) THEN

        PERFORM
            recalcular_status_operacional_veiculo(
                OLD.veiculo_id
            );

    END IF;


    RETURN NEW;

END

$p55_trigger$;


DROP TRIGGER IF EXISTS
    recalcular_status_operacional_apos_os

ON ordens_trabalho;


CREATE TRIGGER
    recalcular_status_operacional_apos_os

AFTER INSERT
   OR DELETE
   OR UPDATE OF
        status,
        bloqueia_veiculo,
        veiculo_id

ON ordens_trabalho

FOR EACH ROW

EXECUTE FUNCTION
    trg_recalcular_status_operacional_os();


CREATE OR REPLACE FUNCTION
    trg_recalcular_status_operacional_checklist()

RETURNS TRIGGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55_checklist_trigger$

BEGIN

    PERFORM
        recalcular_status_operacional_veiculo(
            NEW.id
        );

    RETURN NEW;

END

$p55_checklist_trigger$;


DROP TRIGGER IF EXISTS
    recalcular_status_operacional_apos_checklist

ON veiculos;


CREATE TRIGGER
    recalcular_status_operacional_apos_checklist

AFTER UPDATE OF
    checklist_base_concluido,
    data_proxima_auditoria

ON veiculos

FOR EACH ROW

EXECUTE FUNCTION
    trg_recalcular_status_operacional_checklist();


DO $p55_recalculo$

DECLARE

    v_veiculo RECORD;

BEGIN

    FOR v_veiculo IN

        SELECT id

        FROM veiculos

    LOOP

        PERFORM
            recalcular_status_operacional_veiculo(
                v_veiculo.id
            );

    END LOOP;

END

$p55_recalculo$;


-- ============================================================

-- ============================================================
-- P5.5-B - CONTINUIDADE OPERACIONAL
--
-- PRINCIPIOS:
--
-- 1. novo checklist nunca e bloqueado por pendencia existente;
-- 2. mesma pendencia ativa nao gera nova OS;
-- 3. defeito novo continua gerando nova OS normalmente;
-- 4. pneus usam contexto de posicao;
-- 5. uma resposta OK nunca encerra OS automaticamente;
-- 6. ocorrencias bloqueantes legadas continuam protegidas;
-- 7. historico das migrations anteriores permanece intacto.
-- ============================================================


-- ============================================================
-- B1. CONTEXTO NORMALIZADO DA RESPOSTA
--
-- Item comum:
--   {"tipo":"item"}
--
-- Pneu:
--   conjunto ordenado de lado + eixo + posicao.
-- ============================================================

CREATE OR REPLACE FUNCTION
    p55_contexto_resposta_defeito(
        p_resposta_id UUID,
        p_defeito_id UUID
    )

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55b_ctx_resposta$

DECLARE

    v_posicoes JSONB;

BEGIN

    SELECT

        JSONB_AGG(

            JSONB_BUILD_OBJECT(

                'lado',
                pneu.lado,

                'eixo',
                pneu.eixo,

                'posicao',
                pneu.posicao
            )

            ORDER BY
                pneu.lado,
                pneu.eixo NULLS FIRST,
                pneu.posicao
        )

    INTO
        v_posicoes

    FROM checklist_resposta_pneus pneu

    WHERE pneu.resposta_id =
            p_resposta_id

      AND pneu.defeito_id =
            p_defeito_id;


    IF v_posicoes IS NOT NULL THEN

        RETURN
            JSONB_BUILD_OBJECT(

                'tipo',
                'pneu',

                'posicoes',
                v_posicoes
            );

    END IF;


    RETURN
        JSONB_BUILD_OBJECT(
            'tipo',
            'item'
        );

END

$p55b_ctx_resposta$;


REVOKE ALL
ON FUNCTION
    p55_contexto_resposta_defeito(
        UUID,
        UUID
    )
FROM PUBLIC;


-- ============================================================
-- B2. CONTEXTO NORMALIZADO DE UM ITEM DE OS
-- ============================================================

CREATE OR REPLACE FUNCTION
    p55_contexto_item_os(
        p_item_os_id UUID
    )

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55b_ctx_os$

DECLARE

    v_metadata JSONB;

    v_pneus JSONB;

    v_posicoes JSONB;

BEGIN

    SELECT
        COALESCE(
            item.metadata,
            '{}'::JSONB
        )

    INTO
        v_metadata

    FROM ordem_servico_itens item

    WHERE item.id =
        p_item_os_id;


    IF NOT FOUND THEN

        RETURN
            JSONB_BUILD_OBJECT(
                'tipo',
                'item'
            );

    END IF;


    v_pneus :=
        v_metadata ->
            'pneus';


    IF
        JSONB_TYPEOF(
            v_pneus
        ) =
            'array'

        AND JSONB_ARRAY_LENGTH(
            v_pneus
        ) > 0

    THEN

        SELECT

            JSONB_AGG(

                JSONB_BUILD_OBJECT(

                    'lado',
                    posicao ->> 'lado',

                    'eixo',
                    posicao -> 'eixo',

                    'posicao',
                    posicao ->> 'posicao'
                )

                ORDER BY

                    posicao ->> 'lado',

                    (
                        posicao ->> 'eixo'
                    )::INTEGER
                    NULLS FIRST,

                    posicao ->> 'posicao'
            )

        INTO
            v_posicoes

        FROM JSONB_ARRAY_ELEMENTS(
            v_pneus
        ) AS posicao;


        RETURN
            JSONB_BUILD_OBJECT(

                'tipo',
                'pneu',

                'posicoes',
                v_posicoes
            );

    END IF;


    RETURN
        JSONB_BUILD_OBJECT(
            'tipo',
            'item'
        );

END

$p55b_ctx_os$;


REVOKE ALL
ON FUNCTION
    p55_contexto_item_os(UUID)
FROM PUBLIC;


-- ============================================================
-- B3. REGISTRAR PENDENCIAS HERDADAS
--
-- Identidade operacional:
--
-- veiculo
-- + modulo
-- + item
-- + defeito
-- + contexto
--
-- Para pneus, contexto inclui as posicoes.
-- ============================================================

CREATE OR REPLACE FUNCTION
    registrar_pendencias_herdadas_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_herdadas$

DECLARE

    v_veiculo_id UUID;

    v_total INTEGER :=
        0;

BEGIN

    SELECT
        checklist.veiculo_id

    INTO
        v_veiculo_id

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF v_veiculo_id IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao encontrado: %',
            p_checklist_id;

    END IF;


    INSERT INTO checklist_pendencias_herdadas (

        checklist_id,

        veiculo_id,

        resposta_id,

        item_id,

        defeito_id,

        ordem_id,

        modulo_id,

        status_ordem,

        contexto
    )

    SELECT

        p_checklist_id,

        v_veiculo_id,

        resposta.id,

        resposta.item_id,

        selecionado.defeito_id,

        pendencia.ordem_id,

        pendencia.modulo_id,

        pendencia.status_ordem,

        JSONB_BUILD_OBJECT(

            'tipo',
            'pendencia_herdada',

            'chave_contexto',
            p55_contexto_resposta_defeito(
                resposta.id,
                selecionado.defeito_id
            ),

            'ordem_numero',
            pendencia.ordem_numero,

            'modulo_codigo',
            pendencia.modulo_codigo
        )

    FROM checklist_respostas resposta


    JOIN checklist_resposta_defeitos selecionado
      ON selecionado.resposta_id =
            resposta.id


    JOIN regras_roteamento regra
      ON regra.item_id =
            resposta.item_id

     AND regra.resposta_gatilho =
            resposta.resposta

     AND regra.gerar_ordem =
            TRUE

     AND regra.ativo =
            TRUE


    JOIN LATERAL (

        SELECT

            ordem.id
                AS ordem_id,

            ordem.numero
                AS ordem_numero,

            ordem.modulo_id,

            modulo.codigo
                AS modulo_codigo,

            ordem.status
                AS status_ordem

        FROM ordens_trabalho ordem


        JOIN ordem_servico_itens item_os
          ON item_os.ordem_id =
                ordem.id


        LEFT JOIN checklist_respostas
            resposta_origem

          ON resposta_origem.id =
                item_os.checklist_resposta_id


        LEFT JOIN modulos modulo
          ON modulo.id =
                ordem.modulo_id


        WHERE ordem.veiculo_id =
                v_veiculo_id

          AND ordem.modulo_id =
                regra.modulo_id

          AND ordem.status NOT IN (
                'concluida',
                'cancelada'
              )

          AND item_os.defeito_id =
                selecionado.defeito_id

          AND COALESCE(
                resposta_origem.item_id,
                ordem.item_id
              ) =
                resposta.item_id

          AND p55_contexto_item_os(
                item_os.id
              ) =
                p55_contexto_resposta_defeito(
                    resposta.id,
                    selecionado.defeito_id
                )

        ORDER BY

            ordem.criado_em ASC,

            item_os.criado_em ASC

        LIMIT 1

    ) pendencia
      ON TRUE


    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'


    ON CONFLICT (

        checklist_id,

        resposta_id,

        defeito_id,

        ordem_id
    )

    DO UPDATE SET

        status_ordem =
            EXCLUDED.status_ordem,

        modulo_id =
            EXCLUDED.modulo_id,

        contexto =
            EXCLUDED.contexto;


    GET DIAGNOSTICS
        v_total =
            ROW_COUNT;


    -- --------------------------------------------------------
    -- Se a nova inspecao classificar a mesma pendencia como
    -- impeditiva, nunca reduzimos a severidade da OS existente.
    -- --------------------------------------------------------

    UPDATE ordens_trabalho ordem

    SET
        bloqueia_veiculo =
            TRUE

    WHERE ordem.bloqueia_veiculo =
            FALSE

      AND ordem.id IN (

          SELECT DISTINCT
              herdada.ordem_id

          FROM checklist_pendencias_herdadas
              herdada

          JOIN checklist_respostas resposta
            ON resposta.id =
                herdada.resposta_id

          JOIN checklist_resposta_defeitos
              selecionado

            ON selecionado.resposta_id =
                resposta.id

           AND selecionado.defeito_id =
                herdada.defeito_id

          JOIN manutencao_defeitos defeito
            ON defeito.id =
                herdada.defeito_id

          JOIN regras_roteamento regra
            ON regra.item_id =
                resposta.item_id

           AND regra.modulo_id =
                herdada.modulo_id

           AND regra.resposta_gatilho =
                resposta.resposta

           AND regra.ativo =
                TRUE

          WHERE herdada.checklist_id =
                p_checklist_id

            AND (
                regra.bloqueia_veiculo =
                    TRUE

                OR COALESCE(
                    defeito.impeditivo,
                    FALSE
                ) =
                    TRUE
            )
      );


    -- --------------------------------------------------------
    -- Registrar recorrencia na propria OS antiga.
    --
    -- Nao altera status.
    -- Nao conclui OS.
    -- --------------------------------------------------------

    INSERT INTO ordem_trabalho_historico (

        ordem_id,

        status_anterior,

        status_novo,

        observacao,

        usuario_id,

        metadata
    )

    SELECT DISTINCT

        herdada.ordem_id,

        ordem.status,

        ordem.status,

        'Pendência identificada novamente em novo checklist.',

        auth.uid(),

        JSONB_BUILD_OBJECT(

            'tipo',
            'pendencia_herdada_checklist',

            'checklist_id',
            p_checklist_id,

            'resposta_id',
            herdada.resposta_id,

            'item_id',
            herdada.item_id,

            'defeito_id',
            herdada.defeito_id,

            'contexto',
            herdada.contexto
        )

    FROM checklist_pendencias_herdadas
        herdada

    JOIN ordens_trabalho ordem
      ON ordem.id =
            herdada.ordem_id

    WHERE herdada.checklist_id =
            p_checklist_id

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          )

      AND NOT EXISTS (

          SELECT 1

          FROM ordem_trabalho_historico historico

          WHERE historico.ordem_id =
                herdada.ordem_id

            AND historico.metadata ->> 'tipo' =
                'pendencia_herdada_checklist'

            AND historico.metadata ->> 'checklist_id' =
                p_checklist_id::TEXT

            AND historico.metadata ->> 'resposta_id' =
                herdada.resposta_id::TEXT

            AND historico.metadata ->> 'defeito_id' =
                herdada.defeito_id::TEXT
      );


    RETURN
        v_total;

END

$p55b_herdadas$;


-- ============================================================
-- B4. MOTOR DE STATUS COM PROTECAO LEGADA
--
-- Um veiculo pode estar bloqueado por:
--
-- A) OS bloqueante ativa;
-- B) ocorrencia bloqueante legada ainda ativa.
--
-- Checklist continua permitido nos dois casos.
-- ============================================================

CREATE OR REPLACE FUNCTION
    recalcular_status_operacional_veiculo(
        p_veiculo_id UUID
    )

RETURNS TEXT

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_status$

DECLARE

    v_bloqueantes_os INTEGER :=
        0;

    v_bloqueantes_legados INTEGER :=
        0;

    v_total_bloqueantes INTEGER :=
        0;

    v_os_em_execucao BOOLEAN :=
        FALSE;

    v_os_aguardando_validacao BOOLEAN :=
        FALSE;

    v_legado_em_oficina BOOLEAN :=
        FALSE;

    v_legado_aguardando_validacao BOOLEAN :=
        FALSE;

    v_ocorrencia_legada_id UUID;

    v_checklist_inicial BOOLEAN :=
        FALSE;

    v_proximo_checklist DATE;

    v_status TEXT;

BEGIN

    SELECT

        COALESCE(
            veiculo.checklist_base_concluido,
            FALSE
        ),

        veiculo.data_proxima_auditoria::DATE

    INTO

        v_checklist_inicial,

        v_proximo_checklist

    FROM veiculos veiculo

    WHERE veiculo.id =
        p_veiculo_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Veiculo nao encontrado: %',
            p_veiculo_id;

    END IF;


    -- --------------------------------------------------------
    -- OS ATIVAS
    -- --------------------------------------------------------

    SELECT

        COUNT(*)::INTEGER,

        COALESCE(
            BOOL_OR(
                ordem.status =
                    'em_execucao'
            ),
            FALSE
        ),

        COALESCE(
            BOOL_OR(
                ordem.status =
                    'aguardando_validacao'
            ),
            FALSE
        )

    INTO

        v_bloqueantes_os,

        v_os_em_execucao,

        v_os_aguardando_validacao

    FROM ordens_trabalho ordem

    WHERE ordem.veiculo_id =
            p_veiculo_id

      AND ordem.bloqueia_veiculo =
            TRUE

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          );


    -- --------------------------------------------------------
    -- OCORRENCIAS LEGADAS
    --
    -- Ignoramos ocorrencia que ja possui OS ativa explicitamente
    -- vinculada, para nao contar duas vezes a mesma origem.
    -- --------------------------------------------------------

    SELECT

        COUNT(*)::INTEGER,

        MIN(
            ocorrencia.id
        ),

        COALESCE(
            BOOL_OR(
                ocorrencia.status_tratativa =
                    'em_oficina'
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

    WHERE ocorrencia.veiculo_id =
            p_veiculo_id

      AND ocorrencia.bloqueante =
            TRUE

      AND ocorrencia.status NOT IN (
            'resolvida',
            'cancelada'
          )

      AND NOT EXISTS (

          SELECT 1

          FROM ordens_trabalho ordem

          WHERE ordem.ocorrencia_id =
                ocorrencia.id

            AND ordem.status NOT IN (
                'concluida',
                'cancelada'
            )
      );


    v_total_bloqueantes :=
        v_bloqueantes_os +
        v_bloqueantes_legados;


    -- --------------------------------------------------------
    -- STATUS
    -- --------------------------------------------------------

    IF v_total_bloqueantes > 0 THEN


        IF
            v_os_em_execucao
            OR v_legado_em_oficina
        THEN

            v_status :=
                'em_oficina';


        ELSIF
            v_os_aguardando_validacao
            OR v_legado_aguardando_validacao
        THEN

            v_status :=
                'aguardando_validacao';


        ELSE

            v_status :=
                'bloqueado';

        END IF;


    ELSIF NOT COALESCE(
        v_checklist_inicial,
        FALSE
    ) THEN

        v_status :=
            'aguardando_avaliacao';


    ELSIF (
        v_proximo_checklist IS NOT NULL
        AND v_proximo_checklist <
            CURRENT_DATE
    ) THEN

        v_status :=
            'checklist_vencido';


    ELSE

        v_status :=
            'liberado';

    END IF;


    UPDATE veiculos

    SET

        status_operacional =
            v_status,


        -- Este campo agora representa bloqueio OPERACIONAL.
        -- Ele NAO bloqueia a execucao de um checklist.
        bloqueado_checklist =
            (
                v_total_bloqueantes >
                    0
            ),


        ocorrencia_bloqueante_id =
            v_ocorrencia_legada_id,


        bloqueio_motivo =
            CASE

                WHEN
                    v_bloqueantes_os > 0
                    AND
                    v_bloqueantes_legados > 0

                THEN
                    'Existem pendências operacionais bloqueantes em aberto.'


                WHEN
                    v_bloqueantes_os > 0

                THEN
                    'Existe Ordem de Serviço bloqueante em aberto.'


                WHEN
                    v_bloqueantes_legados > 0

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


                WHEN
                    v_total_bloqueantes = 0

                THEN
                    NULL


                ELSE
                    data_bloqueio

            END,


        data_liberacao_operacional =
            CASE

                WHEN
                    v_status =
                        'liberado'

                    AND status_operacional
                        IS DISTINCT FROM
                        'liberado'

                THEN
                    NOW()


                ELSE
                    data_liberacao_operacional

            END

    WHERE id =
        p_veiculo_id;


    RETURN
        v_status;

END

$p55b_status$;


-- ============================================================
-- B5. OCORRENCIA LEGADA TAMBEM RECALCULA STATUS
-- ============================================================

CREATE OR REPLACE FUNCTION
    trg_recalcular_status_operacional_ocorrencia()

RETURNS TRIGGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_trigger_ocorrencia$

BEGIN

    IF TG_OP =
        'DELETE'
    THEN

        PERFORM
            recalcular_status_operacional_veiculo(
                OLD.veiculo_id
            );

        RETURN
            OLD;

    END IF;


    PERFORM
        recalcular_status_operacional_veiculo(
            NEW.veiculo_id
        );


    IF
        TG_OP =
            'UPDATE'

        AND OLD.veiculo_id
            IS DISTINCT FROM
            NEW.veiculo_id

    THEN

        PERFORM
            recalcular_status_operacional_veiculo(
                OLD.veiculo_id
            );

    END IF;


    RETURN
        NEW;

END

$p55b_trigger_ocorrencia$;


DROP TRIGGER IF EXISTS
    recalcular_status_operacional_apos_ocorrencia

ON ocorrencias;


CREATE TRIGGER
    recalcular_status_operacional_apos_ocorrencia

AFTER INSERT
   OR DELETE
   OR UPDATE OF
        status,
        bloqueante,
        status_tratativa,
        veiculo_id

ON ocorrencias

FOR EACH ROW

EXECUTE FUNCTION
    trg_recalcular_status_operacional_ocorrencia();


-- ============================================================
-- B6. NOVO MOTOR DE ROTEAMENTO CONTINUO
--
-- Fluxo:
--
-- 1. valida checklist;
-- 2. identifica pendencias herdadas;
-- 3. remove herdadas do conjunto "a criar";
-- 4. agrupa somente defeitos novos por modulo;
-- 5. cria OS somente para defeitos novos;
-- 6. OS antiga continua aberta sem duplicacao;
-- 7. resposta OK nao fecha nada automaticamente.
-- ============================================================

CREATE OR REPLACE FUNCTION
    processar_roteamento_checklist(
        p_checklist_id UUID
    )

RETURNS TABLE (

    ordem_id UUID,

    numero BIGINT,

    modulo_codigo TEXT,

    quantidade_itens BIGINT
)

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_roteamento$

DECLARE

    v_usuario UUID;

    v_checklist RECORD;

    v_origem_id UUID;

    v_destino RECORD;

    v_ordem_id UUID;

    v_numero BIGINT;

    v_ordem_criada BOOLEAN;

    v_prazo TIMESTAMPTZ;

    v_erro TEXT;

BEGIN

    -- --------------------------------------------------------
    -- USUARIO
    -- --------------------------------------------------------

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    -- --------------------------------------------------------
    -- CHECKLIST
    -- --------------------------------------------------------

    SELECT

        checklist.id,

        checklist.veiculo_id,

        checklist.km,

        checklist.responsavel_id

    INTO
        v_checklist

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF
        v_checklist.responsavel_id
            IS DISTINCT FROM
            v_usuario

        AND get_user_perfil() <>
            'admin'

    THEN

        RAISE EXCEPTION
            'Sem permissao para processar este checklist.';

    END IF;


    -- --------------------------------------------------------
    -- TODA NC PRECISA TER DEFEITO
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_resposta_defeitos
              relacao

          WHERE relacao.resposta_id =
                resposta.id
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem defeito selecionado: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- DEFEITO PRECISA PERTENCER AO ITEM
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(

            item.nome ||
            ' -> ' ||
            defeito.nome,

            '; '
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    JOIN checklist_resposta_defeitos
        selecionado

      ON selecionado.resposta_id =
            resposta.id

    JOIN manutencao_defeitos defeito
      ON defeito.id =
            selecionado.defeito_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_item_defeitos
              permitido

          WHERE permitido.item_id =
                resposta.item_id

            AND permitido.defeito_id =
                selecionado.defeito_id

            AND permitido.ativo =
                TRUE
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Defeitos fora da matriz do checklist: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- TODA NC PRECISA TER ROTA UNICA
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND (

          SELECT COUNT(*)

          FROM regras_roteamento regra

          JOIN modulos modulo
            ON modulo.id =
                regra.modulo_id

           AND modulo.ativo =
                TRUE

           AND modulo.setor_id =
                regra.setor_id

          WHERE regra.item_id =
                resposta.item_id

            AND regra.resposta_gatilho =
                resposta.resposta

            AND regra.gerar_ordem =
                TRUE

            AND regra.ativo =
                TRUE

      ) <> 1;


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem rota unica: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- ORIGEM
    -- --------------------------------------------------------

    SELECT
        origem.id

    INTO
        v_origem_id

    FROM manutencao_origens_os origem

    WHERE origem.codigo =
            'checklist'

      AND origem.ativo =
            TRUE

    LIMIT 1;


    IF v_origem_id IS NULL THEN

        RAISE EXCEPTION
            'Origem de OS "checklist" nao encontrada.';

    END IF;


    -- --------------------------------------------------------
    -- IDENTIFICAR O QUE JA ESTA EM TRATATIVA
    -- --------------------------------------------------------

    PERFORM
        registrar_pendencias_herdadas_checklist(
            p_checklist_id
        );


    -- --------------------------------------------------------
    -- SOMENTE DEFEITOS NOVOS ENTRAM NO LOOP
    -- --------------------------------------------------------

    FOR v_destino IN

        SELECT

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo
                AS modulo_codigo,

            modulo.nome
                AS modulo_nome,


            CASE

                WHEN BOOL_OR(

                    COALESCE(
                        defeito.impeditivo,
                        FALSE
                    )

                )

                THEN
                    'critica'


                ELSE

                    CASE MAX(

                        CASE regra.prioridade

                            WHEN 'critica'
                                THEN 4

                            WHEN 'alta'
                                THEN 3

                            WHEN 'media'
                                THEN 2

                            ELSE 1

                        END
                    )

                        WHEN 4
                            THEN 'critica'

                        WHEN 3
                            THEN 'alta'

                        WHEN 2
                            THEN 'media'

                        ELSE
                            'baixa'

                    END

            END
                AS prioridade,


            BOOL_OR(

                regra.bloqueia_veiculo

                OR COALESCE(
                    defeito.impeditivo,
                    FALSE
                )

            )
                AS bloqueia_veiculo,


            MIN(
                regra.sla_minutos
            )
                AS sla_minutos


        FROM checklist_respostas resposta


        JOIN regras_roteamento regra
          ON regra.item_id =
                resposta.item_id

         AND regra.resposta_gatilho =
                resposta.resposta

         AND regra.gerar_ordem =
                TRUE

         AND regra.ativo =
                TRUE


        JOIN modulos modulo
          ON modulo.id =
                regra.modulo_id

         AND modulo.ativo =
                TRUE


        JOIN checklist_resposta_defeitos
            selecionado

          ON selecionado.resposta_id =
                resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id


        WHERE resposta.checklist_id =
                p_checklist_id

          AND resposta.resposta =
                'nao_ok'


          AND NOT EXISTS (

              SELECT 1

              FROM checklist_pendencias_herdadas
                  herdada

              JOIN ordens_trabalho ordem_herdada
                ON ordem_herdada.id =
                    herdada.ordem_id

              WHERE herdada.checklist_id =
                    p_checklist_id

                AND herdada.resposta_id =
                    resposta.id

                AND herdada.defeito_id =
                    selecionado.defeito_id

                AND ordem_herdada.status NOT IN (
                    'concluida',
                    'cancelada'
                )
          )


        GROUP BY

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo,

            modulo.nome


        ORDER BY
            modulo.codigo

    LOOP

        -- ----------------------------------------------------
        -- PRAZO
        -- ----------------------------------------------------

        v_prazo :=
            NULL;


        IF
            v_destino.sla_minutos
                IS NOT NULL
        THEN

            v_prazo :=
                NOW() +
                MAKE_INTERVAL(
                    mins =>
                        v_destino.sla_minutos
                );

        END IF;


        -- ----------------------------------------------------
        -- UMA OS NOVA POR CHECKLIST + MODULO
        -- ----------------------------------------------------

        v_ordem_id :=
            NULL;

        v_numero :=
            NULL;

        v_ordem_criada :=
            FALSE;


        INSERT INTO ordens_trabalho (

            veiculo_id,

            setor_id,

            modulo_id,

            checklist_id,

            item_id,

            origem_tipo,

            titulo,

            descricao,

            prioridade,

            status,

            bloqueia_veiculo,

            km_abertura,

            prazo_em,

            aberta_por,

            metadata,

            tipo_os,

            execucao_tipo,

            origem_os_id,

            area_id,

            retorno_previsto,

            prestador_externo
        )

        VALUES (

            v_checklist.veiculo_id,

            v_destino.setor_id,

            v_destino.modulo_id,

            p_checklist_id,

            NULL,

            'checklist',

            'Checklist - ' ||
                v_destino.modulo_nome,

            'OS criada automaticamente a partir das não conformidades novas identificadas no checklist.',

            v_destino.prioridade,

            'aberta',

            v_destino.bloqueia_veiculo,

            v_checklist.km,

            v_prazo,

            v_usuario,

            JSONB_BUILD_OBJECT(

                'origem',
                'checklist_automatico',

                'checklist_id',
                p_checklist_id,

                'modulo_codigo',
                v_destino.modulo_codigo,

                'motor',
                'p55_continuo'
            ),

            'corretiva',

            'interna',

            v_origem_id,

            NULL,

            NULL,

            NULL
        )

        ON CONFLICT
        DO NOTHING

        RETURNING

            id,

            ordens_trabalho.numero

        INTO

            v_ordem_id,

            v_numero;


        IF v_ordem_id IS NOT NULL THEN

            v_ordem_criada :=
                TRUE;

        ELSE

            SELECT

                ordem.id,

                ordem.numero

            INTO

                v_ordem_id,

                v_numero

            FROM ordens_trabalho ordem

            WHERE ordem.checklist_id =
                    p_checklist_id

              AND ordem.modulo_id =
                    v_destino.modulo_id

              AND ordem.origem_tipo =
                    'checklist'

            ORDER BY
                ordem.criado_em

            LIMIT 1;

        END IF;


        IF v_ordem_id IS NULL THEN

            RAISE EXCEPTION
                'Nao foi possivel criar/localizar OS para modulo %.',
                v_destino.modulo_codigo;

        END IF;


        -- ----------------------------------------------------
        -- ITENS NOVOS DA OS
        --
        -- Pendencias herdadas ficam fora deste INSERT.
        -- ----------------------------------------------------

        INSERT INTO ordem_servico_itens (

            ordem_id,

            grupo_id,

            defeito_id,

            observacao_abertura,

            ordem,

            criado_por,

            checklist_resposta_id,

            metadata
        )

        SELECT

            v_ordem_id,

            defeito.grupo_id,

            defeito.id,

            NULLIF(
                TRIM(
                    COALESCE(
                        resposta.observacao,
                        ''
                    )
                ),
                ''
            ),

            ROW_NUMBER() OVER (

                ORDER BY
                    item.nome,
                    defeito.nome

            )::INTEGER,

            v_usuario,

            resposta.id,


            JSONB_BUILD_OBJECT(

                'checklist_id',
                    p_checklist_id,

                'resposta_id',
                    resposta.id,

                'item_id',
                    item.id,

                'item_nome',
                    item.nome,

                'defeito_nome',
                    defeito.nome,


                'fotos',

                COALESCE(

                    (

                        SELECT

                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'id',
                                        foto.id,

                                    'storage_path',
                                        foto.storage_path,

                                    'nome_original',
                                        foto.nome_original
                                )
                            )

                        FROM checklist_fotos foto

                        WHERE foto.resposta_id =
                            resposta.id
                    ),

                    '[]'::JSONB
                ),


                'pneus',

                COALESCE(

                    (

                        SELECT

                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'lado',
                                        pneu.lado,

                                    'eixo',
                                        pneu.eixo,

                                    'posicao',
                                        pneu.posicao,

                                    'ordem',
                                        pneu.ordem
                                )

                                ORDER BY
                                    pneu.ordem
                            )

                        FROM checklist_resposta_pneus pneu

                        WHERE pneu.resposta_id =
                                resposta.id

                          AND pneu.defeito_id =
                                defeito.id
                    ),

                    '[]'::JSONB
                )
            )


        FROM checklist_respostas resposta


        JOIN checklist_items item
          ON item.id =
                resposta.item_id


        JOIN regras_roteamento regra
          ON regra.item_id =
                resposta.item_id

         AND regra.resposta_gatilho =
                resposta.resposta

         AND regra.gerar_ordem =
                TRUE

         AND regra.ativo =
                TRUE

         AND regra.modulo_id =
                v_destino.modulo_id


        JOIN checklist_resposta_defeitos
            selecionado

          ON selecionado.resposta_id =
                resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id


        WHERE resposta.checklist_id =
                p_checklist_id

          AND resposta.resposta =
                'nao_ok'


          AND NOT EXISTS (

              SELECT 1

              FROM checklist_pendencias_herdadas
                  herdada

              JOIN ordens_trabalho ordem_herdada
                ON ordem_herdada.id =
                    herdada.ordem_id

              WHERE herdada.checklist_id =
                    p_checklist_id

                AND herdada.resposta_id =
                    resposta.id

                AND herdada.defeito_id =
                    selecionado.defeito_id

                AND ordem_herdada.status NOT IN (
                    'concluida',
                    'cancelada'
                )
          )


        ON CONFLICT
        DO NOTHING;


        -- ----------------------------------------------------
        -- HISTORICO APENAS SE A OS FOI CRIADA AGORA
        -- ----------------------------------------------------

        IF v_ordem_criada THEN

            INSERT INTO ordem_trabalho_historico (

                ordem_id,

                status_anterior,

                status_novo,

                observacao,

                usuario_id,

                metadata
            )

            VALUES (

                v_ordem_id,

                NULL,

                'aberta',

                'OS criada automaticamente pelo motor contínuo de checklist.',

                v_usuario,

                JSONB_BUILD_OBJECT(

                    'checklist_id',
                        p_checklist_id,

                    'modulo_codigo',
                        v_destino.modulo_codigo,

                    'motor',
                        'p55_continuo'
                )
            );

        END IF;


        -- ----------------------------------------------------
        -- RETORNO
        --
        -- Apenas OS do checklist atual entram aqui.
        -- OS herdada nao e retornada como "nova",
        -- evitando novo email de abertura.
        -- ----------------------------------------------------

        RETURN QUERY

        SELECT

            v_ordem_id,

            v_numero,

            v_destino.modulo_codigo::TEXT,

            (

                SELECT
                    COUNT(*)::BIGINT

                FROM ordem_servico_itens item_os

                WHERE item_os.ordem_id =
                    v_ordem_id
            );

    END LOOP;


    PERFORM
        recalcular_status_operacional_veiculo(
            v_checklist.veiculo_id
        );


    RETURN;

END

$p55b_roteamento$;


REVOKE ALL

ON FUNCTION
    processar_roteamento_checklist(UUID)

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION
    processar_roteamento_checklist(UUID)

TO authenticated;


-- ============================================================
-- B7. RECALCULO INICIAL
--
-- Executado somente quando a migration for aplicada.
--
-- Hoje a migration continua apenas LOCAL.
-- ============================================================

DO $p55b_recalcular$

DECLARE

    v_veiculo RECORD;

BEGIN

    FOR v_veiculo IN

        SELECT
            id

        FROM veiculos

    LOOP

        PERFORM
            recalcular_status_operacional_veiculo(
                v_veiculo.id
            );

    END LOOP;

END

$p55b_recalcular$;


-- ============================================================
-- B8. VALIDACAO ESTRUTURAL
-- ============================================================

DO $p55b_validacao$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'p55_contexto_resposta_defeito'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: helper de contexto da resposta ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'registrar_pendencias_herdadas_checklist'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: motor de heranca ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'processar_roteamento_checklist'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: motor continuo de roteamento ausente.';

    END IF;

END

$p55b_validacao$;


-- ============================================================
-- FIM P5.5-B
-- ============================================================



-- ============================================================
-- P5.5-B - FUNDACAO DEFINITIVA
--
-- PERFIL
-- TEMPLATE
-- CONTROLADOR
-- CONTEXTO
-- PENDENCIA HERDADA
-- CONTINUIDADE DE OS
-- ============================================================


-- ============================================================
-- B1. PERFIL -> TEMPLATE / CONTROLADOR / LAYOUT
-- ============================================================

ALTER TABLE checklist_perfis

    ADD COLUMN IF NOT EXISTS
        template_id UUID,

    ADD COLUMN IF NOT EXISTS
        controlador_modulo_id UUID,

    ADD COLUMN IF NOT EXISTS
        layout_mobile TEXT NOT NULL
        DEFAULT 'padrao';


DO $p55b_fks$

BEGIN

    IF NOT EXISTS (

        SELECT 1
        FROM pg_constraint

        WHERE conname =
            'checklist_perfis_template_fk'

    ) THEN

        ALTER TABLE checklist_perfis

            ADD CONSTRAINT
                checklist_perfis_template_fk

            FOREIGN KEY (
                template_id
            )

            REFERENCES checklist_templates(id)

            ON DELETE SET NULL;

    END IF;


    IF NOT EXISTS (

        SELECT 1
        FROM pg_constraint

        WHERE conname =
            'checklist_perfis_controlador_fk'

    ) THEN

        ALTER TABLE checklist_perfis

            ADD CONSTRAINT
                checklist_perfis_controlador_fk

            FOREIGN KEY (
                controlador_modulo_id
            )

            REFERENCES modulos(id)

            ON DELETE SET NULL;

    END IF;

END

$p55b_fks$;


ALTER TABLE checklist_perfis

    DROP CONSTRAINT IF EXISTS
        checklist_perfis_layout_mobile_check;


ALTER TABLE checklist_perfis

    ADD CONSTRAINT
        checklist_perfis_layout_mobile_check

    CHECK (

        layout_mobile IN (

            'padrao',

            'cavalo',

            'carreta',

            'veiculo_leve',

            'utilitario'
        )
    );


CREATE INDEX IF NOT EXISTS
    checklist_perfis_template_idx

ON checklist_perfis (
    template_id
);


CREATE INDEX IF NOT EXISTS
    checklist_perfis_controlador_idx

ON checklist_perfis (
    controlador_modulo_id
);


-- ============================================================
-- B2. CONTEXTOS DE INSPECAO
--
-- Natureza continua em checklists.tipo:
--
-- inicial
-- periodico
-- operacional
--
-- Contexto e um segundo eixo independente.
-- ============================================================

CREATE TABLE IF NOT EXISTS
    checklist_contextos (

        id UUID PRIMARY KEY
            DEFAULT gen_random_uuid(),

        codigo TEXT NOT NULL
            UNIQUE,

        nome TEXT NOT NULL,

        descricao TEXT,

        ativo BOOLEAN NOT NULL
            DEFAULT TRUE,

        ordem SMALLINT NOT NULL
            DEFAULT 0,

        criado_em TIMESTAMPTZ NOT NULL
            DEFAULT NOW(),

        atualizado_em TIMESTAMPTZ NOT NULL
            DEFAULT NOW()
    );


DROP TRIGGER IF EXISTS
    set_updated_at_checklist_contextos

ON checklist_contextos;


CREATE TRIGGER
    set_updated_at_checklist_contextos

BEFORE UPDATE
ON checklist_contextos

FOR EACH ROW

EXECUTE FUNCTION
    trigger_set_updated_at();


INSERT INTO checklist_contextos (

    codigo,
    nome,
    descricao,
    ordem
)

VALUES

    (
        'rotina',
        'Rotina',
        'Inspeção normal do veículo.',
        10
    ),

    (
        'entrada_p4',
        'Entrada no P4',
        'Inspeção operacional de entrada no P4.',
        20
    ),

    (
        'saida_p4',
        'Saída do P4',
        'Inspeção operacional de saída do P4.',
        30
    ),

    (
        'saida_veiculo',
        'Saída do veículo',
        'Inspeção realizada na saída operacional.',
        40
    ),

    (
        'retorno',
        'Retorno',
        'Inspeção realizada no retorno operacional.',
        50
    ),

    (
        'troca_motorista',
        'Troca de motorista',
        'Inspeção relacionada à troca de motorista.',
        60
    )

ON CONFLICT (codigo)

DO UPDATE SET

    nome =
        EXCLUDED.nome,

    descricao =
        EXCLUDED.descricao,

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE,

    atualizado_em =
        NOW();


-- ============================================================
-- B3. CONTEXTOS PERMITIDOS POR PERFIL
-- ============================================================

CREATE TABLE IF NOT EXISTS
    checklist_perfil_contextos (

        id UUID PRIMARY KEY
            DEFAULT gen_random_uuid(),

        perfil_id UUID NOT NULL

            REFERENCES checklist_perfis(id)
            ON DELETE CASCADE,

        contexto_id UUID NOT NULL

            REFERENCES checklist_contextos(id)
            ON DELETE CASCADE,

        natureza tipo_checklist NOT NULL,

        padrao BOOLEAN NOT NULL
            DEFAULT FALSE,

        ativo BOOLEAN NOT NULL
            DEFAULT TRUE,

        criado_em TIMESTAMPTZ NOT NULL
            DEFAULT NOW(),

        UNIQUE (
            perfil_id,
            contexto_id,
            natureza
        )
    );


CREATE INDEX IF NOT EXISTS
    checklist_perfil_contextos_perfil_idx

ON checklist_perfil_contextos (
    perfil_id,
    ativo
);


-- ============================================================
-- B4. CHECKLIST REGISTRA PERFIL + CONTEXTO
--
-- template_version_id continua sendo snapshot da versão usada.
-- ============================================================

ALTER TABLE checklists

    ADD COLUMN IF NOT EXISTS
        checklist_perfil_id UUID,

    ADD COLUMN IF NOT EXISTS
        contexto_id UUID;


DO $p55b_checklist_fks$

BEGIN

    IF NOT EXISTS (

        SELECT 1
        FROM pg_constraint

        WHERE conname =
            'checklists_perfil_fk'

    ) THEN

        ALTER TABLE checklists

            ADD CONSTRAINT
                checklists_perfil_fk

            FOREIGN KEY (
                checklist_perfil_id
            )

            REFERENCES checklist_perfis(id)

            ON DELETE SET NULL;

    END IF;


    IF NOT EXISTS (

        SELECT 1
        FROM pg_constraint

        WHERE conname =
            'checklists_contexto_fk'

    ) THEN

        ALTER TABLE checklists

            ADD CONSTRAINT
                checklists_contexto_fk

            FOREIGN KEY (
                contexto_id
            )

            REFERENCES checklist_contextos(id)

            ON DELETE SET NULL;

    END IF;

END

$p55b_checklist_fks$;


CREATE INDEX IF NOT EXISTS
    checklists_perfil_idx

ON checklists (
    checklist_perfil_id
);


CREATE INDEX IF NOT EXISTS
    checklists_contexto_idx

ON checklists (
    contexto_id
);


-- ============================================================
-- B5. CONTEXTO TECNICO DO DEFEITO
--
-- Para pneus ja existe estrutura propria.
--
-- Para outros itens podemos guardar:
--
-- {"lado":"direito"}
-- {"lado":"esquerdo"}
-- {"posicao":"dianteiro"}
--
-- etc.
-- ============================================================

ALTER TABLE checklist_resposta_defeitos

    ADD COLUMN IF NOT EXISTS
        contexto JSONB NOT NULL
        DEFAULT '{}'::JSONB;


CREATE INDEX IF NOT EXISTS
    checklist_resposta_defeitos_contexto_idx

ON checklist_resposta_defeitos
USING GIN (
    contexto
);


-- ============================================================
-- B6. PENDENCIA HERDADA MAIS RICA
-- ============================================================

ALTER TABLE checklist_pendencias_herdadas

    ADD COLUMN IF NOT EXISTS
        contexto_chave JSONB NOT NULL
        DEFAULT '{}'::JSONB,

    ADD COLUMN IF NOT EXISTS
        validacao_solicitada BOOLEAN NOT NULL
        DEFAULT FALSE,

    ADD COLUMN IF NOT EXISTS
        validacao_solicitada_em TIMESTAMPTZ,

    ADD COLUMN IF NOT EXISTS
        validacao_solicitada_por UUID,

    ADD COLUMN IF NOT EXISTS
        observacao_campo TEXT;


DO $p55b_pendencia_fk$

BEGIN

    IF NOT EXISTS (

        SELECT 1
        FROM pg_constraint

        WHERE conname =
            'checklist_pendencia_validacao_usuario_fk'

    ) THEN

        ALTER TABLE checklist_pendencias_herdadas

            ADD CONSTRAINT
                checklist_pendencia_validacao_usuario_fk

            FOREIGN KEY (
                validacao_solicitada_por
            )

            REFERENCES auth.users(id)

            ON DELETE SET NULL;

    END IF;

END

$p55b_pendencia_fk$;


CREATE INDEX IF NOT EXISTS
    checklist_pendencias_contexto_idx

ON checklist_pendencias_herdadas
USING GIN (
    contexto_chave
);


-- ============================================================
-- B7. CONTEXTO NORMALIZADO DA RESPOSTA/DEFEITO
-- ============================================================

CREATE OR REPLACE FUNCTION
    contexto_tecnico_resposta_defeito(
        p_resposta_id UUID,
        p_defeito_id UUID
    )

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55b_contexto$

DECLARE

    v_contexto JSONB :=
        '{}'::JSONB;

    v_posicoes JSONB;

BEGIN

    SELECT
        COALESCE(
            relacao.contexto,
            '{}'::JSONB
        )

    INTO
        v_contexto

    FROM checklist_resposta_defeitos relacao

    WHERE relacao.resposta_id =
            p_resposta_id

      AND relacao.defeito_id =
            p_defeito_id

    LIMIT 1;


    SELECT

        JSONB_AGG(

            JSONB_BUILD_OBJECT(

                'lado',
                pneu.lado,

                'eixo',
                pneu.eixo,

                'posicao',
                pneu.posicao
            )

            ORDER BY
                pneu.lado,
                pneu.eixo NULLS FIRST,
                pneu.posicao
        )

    INTO
        v_posicoes

    FROM checklist_resposta_pneus pneu

    WHERE pneu.resposta_id =
            p_resposta_id

      AND pneu.defeito_id =
            p_defeito_id;


    IF v_posicoes IS NOT NULL THEN

        RETURN
            JSONB_BUILD_OBJECT(

                'tipo',
                'pneu',

                'posicoes',
                v_posicoes
            );

    END IF;


    RETURN
        JSONB_BUILD_OBJECT(

            'tipo',
            'item',

            'dados',
            COALESCE(
                v_contexto,
                '{}'::JSONB
            )
        );

END

$p55b_contexto$;


REVOKE ALL

ON FUNCTION
    contexto_tecnico_resposta_defeito(
        UUID,
        UUID
    )

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION
    contexto_tecnico_resposta_defeito(
        UUID,
        UUID
    )

TO authenticated;


-- ============================================================
-- B8. DETECTAR PENDENCIA ATIVA EQUIVALENTE
--
-- CHAVE:
--
-- veiculo
-- + modulo
-- + item
-- + defeito
-- + contexto/posicao
-- ============================================================

CREATE OR REPLACE FUNCTION
    encontrar_pendencia_equivalente(
        p_veiculo_id UUID,
        p_modulo_id UUID,
        p_item_id UUID,
        p_defeito_id UUID,
        p_contexto JSONB
    )

RETURNS TABLE (

    ordem_id UUID,

    ordem_numero BIGINT,

    status_ordem TEXT
)

LANGUAGE sql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55b_encontrar$

    SELECT

        ordem.id,

        ordem.numero,

        ordem.status

    FROM ordens_trabalho ordem


    JOIN ordem_servico_itens item_os
      ON item_os.ordem_id =
            ordem.id


    LEFT JOIN checklist_respostas
        resposta_origem

      ON resposta_origem.id =
            item_os.checklist_resposta_id


    WHERE ordem.veiculo_id =
            p_veiculo_id

      AND ordem.modulo_id =
            p_modulo_id

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          )

      AND item_os.defeito_id =
            p_defeito_id

      AND COALESCE(
            resposta_origem.item_id,
            ordem.item_id
          ) =
            p_item_id

      AND (

          CASE

              WHEN item_os.checklist_resposta_id
                    IS NOT NULL

              THEN
                  contexto_tecnico_resposta_defeito(
                      item_os.checklist_resposta_id,
                      item_os.defeito_id
                  )

              ELSE
                  COALESCE(
                      item_os.metadata ->
                          'contexto_operacional',

                      JSONB_BUILD_OBJECT(
                          'tipo',
                          'item',

                          'dados',
                          '{}'::JSONB
                      )
                  )

          END

      ) =
        COALESCE(
            p_contexto,
            JSONB_BUILD_OBJECT(
                'tipo',
                'item',

                'dados',
                '{}'::JSONB
            )
        )

    ORDER BY
        ordem.criado_em ASC

    LIMIT 1;

$p55b_encontrar$;


REVOKE ALL

ON FUNCTION
    encontrar_pendencia_equivalente(
        UUID,
        UUID,
        UUID,
        UUID,
        JSONB
    )

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION
    encontrar_pendencia_equivalente(
        UUID,
        UUID,
        UUID,
        UUID,
        JSONB
    )

TO authenticated;


-- ============================================================
-- B9. REGISTRAR PENDENCIAS HERDADAS
--
-- Nao cria resposta manual.
--
-- A pendencia herdada existe paralelamente a resposta do item,
-- permitindo:
--
-- pendencia antiga
-- +
-- problema novo no mesmo item.
-- ============================================================

CREATE OR REPLACE FUNCTION
    registrar_pendencias_herdadas_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_herdadas$

DECLARE

    v_veiculo_id UUID;

    v_total INTEGER :=
        0;

BEGIN

    SELECT
        checklist.veiculo_id

    INTO
        v_veiculo_id

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF v_veiculo_id IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao encontrado: %',
            p_checklist_id;

    END IF;


    INSERT INTO checklist_pendencias_herdadas (

        checklist_id,

        veiculo_id,

        resposta_id,

        item_id,

        defeito_id,

        ordem_id,

        modulo_id,

        status_ordem,

        contexto,

        contexto_chave
    )

    SELECT

        p_checklist_id,

        v_veiculo_id,

        resposta.id,

        resposta.item_id,

        selecionado.defeito_id,

        pendencia.ordem_id,

        regra.modulo_id,

        pendencia.status_ordem,

        JSONB_BUILD_OBJECT(

            'origem',
            'pendencia_preexistente',

            'ordem_numero',
            pendencia.ordem_numero,

            'modulo_codigo',
            modulo.codigo
        ),

        contexto_tecnico_resposta_defeito(
            resposta.id,
            selecionado.defeito_id
        )


    FROM checklist_respostas resposta


    JOIN checklist_resposta_defeitos
        selecionado

      ON selecionado.resposta_id =
            resposta.id


    JOIN regras_roteamento regra
      ON regra.item_id =
            resposta.item_id

     AND regra.resposta_gatilho =
            resposta.resposta

     AND regra.gerar_ordem =
            TRUE

     AND regra.ativo =
            TRUE


    JOIN modulos modulo
      ON modulo.id =
            regra.modulo_id


    JOIN LATERAL

        encontrar_pendencia_equivalente(

            v_veiculo_id,

            regra.modulo_id,

            resposta.item_id,

            selecionado.defeito_id,

            contexto_tecnico_resposta_defeito(
                resposta.id,
                selecionado.defeito_id
            )

        ) pendencia

      ON TRUE


    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'


    ON CONFLICT (

        checklist_id,

        resposta_id,

        defeito_id,

        ordem_id
    )

    DO UPDATE SET

        status_ordem =
            EXCLUDED.status_ordem,

        modulo_id =
            EXCLUDED.modulo_id,

        contexto =
            EXCLUDED.contexto,

        contexto_chave =
            EXCLUDED.contexto_chave;


    GET DIAGNOSTICS
        v_total =
            ROW_COUNT;


    -- Registrar recorrencia na OS antiga.
    INSERT INTO ordem_trabalho_historico (

        ordem_id,

        status_anterior,

        status_novo,

        observacao,

        usuario_id,

        metadata
    )

    SELECT

        herdada.ordem_id,

        ordem.status,

        ordem.status,

        'Pendência identificada novamente em novo checklist.',

        auth.uid(),

        JSONB_BUILD_OBJECT(

            'tipo',
            'pendencia_herdada_checklist',

            'checklist_id',
            p_checklist_id,

            'resposta_id',
            herdada.resposta_id,

            'item_id',
            herdada.item_id,

            'defeito_id',
            herdada.defeito_id,

            'contexto',
            herdada.contexto_chave
        )

    FROM checklist_pendencias_herdadas herdada


    JOIN ordens_trabalho ordem
      ON ordem.id =
            herdada.ordem_id


    WHERE herdada.checklist_id =
            p_checklist_id


      AND NOT EXISTS (

          SELECT 1

          FROM ordem_trabalho_historico historico

          WHERE historico.ordem_id =
                herdada.ordem_id

            AND historico.metadata ->> 'tipo' =
                'pendencia_herdada_checklist'

            AND historico.metadata ->> 'checklist_id' =
                p_checklist_id::TEXT

            AND historico.metadata ->> 'defeito_id' =
                herdada.defeito_id::TEXT
      );


    RETURN
        v_total;

END

$p55b_herdadas$;


-- ============================================================
-- B10. SOLICITAR VALIDACAO DE CAMPO
--
-- O operador apenas informa:
--
-- "aparenta estar corrigido"
--
-- A OS NAO e concluida.
-- ============================================================

CREATE OR REPLACE FUNCTION
    solicitar_validacao_pendencia_checklist(
        p_pendencia_id UUID,
        p_observacao TEXT DEFAULT NULL
    )

RETURNS BOOLEAN

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55b_validacao_campo$

DECLARE

    v_usuario UUID;

    v_pendencia RECORD;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT
        *

    INTO
        v_pendencia

    FROM checklist_pendencias_herdadas

    WHERE id =
        p_pendencia_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Pendencia nao encontrada.';

    END IF;


    UPDATE checklist_pendencias_herdadas

    SET

        validacao_solicitada =
            TRUE,

        validacao_solicitada_em =
            NOW(),

        validacao_solicitada_por =
            v_usuario,

        observacao_campo =
            NULLIF(
                BTRIM(
                    COALESCE(
                        p_observacao,
                        ''
                    )
                ),
                ''
            )

    WHERE id =
        p_pendencia_id;


    INSERT INTO ordem_trabalho_historico (

        ordem_id,

        status_anterior,

        status_novo,

        observacao,

        usuario_id,

        metadata
    )

    SELECT

        ordem.id,

        ordem.status,

        ordem.status,

        COALESCE(
            NULLIF(
                BTRIM(
                    p_observacao
                ),
                ''
            ),
            'Inspeção de campo indica que a pendência aparenta estar corrigida. Validação solicitada.'
        ),

        v_usuario,

        JSONB_BUILD_OBJECT(

            'tipo',
            'solicitacao_validacao_campo',

            'pendencia_id',
            p_pendencia_id,

            'checklist_id',
            v_pendencia.checklist_id
        )

    FROM ordens_trabalho ordem

    WHERE ordem.id =
        v_pendencia.ordem_id;


    RETURN TRUE;

END

$p55b_validacao_campo$;


REVOKE ALL

ON FUNCTION
    solicitar_validacao_pendencia_checklist(
        UUID,
        TEXT
    )

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION
    solicitar_validacao_pendencia_checklist(
        UUID,
        TEXT
    )

TO authenticated;


-- ============================================================
-- B11. PERFIS OPERACIONAIS
--
-- Criamos os perfis, mas NAO fazemos atribuicao automatica.
--
-- Template sera mapeado explicitamente.
-- ============================================================

INSERT INTO checklist_perfis (

    codigo,

    nome,

    descricao,

    intervalo_dias,

    exige_inicial,

    permite_operacional,

    layout_mobile,

    controlador_modulo_id,

    ordem
)

SELECT

    perfil.codigo,

    perfil.nome,

    perfil.descricao,

    perfil.intervalo_dias,

    perfil.exige_inicial,

    perfil.permite_operacional,

    perfil.layout_mobile,

    modulo.id,

    perfil.ordem

FROM (

    VALUES

        (
            'cavalo',
            'Cavalo',
            'Checklist de cavalo mecânico.',
            15,
            TRUE,
            TRUE,
            'cavalo',
            'frota',
            10
        ),

        (
            'carreta_p4',
            'Carreta P4',
            'Checklist operacional específico de carreta no P4.',
            15,
            TRUE,
            TRUE,
            'carreta',
            'manutencao_carretas',
            20
        ),

        (
            'veiculo_leve_gol',
            'Veículo leve - Gol',
            'Checklist específico dos veículos leves Gol.',
            15,
            TRUE,
            TRUE,
            'veiculo_leve',
            'abastecimento',
            30
        ),

        (
            'veiculo_leve_fiorino',
            'Veículo leve - Fiorino',
            'Checklist específico dos utilitários Fiorino.',
            15,
            TRUE,
            TRUE,
            'utilitario',
            'abastecimento',
            40
        )

) AS perfil(

    codigo,

    nome,

    descricao,

    intervalo_dias,

    exige_inicial,

    permite_operacional,

    layout_mobile,

    modulo_codigo,

    ordem
)

LEFT JOIN modulos modulo
  ON modulo.codigo =
        perfil.modulo_codigo


ON CONFLICT (codigo)

DO UPDATE SET

    nome =
        EXCLUDED.nome,

    descricao =
        EXCLUDED.descricao,

    exige_inicial =
        EXCLUDED.exige_inicial,

    permite_operacional =
        EXCLUDED.permite_operacional,

    layout_mobile =
        EXCLUDED.layout_mobile,

    controlador_modulo_id =
        COALESCE(
            EXCLUDED.controlador_modulo_id,
            checklist_perfis.controlador_modulo_id
        ),

    ordem =
        EXCLUDED.ordem,

    ativo =
        TRUE,

    atualizado_em =
        NOW();


-- ============================================================
-- B12. CONTEXTOS DOS PERFIS
-- ============================================================

-- Cavalo:
-- inicial / periodico / operacional de rotina.

INSERT INTO checklist_perfil_contextos (

    perfil_id,

    contexto_id,

    natureza,

    padrao,

    ativo
)

SELECT

    perfil.id,

    contexto.id,

    configuracao.natureza::tipo_checklist,

    configuracao.padrao,

    TRUE

FROM (

    VALUES

        ('cavalo', 'rotina', 'inicial', FALSE),
        ('cavalo', 'rotina', 'periodico', TRUE),
        ('cavalo', 'rotina', 'operacional', FALSE),

        ('carreta_p4', 'rotina', 'inicial', FALSE),
        ('carreta_p4', 'entrada_p4', 'operacional', TRUE),
        ('carreta_p4', 'saida_p4', 'operacional', FALSE),

        ('veiculo_leve_gol', 'rotina', 'inicial', FALSE),
        ('veiculo_leve_gol', 'rotina', 'periodico', TRUE),
        ('veiculo_leve_gol', 'saida_veiculo', 'operacional', FALSE),
        ('veiculo_leve_gol', 'retorno', 'operacional', FALSE),
        ('veiculo_leve_gol', 'troca_motorista', 'operacional', FALSE),

        ('veiculo_leve_fiorino', 'rotina', 'inicial', FALSE),
        ('veiculo_leve_fiorino', 'rotina', 'periodico', TRUE),
        ('veiculo_leve_fiorino', 'saida_veiculo', 'operacional', FALSE),
        ('veiculo_leve_fiorino', 'retorno', 'operacional', FALSE),
        ('veiculo_leve_fiorino', 'troca_motorista', 'operacional', FALSE)

) AS configuracao(

    perfil_codigo,

    contexto_codigo,

    natureza,

    padrao
)

JOIN checklist_perfis perfil
  ON perfil.codigo =
        configuracao.perfil_codigo

JOIN checklist_contextos contexto
  ON contexto.codigo =
        configuracao.contexto_codigo


ON CONFLICT (

    perfil_id,

    contexto_id,

    natureza
)

DO UPDATE SET

    padrao =
        EXCLUDED.padrao,

    ativo =
        TRUE;


-- ============================================================
-- B13. RLS
-- ============================================================

ALTER TABLE checklist_contextos
    ENABLE ROW LEVEL SECURITY;


ALTER TABLE checklist_perfil_contextos
    ENABLE ROW LEVEL SECURITY;


DO $p55b_rls$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM pg_policies

        WHERE schemaname =
                'public'

          AND tablename =
                'checklist_contextos'

          AND policyname =
                'checklist_contextos_authenticated_select'

    ) THEN

        CREATE POLICY
            checklist_contextos_authenticated_select

        ON checklist_contextos

        FOR SELECT

        TO authenticated

        USING (
            TRUE
        );

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM pg_policies

        WHERE schemaname =
                'public'

          AND tablename =
                'checklist_perfil_contextos'

          AND policyname =
                'checklist_perfil_contextos_authenticated_select'

    ) THEN

        CREATE POLICY
            checklist_perfil_contextos_authenticated_select

        ON checklist_perfil_contextos

        FOR SELECT

        TO authenticated

        USING (
            TRUE
        );

    END IF;

END

$p55b_rls$;


GRANT SELECT
ON checklist_contextos
TO authenticated;


GRANT SELECT
ON checklist_perfil_contextos
TO authenticated;


-- ============================================================
-- B14. VALIDACAO
-- ============================================================

DO $p55b_validacao$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.columns

        WHERE table_schema =
                'public'

          AND table_name =
                'checklist_perfis'

          AND column_name =
                'template_id'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: checklist_perfis.template_id ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.columns

        WHERE table_schema =
                'public'

          AND table_name =
                'checklists'

          AND column_name =
                'contexto_id'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: checklists.contexto_id ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.tables

        WHERE table_schema =
                'public'

          AND table_name =
                'checklist_contextos'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: checklist_contextos ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'encontrar_pendencia_equivalente'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: motor de antiduplicidade ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'solicitar_validacao_pendencia_checklist'

    ) THEN

        RAISE EXCEPTION
            'P5.5-B: solicitacao de validacao ausente.';

    END IF;

END

$p55b_validacao$;


-- ============================================================
-- FIM P5.5-B
-- ============================================================



-- ============================================================
-- P5.5-C - MOTOR CONTINUO
--
-- CHECKLIST = INSPECAO
-- PENDENCIA = CONTINUIDADE
-- OS = TRATATIVA
--
-- O novo checklist fotografa automaticamente as pendencias
-- ainda existentes sem criar OS duplicadas.
-- ============================================================


-- ============================================================
-- C1. PENDENCIA AUTOMATICA NAO PRECISA DE RESPOSTA MANUAL
-- ============================================================

ALTER TABLE checklist_pendencias_herdadas

    ALTER COLUMN resposta_id
    DROP NOT NULL;


CREATE UNIQUE INDEX IF NOT EXISTS
    checklist_pendencia_snapshot_unico_idx

ON checklist_pendencias_herdadas (

    checklist_id,

    item_id,

    defeito_id,

    ordem_id,

    (
        MD5(
            contexto_chave::TEXT
        )
    )
)

WHERE resposta_id IS NULL;


-- ============================================================
-- C2. CONTEXTO TECNICO DO ITEM DA OS
-- ============================================================

CREATE OR REPLACE FUNCTION
    contexto_tecnico_item_os(
        p_item_os_id UUID
    )

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55c_contexto_os$

DECLARE

    v_resposta_id UUID;

    v_defeito_id UUID;

    v_metadata JSONB;

BEGIN

    SELECT

        item.checklist_resposta_id,

        item.defeito_id,

        COALESCE(
            item.metadata,
            '{}'::JSONB
        )

    INTO

        v_resposta_id,

        v_defeito_id,

        v_metadata

    FROM ordem_servico_itens item

    WHERE item.id =
        p_item_os_id;


    IF NOT FOUND THEN

        RETURN
            JSONB_BUILD_OBJECT(
                'tipo',
                'item',

                'dados',
                '{}'::JSONB
            );

    END IF;


    IF
        v_resposta_id IS NOT NULL
        AND
        v_defeito_id IS NOT NULL
    THEN

        RETURN
            contexto_tecnico_resposta_defeito(
                v_resposta_id,
                v_defeito_id
            );

    END IF;


    RETURN
        COALESCE(

            v_metadata ->
                'contexto_operacional',

            JSONB_BUILD_OBJECT(
                'tipo',
                'item',

                'dados',
                '{}'::JSONB
            )
        );

END

$p55c_contexto_os$;


REVOKE ALL
ON FUNCTION
    contexto_tecnico_item_os(UUID)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION
    contexto_tecnico_item_os(UUID)
TO authenticated;


-- ============================================================
-- C3. LISTAGEM RICA DE PENDENCIAS ATIVAS
-- ============================================================

DROP FUNCTION IF EXISTS
    listar_pendencias_ativas_checklist(UUID);


CREATE FUNCTION
    listar_pendencias_ativas_checklist(
        p_veiculo_id UUID
    )

RETURNS TABLE (

    ordem_id UUID,

    ordem_numero BIGINT,

    modulo_id UUID,

    modulo_codigo TEXT,

    modulo_nome TEXT,

    item_id UUID,

    item_nome TEXT,

    defeito_id UUID,

    defeito_nome TEXT,

    status_ordem TEXT,

    bloqueia_veiculo BOOLEAN,

    contexto_chave JSONB,

    criado_em TIMESTAMPTZ
)

LANGUAGE sql

STABLE

SECURITY DEFINER

SET search_path = public

AS $p55c_pendencias$

    SELECT

        ordem.id,

        ordem.numero,

        ordem.modulo_id,

        modulo.codigo,

        modulo.nome,

        COALESCE(
            resposta.item_id,
            ordem.item_id,
            NULLIF(
                item_os.metadata ->> 'item_id',
                ''
            )::UUID
        )
            AS item_id,

        COALESCE(
            item.nome,
            item_os.metadata ->> 'item_nome',
            'Item'
        )
            AS item_nome,

        item_os.defeito_id,

        defeito.nome AS defeito_nome,

        ordem.status,

        ordem.bloqueia_veiculo,

        contexto_tecnico_item_os(
            item_os.id
        ),

        ordem.criado_em

    FROM ordens_trabalho ordem


    JOIN ordem_servico_itens item_os
      ON item_os.ordem_id =
            ordem.id


    LEFT JOIN checklist_respostas resposta
      ON resposta.id =
            item_os.checklist_resposta_id


    LEFT JOIN checklist_items item
      ON item.id =
            COALESCE(
                resposta.item_id,
                ordem.item_id,
                NULLIF(
                    item_os.metadata ->> 'item_id',
                    ''
                )::UUID
            )


    LEFT JOIN manutencao_defeitos defeito
      ON defeito.id =
            item_os.defeito_id


    LEFT JOIN modulos modulo
      ON modulo.id =
            ordem.modulo_id


    WHERE ordem.veiculo_id =
            p_veiculo_id

      AND ordem.status NOT IN (
            'concluida',
            'cancelada'
          )

      AND item_os.defeito_id
            IS NOT NULL

      AND COALESCE(
            resposta.item_id,
            ordem.item_id,
            NULLIF(
                item_os.metadata ->> 'item_id',
                ''
            )::UUID
          )
            IS NOT NULL

    ORDER BY

        ordem.criado_em,

        ordem.numero,

        item_nome,

        defeito_nome;

$p55c_pendencias$;


-- ============================================================
-- C4. SNAPSHOT AUTOMATICO DAS PENDENCIAS
--
-- O checklist atual recebe todas as pendencias ativas
-- referentes aos itens que ele esta inspecionando.
--
-- resposta_id = NULL significa:
--
-- "gerado automaticamente pelo sistema".
-- ============================================================

CREATE OR REPLACE FUNCTION
    registrar_snapshot_pendencias_checklist(
        p_checklist_id UUID
    )

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55c_snapshot$

DECLARE

    v_veiculo_id UUID;

    v_total INTEGER :=
        0;

BEGIN

    SELECT
        checklist.veiculo_id

    INTO
        v_veiculo_id

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF v_veiculo_id IS NULL THEN

        RAISE EXCEPTION
            'Checklist nao encontrado: %',
            p_checklist_id;

    END IF;


    INSERT INTO checklist_pendencias_herdadas (

        checklist_id,

        veiculo_id,

        resposta_id,

        item_id,

        defeito_id,

        ordem_id,

        modulo_id,

        status_ordem,

        contexto,

        contexto_chave
    )

    SELECT

        p_checklist_id,

        v_veiculo_id,

        NULL,

        pendencia.item_id,

        pendencia.defeito_id,

        pendencia.ordem_id,

        pendencia.modulo_id,

        pendencia.status_ordem,

        JSONB_BUILD_OBJECT(

            'origem',
            'snapshot_automatico',

            'ordem_numero',
            pendencia.ordem_numero,

            'modulo_codigo',
            pendencia.modulo_codigo,

            'modulo_nome',
            pendencia.modulo_nome,

            'item_nome',
            pendencia.item_nome,

            'defeito_nome',
            pendencia.defeito_nome
        ),

        pendencia.contexto_chave


    FROM listar_pendencias_ativas_checklist(
        v_veiculo_id
    ) pendencia


    WHERE EXISTS (

        SELECT 1

        FROM checklist_respostas
            resposta_atual

        WHERE resposta_atual.checklist_id =
                p_checklist_id

          AND resposta_atual.item_id =
                pendencia.item_id
    )


    ON CONFLICT
    DO NOTHING;


    GET DIAGNOSTICS
        v_total =
            ROW_COUNT;


    -- --------------------------------------------------------
    -- HISTORICO DA OS
    --
    -- Uma unica evidencia por checklist + item + defeito.
    -- --------------------------------------------------------

    INSERT INTO ordem_trabalho_historico (

        ordem_id,

        status_anterior,

        status_novo,

        observacao,

        usuario_id,

        metadata
    )

    SELECT

        herdada.ordem_id,

        ordem.status,

        ordem.status,

        'Pendência carregada automaticamente em nova inspeção.',

        auth.uid(),

        JSONB_BUILD_OBJECT(

            'tipo',
            'snapshot_pendencia_checklist',

            'checklist_id',
            p_checklist_id,

            'item_id',
            herdada.item_id,

            'defeito_id',
            herdada.defeito_id,

            'contexto',
            herdada.contexto_chave
        )

    FROM checklist_pendencias_herdadas
        herdada

    JOIN ordens_trabalho ordem
      ON ordem.id =
            herdada.ordem_id

    WHERE herdada.checklist_id =
            p_checklist_id

      AND herdada.resposta_id
            IS NULL

      AND NOT EXISTS (

          SELECT 1

          FROM ordem_trabalho_historico
              historico

          WHERE historico.ordem_id =
                    herdada.ordem_id

            AND historico.metadata ->> 'tipo' =
                    'snapshot_pendencia_checklist'

            AND historico.metadata ->> 'checklist_id' =
                    p_checklist_id::TEXT

            AND historico.metadata ->> 'item_id' =
                    herdada.item_id::TEXT

            AND historico.metadata ->> 'defeito_id' =
                    herdada.defeito_id::TEXT
      );


    RETURN
        v_total;

END

$p55c_snapshot$;


REVOKE ALL
ON FUNCTION
    registrar_snapshot_pendencias_checklist(UUID)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION
    registrar_snapshot_pendencias_checklist(UUID)
TO authenticated;


-- ============================================================
-- C5. MOTOR CONTINUO DE ROTEAMENTO
--
-- Primeiro:
--   snapshot de todas as pendencias antigas.
--
-- Depois:
--   somente problemas que NAO aparecem no snapshot
--   podem gerar nova OS.
-- ============================================================

CREATE OR REPLACE FUNCTION
    processar_roteamento_checklist(
        p_checklist_id UUID
    )

RETURNS TABLE (

    ordem_id UUID,

    numero BIGINT,

    modulo_codigo TEXT,

    quantidade_itens BIGINT
)

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $p55c_roteamento$

DECLARE

    v_usuario UUID;

    v_checklist RECORD;

    v_origem_id UUID;

    v_destino RECORD;

    v_ordem_id UUID;

    v_numero BIGINT;

    v_ordem_criada BOOLEAN;

    v_prazo TIMESTAMPTZ;

    v_erro TEXT;

BEGIN

    -- --------------------------------------------------------
    -- USUARIO
    -- --------------------------------------------------------

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    -- --------------------------------------------------------
    -- CHECKLIST
    -- --------------------------------------------------------

    SELECT

        checklist.id,

        checklist.veiculo_id,

        checklist.km,

        checklist.responsavel_id

    INTO
        v_checklist

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF
        v_checklist.responsavel_id
            IS DISTINCT FROM
            v_usuario

        AND get_user_perfil() <>
            'admin'
    THEN

        RAISE EXCEPTION
            'Sem permissao para processar este checklist.';

    END IF;


    -- --------------------------------------------------------
    -- NC PRECISA TER DEFEITO
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_resposta_defeitos
              relacao

          WHERE relacao.resposta_id =
                resposta.id
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem defeito selecionado: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- DEFEITO PRECISA PERTENCER AO ITEM
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(

            item.nome ||
            ' -> ' ||
            defeito.nome,

            '; '
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    JOIN checklist_resposta_defeitos
        selecionado

      ON selecionado.resposta_id =
            resposta.id

    JOIN manutencao_defeitos defeito
      ON defeito.id =
            selecionado.defeito_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND NOT EXISTS (

          SELECT 1

          FROM checklist_item_defeitos
              permitido

          WHERE permitido.item_id =
                    resposta.item_id

            AND permitido.defeito_id =
                    selecionado.defeito_id

            AND permitido.ativo =
                    TRUE
      );


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Defeitos fora da matriz do checklist: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- ROTA UNICA
    -- --------------------------------------------------------

    SELECT

        STRING_AGG(
            item.nome,
            ', '
            ORDER BY item.nome
        )

    INTO
        v_erro

    FROM checklist_respostas resposta

    JOIN checklist_items item
      ON item.id =
            resposta.item_id

    WHERE resposta.checklist_id =
            p_checklist_id

      AND resposta.resposta =
            'nao_ok'

      AND (

          SELECT COUNT(*)

          FROM regras_roteamento regra

          JOIN modulos modulo
            ON modulo.id =
                    regra.modulo_id

           AND modulo.ativo =
                    TRUE

           AND modulo.setor_id =
                    regra.setor_id

          WHERE regra.item_id =
                    resposta.item_id

            AND regra.resposta_gatilho =
                    resposta.resposta

            AND regra.gerar_ordem =
                    TRUE

            AND regra.ativo =
                    TRUE

      ) <> 1;


    IF v_erro IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao conformidades sem rota unica: %',
            v_erro;

    END IF;


    -- --------------------------------------------------------
    -- ORIGEM
    -- --------------------------------------------------------

    SELECT
        origem.id

    INTO
        v_origem_id

    FROM manutencao_origens_os origem

    WHERE origem.codigo =
            'checklist'

      AND origem.ativo =
            TRUE

    LIMIT 1;


    IF v_origem_id IS NULL THEN

        RAISE EXCEPTION
            'Origem de OS "checklist" nao encontrada.';

    END IF;


    -- --------------------------------------------------------
    -- SNAPSHOT ANTES DE CRIAR QUALQUER NOVA OS
    -- --------------------------------------------------------

    PERFORM
        registrar_snapshot_pendencias_checklist(
            p_checklist_id
        );


    -- --------------------------------------------------------
    -- SOMENTE PROBLEMAS NOVOS
    -- --------------------------------------------------------

    FOR v_destino IN

        SELECT

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo
                AS modulo_codigo,

            modulo.nome
                AS modulo_nome,


            CASE

                WHEN BOOL_OR(
                    COALESCE(
                        defeito.impeditivo,
                        FALSE
                    )
                )

                THEN
                    'critica'


                ELSE

                    CASE MAX(

                        CASE regra.prioridade

                            WHEN 'critica'
                                THEN 4

                            WHEN 'alta'
                                THEN 3

                            WHEN 'media'
                                THEN 2

                            ELSE 1

                        END
                    )

                        WHEN 4
                            THEN 'critica'

                        WHEN 3
                            THEN 'alta'

                        WHEN 2
                            THEN 'media'

                        ELSE
                            'baixa'

                    END

            END
                AS prioridade,


            BOOL_OR(

                regra.bloqueia_veiculo

                OR COALESCE(
                    defeito.impeditivo,
                    FALSE
                )
            )
                AS bloqueia_veiculo,


            MIN(
                regra.sla_minutos
            )
                AS sla_minutos


        FROM checklist_respostas resposta


        JOIN regras_roteamento regra
          ON regra.item_id =
                resposta.item_id

         AND regra.resposta_gatilho =
                resposta.resposta

         AND regra.gerar_ordem =
                TRUE

         AND regra.ativo =
                TRUE


        JOIN modulos modulo
          ON modulo.id =
                regra.modulo_id

         AND modulo.ativo =
                TRUE


        JOIN checklist_resposta_defeitos
            selecionado

          ON selecionado.resposta_id =
                resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id


        WHERE resposta.checklist_id =
                p_checklist_id

          AND resposta.resposta =
                'nao_ok'


          AND NOT EXISTS (

              SELECT 1

              FROM checklist_pendencias_herdadas
                  herdada

              WHERE herdada.checklist_id =
                        p_checklist_id

                AND herdada.resposta_id
                        IS NULL

                AND herdada.item_id =
                        resposta.item_id

                AND herdada.defeito_id =
                        selecionado.defeito_id

                AND herdada.contexto_chave =
                        contexto_tecnico_resposta_defeito(
                            resposta.id,
                            selecionado.defeito_id
                        )
          )


        GROUP BY

            regra.modulo_id,

            regra.setor_id,

            modulo.codigo,

            modulo.nome


        ORDER BY
            modulo.codigo

    LOOP

        -- ----------------------------------------------------
        -- PRAZO
        -- ----------------------------------------------------

        v_prazo :=
            NULL;


        IF
            v_destino.sla_minutos
                IS NOT NULL
        THEN

            v_prazo :=
                NOW() +
                MAKE_INTERVAL(
                    mins =>
                        v_destino.sla_minutos
                );

        END IF;


        -- ----------------------------------------------------
        -- OS NOVA DO CHECKLIST ATUAL
        -- ----------------------------------------------------

        v_ordem_id :=
            NULL;

        v_numero :=
            NULL;

        v_ordem_criada :=
            FALSE;


        INSERT INTO ordens_trabalho (

            veiculo_id,

            setor_id,

            modulo_id,

            checklist_id,

            item_id,

            origem_tipo,

            titulo,

            descricao,

            prioridade,

            status,

            bloqueia_veiculo,

            km_abertura,

            prazo_em,

            aberta_por,

            metadata,

            tipo_os,

            execucao_tipo,

            origem_os_id,

            area_id,

            retorno_previsto,

            prestador_externo
        )

        VALUES (

            v_checklist.veiculo_id,

            v_destino.setor_id,

            v_destino.modulo_id,

            p_checklist_id,

            NULL,

            'checklist',

            'Checklist - ' ||
                v_destino.modulo_nome,

            'OS criada automaticamente a partir de novas não conformidades identificadas no checklist.',

            v_destino.prioridade,

            'aberta',

            v_destino.bloqueia_veiculo,

            v_checklist.km,

            v_prazo,

            v_usuario,

            JSONB_BUILD_OBJECT(

                'origem',
                    'checklist_automatico',

                'checklist_id',
                    p_checklist_id,

                'modulo_codigo',
                    v_destino.modulo_codigo,

                'motor',
                    'p55_continuo'
            ),

            'corretiva',

            'interna',

            v_origem_id,

            NULL,

            NULL,

            NULL
        )

        ON CONFLICT
        DO NOTHING

        RETURNING

            id,

            ordens_trabalho.numero

        INTO

            v_ordem_id,

            v_numero;


        IF v_ordem_id IS NOT NULL THEN

            v_ordem_criada :=
                TRUE;

        ELSE

            SELECT

                ordem.id,

                ordem.numero

            INTO

                v_ordem_id,

                v_numero

            FROM ordens_trabalho ordem

            WHERE ordem.checklist_id =
                    p_checklist_id

              AND ordem.modulo_id =
                    v_destino.modulo_id

              AND ordem.origem_tipo =
                    'checklist'

            ORDER BY
                ordem.criado_em

            LIMIT 1;

        END IF;


        IF v_ordem_id IS NULL THEN

            RAISE EXCEPTION
                'Nao foi possivel criar/localizar OS para modulo %.',
                v_destino.modulo_codigo;

        END IF;


        -- ----------------------------------------------------
        -- SOMENTE ITENS NOVOS
        -- ----------------------------------------------------

        INSERT INTO ordem_servico_itens (

            ordem_id,

            grupo_id,

            defeito_id,

            observacao_abertura,

            ordem,

            criado_por,

            checklist_resposta_id,

            metadata
        )

        SELECT

            v_ordem_id,

            defeito.grupo_id,

            defeito.id,

            NULLIF(
                TRIM(
                    COALESCE(
                        resposta.observacao,
                        ''
                    )
                ),
                ''
            ),

            ROW_NUMBER() OVER (

                ORDER BY
                    item.nome,
                    defeito.nome
            )::INTEGER,

            v_usuario,

            resposta.id,


            JSONB_BUILD_OBJECT(

                'checklist_id',
                    p_checklist_id,

                'resposta_id',
                    resposta.id,

                'item_id',
                    item.id,

                'item_nome',
                    item.nome,

                'defeito_nome',
                    defeito.nome,

                'contexto_operacional',
                    contexto_tecnico_resposta_defeito(
                        resposta.id,
                        defeito.id
                    ),


                'fotos',

                COALESCE(

                    (

                        SELECT

                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'id',
                                        foto.id,

                                    'storage_path',
                                        foto.storage_path,

                                    'nome_original',
                                        foto.nome_original
                                )
                            )

                        FROM checklist_fotos foto

                        WHERE foto.resposta_id =
                                resposta.id
                    ),

                    '[]'::JSONB
                ),


                'pneus',

                COALESCE(

                    (

                        SELECT

                            JSONB_AGG(

                                JSONB_BUILD_OBJECT(

                                    'lado',
                                        pneu.lado,

                                    'eixo',
                                        pneu.eixo,

                                    'posicao',
                                        pneu.posicao,

                                    'ordem',
                                        pneu.ordem
                                )

                                ORDER BY
                                    pneu.ordem
                            )

                        FROM checklist_resposta_pneus
                            pneu

                        WHERE pneu.resposta_id =
                                resposta.id

                          AND pneu.defeito_id =
                                defeito.id
                    ),

                    '[]'::JSONB
                )
            )


        FROM checklist_respostas resposta


        JOIN checklist_items item
          ON item.id =
                resposta.item_id


        JOIN regras_roteamento regra
          ON regra.item_id =
                resposta.item_id

         AND regra.resposta_gatilho =
                resposta.resposta

         AND regra.gerar_ordem =
                TRUE

         AND regra.ativo =
                TRUE

         AND regra.modulo_id =
                v_destino.modulo_id


        JOIN checklist_resposta_defeitos
            selecionado

          ON selecionado.resposta_id =
                resposta.id


        JOIN manutencao_defeitos defeito
          ON defeito.id =
                selecionado.defeito_id


        WHERE resposta.checklist_id =
                p_checklist_id

          AND resposta.resposta =
                'nao_ok'


          AND NOT EXISTS (

              SELECT 1

              FROM checklist_pendencias_herdadas
                  herdada

              WHERE herdada.checklist_id =
                        p_checklist_id

                AND herdada.resposta_id
                        IS NULL

                AND herdada.item_id =
                        resposta.item_id

                AND herdada.defeito_id =
                        selecionado.defeito_id

                AND herdada.contexto_chave =
                        contexto_tecnico_resposta_defeito(
                            resposta.id,
                            selecionado.defeito_id
                        )
          )


        ON CONFLICT
        DO NOTHING;


        -- ----------------------------------------------------
        -- HISTORICO APENAS DE OS NOVA
        -- ----------------------------------------------------

        IF v_ordem_criada THEN

            INSERT INTO ordem_trabalho_historico (

                ordem_id,

                status_anterior,

                status_novo,

                observacao,

                usuario_id,

                metadata
            )

            VALUES (

                v_ordem_id,

                NULL,

                'aberta',

                'OS criada automaticamente pelo motor contínuo do checklist.',

                v_usuario,

                JSONB_BUILD_OBJECT(

                    'checklist_id',
                        p_checklist_id,

                    'modulo_codigo',
                        v_destino.modulo_codigo,

                    'motor',
                        'p55_continuo'
                )
            );

        END IF;


        -- ----------------------------------------------------
        -- SOMENTE OS NOVA VOLTA PARA O FRONTEND/EMAIL
        -- ----------------------------------------------------

        RETURN QUERY

        SELECT

            v_ordem_id,

            v_numero,

            v_destino.modulo_codigo::TEXT,

            (

                SELECT
                    COUNT(*)::BIGINT

                FROM ordem_servico_itens
                    item_os

                WHERE item_os.ordem_id =
                        v_ordem_id
            );

    END LOOP;


    PERFORM
        recalcular_status_operacional_veiculo(
            v_checklist.veiculo_id
        );


    RETURN;

END

$p55c_roteamento$;


REVOKE ALL

ON FUNCTION
    processar_roteamento_checklist(UUID)

FROM PUBLIC;


GRANT EXECUTE

ON FUNCTION
    processar_roteamento_checklist(UUID)

TO authenticated;


-- ============================================================
-- C6. VALIDACAO
-- ============================================================

DO $p55c_validacao$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'contexto_tecnico_item_os'

    ) THEN

        RAISE EXCEPTION
            'P5.5-C: contexto do item da OS ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'registrar_snapshot_pendencias_checklist'

    ) THEN

        RAISE EXCEPTION
            'P5.5-C: snapshot de pendencias ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.routines

        WHERE routine_schema =
                'public'

          AND routine_name =
                'processar_roteamento_checklist'

    ) THEN

        RAISE EXCEPTION
            'P5.5-C: motor continuo ausente.';

    END IF;

END

$p55c_validacao$;


-- ============================================================
-- FIM P5.5-C
-- ============================================================


-- 16. RLS
-- ============================================================

ALTER TABLE checklist_perfis
    ENABLE ROW LEVEL SECURITY;


ALTER TABLE checklist_pendencias_herdadas
    ENABLE ROW LEVEL SECURITY;


DO $p55_policies$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM pg_policies

        WHERE schemaname =
                'public'

          AND tablename =
                'checklist_perfis'

          AND policyname =
                'checklist_perfis_authenticated_select'

    ) THEN

        CREATE POLICY
            checklist_perfis_authenticated_select

        ON checklist_perfis

        FOR SELECT

        TO authenticated

        USING (
            TRUE
        );

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM pg_policies

        WHERE schemaname =
                'public'

          AND tablename =
                'checklist_pendencias_herdadas'

          AND policyname =
                'checklist_pendencias_authenticated_select'

    ) THEN

        CREATE POLICY
            checklist_pendencias_authenticated_select

        ON checklist_pendencias_herdadas

        FOR SELECT

        TO authenticated

        USING (
            TRUE
        );

    END IF;

END

$p55_policies$;


GRANT SELECT
ON checklist_perfis
TO authenticated;


GRANT SELECT
ON checklist_pendencias_herdadas
TO authenticated;


GRANT EXECUTE
ON FUNCTION
    listar_pendencias_ativas_checklist(UUID)
TO authenticated;


GRANT EXECUTE
ON FUNCTION
    registrar_pendencias_herdadas_checklist(UUID)
TO authenticated;


GRANT EXECUTE
ON FUNCTION
    recalcular_status_operacional_veiculo(UUID)
TO authenticated;


-- ============================================================
-- 17. VALIDACAO
-- ============================================================

DO $p55_validacao_final$

BEGIN

    IF NOT EXISTS (

        SELECT 1

        FROM modulos

        WHERE codigo =
                'abastecimento'

          AND ativo =
                TRUE

    ) THEN

        RAISE EXCEPTION
            'P5.5: modulo Abastecimento ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.columns

        WHERE table_schema =
                'public'

          AND table_name =
                'veiculos'

          AND column_name =
                'checklist_perfil_id'

    ) THEN

        RAISE EXCEPTION
            'P5.5: veiculos.checklist_perfil_id ausente.';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM information_schema.tables

        WHERE table_schema =
                'public'

          AND table_name =
                'checklist_pendencias_herdadas'

    ) THEN

        RAISE EXCEPTION
            'P5.5: tabela de pendencias herdadas ausente.';

    END IF;

END

$p55_validacao_final$;


COMMIT;


-- ============================================================
-- IMPORTANTE
--
-- Nenhuma tabela de auditoria antiga foi apagada.
-- Nenhuma migration 024-030 foi alterada.
-- ============================================================
