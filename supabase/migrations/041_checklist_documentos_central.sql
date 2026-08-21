BEGIN;

-- ============================================================
-- TRZ FROTA
-- P5.6-D5-B
--
-- CHECKLIST X CENTRAL DE DOCUMENTOS
--
-- CENTRAL:
-- - cadastro
-- - numero
-- - emissao
-- - validade
-- - arquivo
-- - alertas
--
-- CHECKLIST:
-- - consulta
-- - verificacao
-- - snapshot historico
--
-- Nenhuma irregularidade documental vira automaticamente
-- uma OS tecnica.
-- ============================================================


CREATE TABLE checklist_item_documento_regras (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    item_id UUID
        NOT NULL
        UNIQUE
        REFERENCES checklist_items(id)
        ON DELETE CASCADE,

    entidade_origem TEXT
        NOT NULL
        CHECK (
            entidade_origem IN (
                'veiculo',
                'motorista'
            )
        ),

    modo TEXT
        NOT NULL
        DEFAULT 'tipo'
        CHECK (
            modo IN (
                'tipo',
                'palavras'
            )
        ),

    titulo TEXT
        NOT NULL,

    aliases TEXT[]
        NOT NULL
        DEFAULT ARRAY[]::TEXT[]
        CHECK (
            CARDINALITY(aliases) > 0
        ),

    ativo BOOLEAN
        NOT NULL
        DEFAULT TRUE,

    criado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    atualizado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW()
);


CREATE INDEX
    idx_checklist_item_documento_regras_ativo

ON checklist_item_documento_regras(
    ativo,
    entidade_origem
);


CREATE TRIGGER
    set_updated_at_checklist_item_documento_regras

BEFORE UPDATE
ON checklist_item_documento_regras

FOR EACH ROW

EXECUTE FUNCTION
    trigger_set_updated_at();


CREATE TABLE checklist_documentos_snapshot (

    id UUID
        PRIMARY KEY
        DEFAULT gen_random_uuid(),

    checklist_id UUID
        NOT NULL
        REFERENCES checklists(id)
        ON DELETE CASCADE,

    item_id UUID
        REFERENCES checklist_items(id)
        ON DELETE SET NULL,

    item_nome TEXT
        NOT NULL,

    regra_id UUID
        REFERENCES checklist_item_documento_regras(id)
        ON DELETE SET NULL,

    entidade_origem TEXT
        NOT NULL
        CHECK (
            entidade_origem IN (
                'veiculo',
                'motorista'
            )
        ),

    entidade_id UUID,

    status_resumo TEXT
        NOT NULL
        CHECK (
            status_resumo IN (
                'em_dia',
                'atencao',
                'vencendo',
                'critico',
                'vencido',
                'validade_nao_informada',
                'nao_cadastrado',
                'entidade_nao_informada'
            )
        ),

    regular BOOLEAN
        NOT NULL
        DEFAULT FALSE,

    quantidade_documentos INTEGER
        NOT NULL
        DEFAULT 0
        CHECK (
            quantidade_documentos >= 0
        ),

    estado JSONB
        NOT NULL
        CHECK (
            JSONB_TYPEOF(estado) =
                'object'
        ),

    capturado_por UUID
        REFERENCES auth.users(id)
        ON DELETE SET NULL,

    capturado_em TIMESTAMPTZ
        NOT NULL
        DEFAULT NOW(),

    UNIQUE (
        checklist_id,
        item_id
    )
);


CREATE INDEX
    idx_checklist_documentos_snapshot_checklist

ON checklist_documentos_snapshot(
    checklist_id,
    capturado_em
);


CREATE INDEX
    idx_checklist_documentos_snapshot_status

ON checklist_documentos_snapshot(
    status_resumo
);


ALTER TABLE
    checklist_item_documento_regras

ENABLE ROW LEVEL SECURITY;


ALTER TABLE
    checklist_documentos_snapshot

ENABLE ROW LEVEL SECURITY;


CREATE POLICY
    checklist_item_documento_regras_select

ON checklist_item_documento_regras

FOR SELECT

TO authenticated

USING (
    TRUE
);


CREATE POLICY
    checklist_documentos_snapshot_select

ON checklist_documentos_snapshot

FOR SELECT

TO authenticated

USING (
    TRUE
);


GRANT SELECT
ON checklist_item_documento_regras
TO authenticated;


GRANT SELECT
ON checklist_documentos_snapshot
TO authenticated;


REVOKE
    INSERT,
    UPDATE,
    DELETE

ON checklist_documentos_snapshot

FROM authenticated;


CREATE OR REPLACE FUNCTION
p56_normalizar_documento(
    p_valor TEXT
)

RETURNS TEXT

LANGUAGE sql

IMMUTABLE

AS $$

    SELECT
        BTRIM(
            REGEXP_REPLACE(
                LOWER(
                    TRANSLATE(
                        COALESCE(
                            p_valor,
                            ''
                        ),
                        'áàãâäéèêëíìîïóòõôöúùûüçÁÀÃÂÄÉÈÊËÍÌÎÏÓÒÕÔÖÚÙÛÜÇ',
                        'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'
                    )
                ),
                '[^a-z0-9]+',
                ' ',
                'g'
            )
        );

$$;


CREATE OR REPLACE FUNCTION
p56_estado_documento_item(

    p_item_id UUID,

    p_veiculo_id UUID,

    p_motorista_id UUID DEFAULT NULL
)

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_regra
        checklist_item_documento_regras%ROWTYPE;

    v_entidade_id UUID;

    v_quantidade INTEGER :=
        0;

    v_documentos JSONB :=
        '[]'::JSONB;

    v_status TEXT;

    v_regular BOOLEAN :=
        FALSE;

BEGIN

    SELECT
        *

    INTO
        v_regra

    FROM checklist_item_documento_regras

    WHERE item_id =
        p_item_id

      AND ativo =
        TRUE;


    IF NOT FOUND THEN
        RETURN NULL;
    END IF;


    v_entidade_id :=
        CASE

            WHEN v_regra.entidade_origem =
                'veiculo'
            THEN
                p_veiculo_id

            WHEN v_regra.entidade_origem =
                'motorista'
            THEN
                p_motorista_id

            ELSE
                NULL
        END;


    IF v_entidade_id IS NULL THEN

        RETURN JSONB_BUILD_OBJECT(

            'item_id',
                v_regra.item_id,

            'regra_id',
                v_regra.id,

            'titulo',
                v_regra.titulo,

            'entidade_origem',
                v_regra.entidade_origem,

            'entidade_id',
                NULL,

            'modo',
                v_regra.modo,

            'aliases',
                TO_JSONB(
                    v_regra.aliases
                ),

            'status_resumo',
                'entidade_nao_informada',

            'regular',
                FALSE,

            'quantidade',
                0,

            'documentos',
                '[]'::JSONB
        );

    END IF;


    WITH documentos_encontrados AS (

        SELECT

            documento.id,

            documento.tipo_id,

            documento.tipo_codigo,

            documento.tipo_nome,

            documento.entidade_tipo,

            documento.motorista_id,

            documento.veiculo_id,

            documento.numero,

            documento.orgao_emissor,

            documento.data_emissao,

            documento.data_validade,

            documento.arquivo_path,

            documento.arquivo_nome,

            documento.observacao,

            documento.status_vencimento,

            documento.dias_para_vencer

        FROM vw_documentos_controle documento

        WHERE documento.entidade_tipo::TEXT =
            v_regra.entidade_origem

          AND (

                (
                    v_regra.entidade_origem =
                        'veiculo'

                    AND documento.veiculo_id =
                        v_entidade_id
                )

                OR

                (
                    v_regra.entidade_origem =
                        'motorista'

                    AND documento.motorista_id =
                        v_entidade_id
                )
              )

          AND EXISTS (

                SELECT
                    1

                FROM UNNEST(
                    v_regra.aliases
                ) AS apelido

                WHERE

                    CASE

                        WHEN v_regra.modo =
                            'tipo'
                        THEN

                            p56_normalizar_documento(
                                documento.tipo_codigo
                            ) =
                            p56_normalizar_documento(
                                apelido
                            )

                            OR

                            p56_normalizar_documento(
                                documento.tipo_nome
                            ) =
                            p56_normalizar_documento(
                                apelido
                            )

                            OR

                            p56_normalizar_documento(
                                COALESCE(
                                    documento.tipo_codigo,
                                    ''
                                ) ||
                                ' ' ||
                                COALESCE(
                                    documento.tipo_nome,
                                    ''
                                )
                            )
                            LIKE
                            '%' ||
                            p56_normalizar_documento(
                                apelido
                            ) ||
                            '%'

                        ELSE

                            p56_normalizar_documento(
                                COALESCE(
                                    documento.tipo_codigo,
                                    ''
                                ) ||
                                ' ' ||
                                COALESCE(
                                    documento.tipo_nome,
                                    ''
                                )
                            )
                            LIKE
                            '%' ||
                            p56_normalizar_documento(
                                apelido
                            ) ||
                            '%'

                    END
              )
    )

    SELECT

        COUNT(*)::INTEGER,

        COALESCE(

            JSONB_AGG(

                JSONB_BUILD_OBJECT(

                    'id',
                        documento.id,

                    'tipo_id',
                        documento.tipo_id,

                    'tipo_codigo',
                        documento.tipo_codigo,

                    'tipo_nome',
                        documento.tipo_nome,

                    'numero',
                        documento.numero,

                    'orgao_emissor',
                        documento.orgao_emissor,

                    'data_emissao',
                        documento.data_emissao,

                    'data_validade',
                        documento.data_validade,

                    'arquivo_path',
                        documento.arquivo_path,

                    'arquivo_nome',
                        documento.arquivo_nome,

                    'observacao',
                        documento.observacao,

                    'status_vencimento',
                        documento.status_vencimento,

                    'dias_para_vencer',
                        documento.dias_para_vencer
                )

                ORDER BY
                    documento.data_validade
                        NULLS LAST,
                    documento.tipo_nome,
                    documento.id
            ),

            '[]'::JSONB
        ),

        CASE

            WHEN COUNT(*) =
                0
            THEN
                'nao_cadastrado'

            WHEN BOOL_OR(
                documento.status_vencimento =
                    'vencido'
            )
            THEN
                'vencido'

            WHEN BOOL_OR(
                documento.status_vencimento =
                    'critico'
            )
            THEN
                'critico'

            WHEN BOOL_OR(
                documento.status_vencimento =
                    'vencendo'
            )
            THEN
                'vencendo'

            WHEN BOOL_OR(
                documento.status_vencimento =
                    'atencao'
            )
            THEN
                'atencao'

            WHEN BOOL_OR(
                documento.status_vencimento =
                    'validade_nao_informada'
            )
            THEN
                'validade_nao_informada'

            ELSE
                'em_dia'
        END,

        (
            COUNT(*) >
                0

            AND COALESCE(

                BOOL_AND(

                    documento.status_vencimento
                    IN (
                        'em_dia',
                        'sem_vencimento'
                    )
                ),

                FALSE
            )
        )

    INTO

        v_quantidade,

        v_documentos,

        v_status,

        v_regular

    FROM documentos_encontrados documento;


    RETURN JSONB_BUILD_OBJECT(

        'item_id',
            v_regra.item_id,

        'regra_id',
            v_regra.id,

        'titulo',
            v_regra.titulo,

        'entidade_origem',
            v_regra.entidade_origem,

        'entidade_id',
            v_entidade_id,

        'modo',
            v_regra.modo,

        'aliases',
            TO_JSONB(
                v_regra.aliases
            ),

        'status_resumo',
            v_status,

        'regular',
            v_regular,

        'quantidade',
            v_quantidade,

        'documentos',
            v_documentos
    );

END;

$$;


REVOKE ALL
ON FUNCTION p56_estado_documento_item(
    UUID,
    UUID,
    UUID
)
FROM PUBLIC;


CREATE OR REPLACE FUNCTION
carregar_documentos_checklist(

    p_veiculo_id UUID,

    p_motorista_id UUID DEFAULT NULL,

    p_item_ids UUID[] DEFAULT ARRAY[]::UUID[]
)

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_resultado JSONB;

BEGIN

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT

        COALESCE(

            JSONB_AGG(

                dados.estado

                ORDER BY
                    dados.categoria_ordem,
                    dados.item_ordem
            ),

            '[]'::JSONB
        )

    INTO
        v_resultado

    FROM (

        SELECT

            categoria.ordem
                AS categoria_ordem,

            item.ordem
                AS item_ordem,

            p56_estado_documento_item(
                regra.item_id,
                p_veiculo_id,
                p_motorista_id
            ) AS estado

        FROM checklist_item_documento_regras regra

        JOIN checklist_items item
          ON item.id =
                regra.item_id

        JOIN checklist_categorias categoria
          ON categoria.id =
                item.categoria_id

        WHERE regra.ativo =
            TRUE

          AND regra.item_id =
            ANY(
                COALESCE(
                    p_item_ids,
                    ARRAY[]::UUID[]
                )
            )

    ) dados

    WHERE dados.estado
        IS NOT NULL;


    RETURN COALESCE(
        v_resultado,
        '[]'::JSONB
    );

END;

$$;


REVOKE ALL
ON FUNCTION carregar_documentos_checklist(
    UUID,
    UUID,
    UUID[]
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION carregar_documentos_checklist(
    UUID,
    UUID,
    UUID[]
)
TO authenticated;


CREATE OR REPLACE FUNCTION
registrar_snapshot_documental_checklist(
    p_checklist_id UUID
)

RETURNS INTEGER

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_usuario UUID;

    v_veiculo_id UUID;

    v_motorista_id UUID;

    v_template_version_id UUID;

    v_responsavel_id UUID;

    v_regra RECORD;

    v_estado JSONB;

    v_quantidade INTEGER :=
        0;

BEGIN

    v_usuario :=
        auth.uid();


    IF v_usuario IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT

        checklist.veiculo_id,

        checklist.motorista_id,

        checklist.template_version_id,

        checklist.responsavel_id

    INTO

        v_veiculo_id,

        v_motorista_id,

        v_template_version_id,

        v_responsavel_id

    FROM checklists checklist

    WHERE checklist.id =
        p_checklist_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Checklist nao encontrado.';

    END IF;


    IF
        v_responsavel_id
            IS DISTINCT FROM
            v_usuario

        AND COALESCE(
            get_user_perfil()::TEXT,
            ''
        ) <>
            'admin'
    THEN

        RAISE EXCEPTION
            'Usuario sem permissao para registrar snapshot documental.';

    END IF;


    FOR v_regra IN

        SELECT

            regra.id
                AS regra_id,

            regra.item_id,

            regra.entidade_origem,

            item.nome
                AS item_nome

        FROM checklist_item_documento_regras regra

        JOIN checklist_items item
          ON item.id =
                regra.item_id

        JOIN checklist_categorias categoria
          ON categoria.id =
                item.categoria_id

        WHERE regra.ativo =
            TRUE

          AND item.ativo =
            TRUE

          AND categoria.template_version_id =
            v_template_version_id

        ORDER BY
            categoria.ordem,
            item.ordem

    LOOP

        v_estado :=
            p56_estado_documento_item(
                v_regra.item_id,
                v_veiculo_id,
                v_motorista_id
            );


        IF v_estado IS NULL THEN
            CONTINUE;
        END IF;


        INSERT INTO checklist_documentos_snapshot (

            checklist_id,

            item_id,

            item_nome,

            regra_id,

            entidade_origem,

            entidade_id,

            status_resumo,

            regular,

            quantidade_documentos,

            estado,

            capturado_por

        )

        VALUES (

            p_checklist_id,

            v_regra.item_id,

            v_regra.item_nome,

            v_regra.regra_id,

            v_regra.entidade_origem,

            NULLIF(
                v_estado ->> 'entidade_id',
                ''
            )::UUID,

            v_estado ->>
                'status_resumo',

            COALESCE(
                (
                    v_estado ->>
                    'regular'
                )::BOOLEAN,
                FALSE
            ),

            COALESCE(
                (
                    v_estado ->>
                    'quantidade'
                )::INTEGER,
                0
            ),

            v_estado,

            v_usuario

        )

        ON CONFLICT (
            checklist_id,
            item_id
        )

        DO NOTHING;


        v_quantidade :=
            v_quantidade +
            1;

    END LOOP;


    RETURN v_quantidade;

END;

$$;


REVOKE ALL
ON FUNCTION registrar_snapshot_documental_checklist(
    UUID
)
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION registrar_snapshot_documental_checklist(
    UUID
)
TO authenticated;


CREATE OR REPLACE FUNCTION
bloquear_resposta_manual_item_documental()

RETURNS TRIGGER

LANGUAGE plpgsql

SET search_path = public

AS $$

BEGIN

    IF EXISTS (

        SELECT
            1

        FROM checklist_item_documento_regras regra

        WHERE regra.item_id =
            NEW.item_id

          AND regra.ativo =
            TRUE

    ) THEN

        RAISE EXCEPTION
            'Item documental e verificado automaticamente pela Central de Documentos.';

    END IF;


    RETURN NEW;

END;

$$;


CREATE TRIGGER
    trg_bloquear_resposta_manual_documental

BEFORE INSERT OR UPDATE OF
    item_id,
    resposta

ON checklist_respostas

FOR EACH ROW

EXECUTE FUNCTION
    bloquear_resposta_manual_item_documental();


WITH dados (
    template_codigo,
    item_nome,
    entidade_origem,
    modo,
    titulo,
    aliases
)
AS (

    VALUES

    (
        'REG.003',
        'CRLV',
        'veiculo',
        'tipo',
        'CRLV',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo'
        ]::TEXT[]
    ),

    (
        'REG.003',
        'CNH',
        'motorista',
        'tipo',
        'CNH do motorista',
        ARRAY[
            'cnh',
            'carteira nacional habilitacao'
        ]::TEXT[]
    ),

    (
        'REG.002',
        'Documentos',
        'veiculo',
        'tipo',
        'Documentação do veículo',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo',
            'documentacao veiculo'
        ]::TEXT[]
    ),

    (
        'REG.002',
        'Licenças / Autorizações',
        'veiculo',
        'palavras',
        'Licenças e autorizações',
        ARRAY[
            'licenca',
            'autorizacao'
        ]::TEXT[]
    ),

    (
        'REG.002',
        'CTF',
        'veiculo',
        'tipo',
        'CTF',
        ARRAY[
            'ctf',
            'cadastro tecnico federal'
        ]::TEXT[]
    ),

    (
        'REG.048',
        'Documento',
        'veiculo',
        'tipo',
        'Documento do equipamento',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo',
            'documentacao veiculo'
        ]::TEXT[]
    ),

    (
        'REG.048',
        'Laudo de Vistoria',
        'veiculo',
        'palavras',
        'Laudo de Vistoria',
        ARRAY[
            'laudo vistoria',
            'laudo de vistoria',
            'vistoria'
        ]::TEXT[]
    ),

    (
        'REG.048',
        'Permissão do Porto',
        'veiculo',
        'palavras',
        'Permissão do Porto',
        ARRAY[
            'permissao porto',
            'permissao do porto',
            'acesso porto'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'CRLV',
        'veiculo',
        'tipo',
        'CRLV',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'CNH',
        'motorista',
        'tipo',
        'CNH do motorista',
        ARRAY[
            'cnh',
            'carteira nacional habilitacao'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'Documentos',
        'veiculo',
        'tipo',
        'Documentação do veículo',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo',
            'documentacao veiculo'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'Documento',
        'veiculo',
        'tipo',
        'Documento do veículo',
        ARRAY[
            'crlv',
            'certificado registro licenciamento veiculo',
            'documento veiculo',
            'documento do veiculo'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'Licenças / Autorizações',
        'veiculo',
        'palavras',
        'Licenças e autorizações',
        ARRAY[
            'licenca',
            'autorizacao'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'CTF',
        'veiculo',
        'tipo',
        'CTF',
        ARRAY[
            'ctf',
            'cadastro tecnico federal'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'Laudo de Vistoria',
        'veiculo',
        'palavras',
        'Laudo de Vistoria',
        ARRAY[
            'laudo vistoria',
            'laudo de vistoria',
            'vistoria'
        ]::TEXT[]
    ),

    (
        'REG.047',
        'Permissão do Porto',
        'veiculo',
        'palavras',
        'Permissão do Porto',
        ARRAY[
            'permissao porto',
            'permissao do porto',
            'acesso porto'
        ]::TEXT[]
    )
)

INSERT INTO checklist_item_documento_regras (

    item_id,

    entidade_origem,

    modo,

    titulo,

    aliases,

    ativo

)

SELECT

    item.id,

    dados.entidade_origem,

    dados.modo,

    dados.titulo,

    dados.aliases,

    TRUE

FROM dados

JOIN checklist_templates template
  ON template.codigo_registro =
        dados.template_codigo

JOIN checklist_template_versions versao
  ON versao.id =
        template.versao_atual_id

JOIN checklist_categorias categoria
  ON categoria.template_version_id =
        versao.id

JOIN checklist_items item
  ON item.categoria_id =
        categoria.id

 AND item.nome =
        dados.item_nome

 AND item.ativo =
        TRUE

ON CONFLICT (
    item_id
)

DO UPDATE SET

    entidade_origem =
        EXCLUDED.entidade_origem,

    modo =
        EXCLUDED.modo,

    titulo =
        EXCLUDED.titulo,

    aliases =
        EXCLUDED.aliases,

    ativo =
        TRUE,

    atualizado_em =
        NOW();


CREATE OR REPLACE FUNCTION
diagnosticar_itens_documentais_sem_regra()

RETURNS JSONB

LANGUAGE plpgsql

STABLE

SECURITY DEFINER

SET search_path = public

AS $$

DECLARE

    v_resultado JSONB;

BEGIN

    IF auth.uid() IS NULL THEN

        RAISE EXCEPTION
            'Usuario nao autenticado.';

    END IF;


    SELECT

        COALESCE(

            JSONB_AGG(

                JSONB_BUILD_OBJECT(

                    'template_codigo',
                        dados.template_codigo,

                    'categoria',
                        dados.categoria,

                    'item_id',
                        dados.item_id,

                    'item_nome',
                        dados.item_nome
                )

                ORDER BY
                    dados.template_codigo,
                    dados.categoria_ordem,
                    dados.item_ordem
            ),

            '[]'::JSONB
        )

    INTO
        v_resultado

    FROM (

        SELECT

            template.codigo_registro
                AS template_codigo,

            categoria.nome
                AS categoria,

            categoria.ordem
                AS categoria_ordem,

            item.id
                AS item_id,

            item.nome
                AS item_nome,

            item.ordem
                AS item_ordem

        FROM checklist_templates template

        JOIN checklist_template_versions versao
          ON versao.id =
                template.versao_atual_id

        JOIN checklist_categorias categoria
          ON categoria.template_version_id =
                versao.id

        JOIN checklist_items item
          ON item.categoria_id =
                categoria.id

         AND item.ativo =
                TRUE

        LEFT JOIN checklist_item_documento_regras regra
          ON regra.item_id =
                item.id

         AND regra.ativo =
                TRUE

        WHERE template.codigo_registro IN (
                'REG.047',
                'REG.048',
                'REG.002',
                'REG.003'
              )

          AND regra.id
                IS NULL

          AND (

                p56_normalizar_documento(
                    categoria.nome
                )
                LIKE
                    '%document%'

                OR

                p56_normalizar_documento(
                    item.nome
                )
                IN (
                    'crlv',
                    'cnh',
                    'documento',
                    'documentos',
                    'ctf',
                    'laudo de vistoria',
                    'permissao do porto',
                    'licencas autorizacoes'
                )
              )

    ) dados;


    RETURN v_resultado;

END;

$$;


REVOKE ALL
ON FUNCTION diagnosticar_itens_documentais_sem_regra()
FROM PUBLIC;


GRANT EXECUTE
ON FUNCTION diagnosticar_itens_documentais_sem_regra()
TO authenticated;


COMMIT;