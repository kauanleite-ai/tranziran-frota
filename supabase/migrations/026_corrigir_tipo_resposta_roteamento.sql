BEGIN;


-- ============================================================
-- M4.1
-- Corrige incompatibilidade:
--
-- regras_roteamento.resposta_gatilho = TEXT
-- checklist_respostas.resposta       = resposta_item
--
-- A regra de roteamento compara exatamente o mesmo dominio
-- da resposta do checklist, portanto ambos devem usar
-- resposta_item.
-- ============================================================


-- ============================================================
-- 1. PREFLIGHT
--
-- Nao converte nada se existir valor em resposta_gatilho
-- que nao pertenca ao enum resposta_item.
-- ============================================================

DO $$
DECLARE
    v_invalidos TEXT;
BEGIN

    SELECT
        string_agg(
            DISTINCT regra.resposta_gatilho,
            ', '
        )
    INTO v_invalidos

    FROM regras_roteamento regra

    WHERE NOT EXISTS (

        SELECT 1

        FROM pg_enum enum_valor

        JOIN pg_type tipo
          ON tipo.oid =
             enum_valor.enumtypid

        WHERE tipo.typname =
              'resposta_item'

          AND enum_valor.enumlabel =
              regra.resposta_gatilho
    );


    IF v_invalidos IS NOT NULL THEN

        RAISE EXCEPTION
            'Nao foi possivel converter resposta_gatilho para resposta_item. Valores invalidos: %',
            v_invalidos;

    END IF;

END;
$$;


-- ============================================================
-- 2. REMOVER DEFAULT TEXTUAL TEMPORARIAMENTE
-- ============================================================

ALTER TABLE regras_roteamento

    ALTER COLUMN resposta_gatilho

    DROP DEFAULT;


-- ============================================================
-- 3. CORRIGIR O TIPO
-- ============================================================

ALTER TABLE regras_roteamento

    ALTER COLUMN resposta_gatilho

    TYPE resposta_item

    USING resposta_gatilho::resposta_item;


-- ============================================================
-- 4. RESTAURAR DEFAULT, AGORA TIPADO
-- ============================================================

ALTER TABLE regras_roteamento

    ALTER COLUMN resposta_gatilho

    SET DEFAULT 'nao_ok'::resposta_item;


COMMIT;