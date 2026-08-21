BEGIN;


-- ============================================================
-- TRZ FROTA V2
-- MIGRATION 022
--
-- RESPOSTA CHECKLIST 1:N DEFEITOS
-- ============================================================


CREATE TABLE IF NOT EXISTS checklist_resposta_defeitos (

    id UUID PRIMARY KEY
        DEFAULT gen_random_uuid(),

    resposta_id UUID NOT NULL
        REFERENCES checklist_respostas(id)
        ON DELETE CASCADE,

    defeito_id UUID NOT NULL
        REFERENCES manutencao_defeitos(id)
        ON DELETE RESTRICT,

    ordem INTEGER NOT NULL
        DEFAULT 0,

    criado_em TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        resposta_id,
        defeito_id
    )
);


CREATE INDEX IF NOT EXISTS
    checklist_resposta_defeitos_resposta_idx

ON checklist_resposta_defeitos (
    resposta_id,
    ordem
);


CREATE INDEX IF NOT EXISTS
    checklist_resposta_defeitos_defeito_idx

ON checklist_resposta_defeitos (
    defeito_id
);


-- ============================================================
-- RLS
-- ============================================================

ALTER TABLE checklist_resposta_defeitos
    ENABLE ROW LEVEL SECURITY;


-- ------------------------------------------------------------
-- VISUALIZAR
-- ------------------------------------------------------------

DROP POLICY IF EXISTS
    "checklist_resposta_defeitos_select"

ON checklist_resposta_defeitos;


CREATE POLICY
    "checklist_resposta_defeitos_select"

ON checklist_resposta_defeitos

FOR SELECT
TO authenticated

USING (

    get_user_perfil() =
        'admin'

    OR EXISTS (

        SELECT 1

        FROM checklist_respostas resposta

        JOIN checklists checklist
          ON checklist.id =
             resposta.checklist_id

        WHERE resposta.id =
            resposta_id

          AND (

              checklist.responsavel_id =
                  auth.uid()

              OR EXISTS (

                  SELECT 1

                  FROM modulos modulo

                  WHERE modulo.codigo =
                      'checklist'

                    AND modulo.ativo =
                        TRUE

                    AND usuario_pode_modulo_id(
                        modulo.id,
                        'visualizar'
                    )
              )
          )
    )
);


-- ------------------------------------------------------------
-- INSERIR
-- ------------------------------------------------------------

DROP POLICY IF EXISTS
    "checklist_resposta_defeitos_insert"

ON checklist_resposta_defeitos;


CREATE POLICY
    "checklist_resposta_defeitos_insert"

ON checklist_resposta_defeitos

FOR INSERT
TO authenticated

WITH CHECK (

    get_user_perfil() =
        'admin'

    OR EXISTS (

        SELECT 1

        FROM checklist_respostas resposta

        JOIN checklists checklist
          ON checklist.id =
             resposta.checklist_id

        WHERE resposta.id =
            resposta_id

          AND (

              checklist.responsavel_id =
                  auth.uid()

              OR EXISTS (

                  SELECT 1

                  FROM modulos modulo

                  WHERE modulo.codigo =
                      'checklist'

                    AND modulo.ativo =
                        TRUE

                    AND usuario_pode_modulo_id(
                        modulo.id,
                        'criar'
                    )
              )
          )
    )
);


-- ------------------------------------------------------------
-- EXCLUIR
-- ------------------------------------------------------------

DROP POLICY IF EXISTS
    "checklist_resposta_defeitos_delete"

ON checklist_resposta_defeitos;


CREATE POLICY
    "checklist_resposta_defeitos_delete"

ON checklist_resposta_defeitos

FOR DELETE
TO authenticated

USING (

    get_user_perfil() =
        'admin'

    OR EXISTS (

        SELECT 1

        FROM checklist_respostas resposta

        JOIN checklists checklist
          ON checklist.id =
             resposta.checklist_id

        WHERE resposta.id =
            resposta_id

          AND (

              checklist.responsavel_id =
                  auth.uid()

              OR EXISTS (

                  SELECT 1

                  FROM modulos modulo

                  WHERE modulo.codigo =
                      'checklist'

                    AND modulo.ativo =
                        TRUE

                    AND usuario_pode_modulo_id(
                        modulo.id,
                        'editar'
                    )
              )
          )
    )
);


COMMIT;