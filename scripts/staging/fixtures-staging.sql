-- ============================================================
-- STAGING_ONLY
-- Fixtures fictícias e idempotentes para homologação remota T4.
--
-- Este arquivo NÃO cria usuários em auth.users.
-- Crie os usuários antes pela Admin API do Supabase STAGING e
-- forneça os UUIDs ao psql conforme documentado no README.md.
-- Compatibilidade 048/049: checklists online mantêm todo o grupo
-- offline_* nulo; operações PWA são criadas somente pelo fluxo idempotente.
-- ============================================================

\set ON_ERROR_STOP on

\if :{?rollback_after}
\else
\set rollback_after false
\endif

BEGIN;

CREATE TEMP TABLE staging_fixture_context (
    environment_name TEXT NOT NULL
) ON COMMIT DROP;

INSERT INTO staging_fixture_context (environment_name)
VALUES (:'fixture_environment');

DO $fixture_guard$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM staging_fixture_context
        WHERE environment_name = 'STAGING_ONLY'
    ) THEN
        RAISE EXCEPTION
            'Fixtures bloqueadas: fixture_environment deve ser STAGING_ONLY.';
    END IF;
END;
$fixture_guard$;

CREATE TEMP TABLE staging_fixture_users (
    perfil perfil_usuario PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE
) ON COMMIT DROP;

INSERT INTO staging_fixture_users (
    perfil,
    user_id,
    nome,
    email
)
VALUES
    ('admin', :'admin_user_id'::UUID, 'Admin T4 Fictício', 'admin.t4@example.invalid'),
    ('frota', :'frota_user_id'::UUID, 'Operador T4 Fictício', 'operador.t4@example.invalid'),
    ('motorista', :'motorista_user_id'::UUID, 'Motorista T4 Fictício', 'motorista.t4@example.invalid'),
    ('manutencao', :'manutencao_user_id'::UUID, 'Manutenção T4 Fictícia', 'manutencao.t4@example.invalid'),
    ('gestor', :'gestor_user_id'::UUID, 'Gestor T4 Fictício', 'gestor.t4@example.invalid'),
    ('auditor', :'auditor_user_id'::UUID, 'Auditor T4 Fictício', 'auditor.t4@example.invalid'),
    ('diretoria', :'diretoria_user_id'::UUID, 'Diretoria T4 Fictícia', 'diretoria.t4@example.invalid'),
    ('coordenador', :'coordenador_user_id'::UUID, 'Coordenador T4 Fictício', 'coordenador.t4@example.invalid');

DO $auth_guard$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM staging_fixture_users fixture_user
        LEFT JOIN auth.users auth_user
          ON auth_user.id = fixture_user.user_id
        WHERE auth_user.id IS NULL
    ) THEN
        RAISE EXCEPTION
            'Fixtures bloqueadas: todos os UUIDs devem existir em auth.users do STAGING.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM staging_fixture_users fixture_user
        JOIN auth.users auth_user
          ON auth_user.id = fixture_user.user_id
        WHERE LOWER(auth_user.email) <> LOWER(fixture_user.email)
    ) THEN
        RAISE EXCEPTION
            'Fixtures bloqueadas: UUID Auth não corresponde ao e-mail fictício esperado.';
    END IF;
END;
$auth_guard$;

INSERT INTO empresas (
    id,
    nome,
    cnpj,
    ativo
)
VALUES (
    'f4000000-0000-4000-8000-000000000001',
    'STAGING ONLY - Empresa Fictícia T4',
    NULL,
    TRUE
)
ON CONFLICT (id) DO UPDATE SET
    nome = EXCLUDED.nome,
    cnpj = NULL,
    ativo = TRUE;

INSERT INTO unidades (
    id,
    empresa_id,
    nome,
    cidade,
    estado,
    ativo
)
VALUES (
    'f4000000-0000-4000-8000-000000000002',
    'f4000000-0000-4000-8000-000000000001',
    'STAGING ONLY - Unidade Fictícia T4',
    'Cidade Fictícia',
    'SP',
    TRUE
)
ON CONFLICT (id) DO UPDATE SET
    empresa_id = EXCLUDED.empresa_id,
    nome = EXCLUDED.nome,
    cidade = EXCLUDED.cidade,
    estado = EXCLUDED.estado,
    ativo = TRUE;

INSERT INTO usuarios_perfis (
    user_id,
    nome,
    email,
    perfil,
    empresa_id,
    unidade_id,
    ativo
)
SELECT
    fixture_user.user_id,
    fixture_user.nome,
    fixture_user.email,
    fixture_user.perfil,
    'f4000000-0000-4000-8000-000000000001',
    'f4000000-0000-4000-8000-000000000002',
    TRUE
FROM staging_fixture_users fixture_user
ON CONFLICT (user_id) DO UPDATE SET
    nome = EXCLUDED.nome,
    email = EXCLUDED.email,
    perfil = EXCLUDED.perfil,
    empresa_id = EXCLUDED.empresa_id,
    unidade_id = EXCLUDED.unidade_id,
    ativo = TRUE;

INSERT INTO motoristas (
    id,
    nome,
    matricula,
    cpf,
    telefone,
    empresa_id,
    unidade_id,
    cnh,
    cnh_validade,
    mopp,
    mopp_validade,
    status
)
VALUES (
    'f4000000-0000-4000-8000-000000000100',
    'Motorista Operacional T4 Fictício',
    'STG-MOT-001',
    NULL,
    NULL,
    'f4000000-0000-4000-8000-000000000001',
    'f4000000-0000-4000-8000-000000000002',
    NULL,
    CURRENT_DATE + 180,
    FALSE,
    NULL,
    'ativo'
)
ON CONFLICT (id) DO UPDATE SET
    nome = EXCLUDED.nome,
    matricula = EXCLUDED.matricula,
    cpf = NULL,
    telefone = NULL,
    empresa_id = EXCLUDED.empresa_id,
    unidade_id = EXCLUDED.unidade_id,
    cnh = NULL,
    cnh_validade = EXCLUDED.cnh_validade,
    status = 'ativo';

INSERT INTO veiculos (
    id,
    placa,
    codigo_frota,
    empresa_id,
    unidade_id,
    tipo,
    fabricante,
    modelo,
    ano,
    status,
    km_atual,
    checklist_base_concluido,
    data_checklist_base,
    status_operacional,
    checklist_perfil_id
)
VALUES
    (
        'f4000000-0000-4000-8000-000000000101',
        'STG-CAV-001',
        'STG-CAVALO',
        'f4000000-0000-4000-8000-000000000001',
        'f4000000-0000-4000-8000-000000000002',
        'cavalo',
        'Fabricante Fictício',
        'Cavalo T4',
        2025,
        'ativo',
        100000,
        TRUE,
        NOW() - INTERVAL '5 days',
        'liberado',
        (SELECT id FROM checklist_perfis WHERE codigo = 'cavalo')
    ),
    (
        'f4000000-0000-4000-8000-000000000102',
        'STG-P4-001',
        'STG-P4',
        'f4000000-0000-4000-8000-000000000001',
        'f4000000-0000-4000-8000-000000000002',
        'carreta',
        'Fabricante Fictício',
        'Carreta P4 T4',
        2025,
        'ativo',
        NULL,
        TRUE,
        NOW() - INTERVAL '5 days',
        'liberado',
        (SELECT id FROM checklist_perfis WHERE codigo = 'carreta_p4')
    ),
    (
        'f4000000-0000-4000-8000-000000000103',
        'STG-GOL-001',
        'STG-GOL',
        'f4000000-0000-4000-8000-000000000001',
        'f4000000-0000-4000-8000-000000000002',
        'carro_passeio',
        'Fabricante Fictício',
        'Gol T4',
        2025,
        'ativo',
        118000,
        TRUE,
        NOW() - INTERVAL '5 days',
        'liberado',
        (SELECT id FROM checklist_perfis WHERE codigo = 'veiculo_leve_gol')
    ),
    (
        'f4000000-0000-4000-8000-000000000104',
        'STG-FIO-001',
        'STG-FIORINO',
        'f4000000-0000-4000-8000-000000000001',
        'f4000000-0000-4000-8000-000000000002',
        'carro_passeio',
        'Fabricante Fictício',
        'Fiorino T4',
        2025,
        'ativo',
        52000,
        TRUE,
        NOW() - INTERVAL '30 days',
        'liberado',
        (SELECT id FROM checklist_perfis WHERE codigo = 'veiculo_leve_fiorino')
    )
ON CONFLICT (id) DO UPDATE SET
    placa = EXCLUDED.placa,
    codigo_frota = EXCLUDED.codigo_frota,
    empresa_id = EXCLUDED.empresa_id,
    unidade_id = EXCLUDED.unidade_id,
    tipo = EXCLUDED.tipo,
    fabricante = EXCLUDED.fabricante,
    modelo = EXCLUDED.modelo,
    ano = EXCLUDED.ano,
    status = 'ativo',
    km_atual = EXCLUDED.km_atual,
    checklist_base_concluido = TRUE,
    data_checklist_base = EXCLUDED.data_checklist_base,
    checklist_perfil_id = EXCLUDED.checklist_perfil_id;

INSERT INTO veiculo_motorista_vinculos (
    id,
    veiculo_id,
    motorista_id,
    data_inicio,
    data_fim,
    ativo
)
VALUES (
    'f4000000-0000-4000-8000-000000000110',
    'f4000000-0000-4000-8000-000000000102',
    'f4000000-0000-4000-8000-000000000100',
    CURRENT_DATE - 30,
    NULL,
    TRUE
)
ON CONFLICT (id) DO UPDATE SET
    veiculo_id = EXCLUDED.veiculo_id,
    motorista_id = EXCLUDED.motorista_id,
    data_inicio = EXCLUDED.data_inicio,
    data_fim = NULL,
    ativo = TRUE;

INSERT INTO veiculo_km_historico (
    id,
    veiculo_id,
    km_anterior,
    km_novo,
    origem,
    origem_id,
    registrado_por,
    registrado_em
)
VALUES
    (
        'f4000000-0000-4000-8000-000000000201',
        'f4000000-0000-4000-8000-000000000101',
        99000,
        100000,
        'manual',
        NULL,
        :'admin_user_id'::UUID,
        NOW() - INTERVAL '10 days'
    ),
    (
        'f4000000-0000-4000-8000-000000000202',
        'f4000000-0000-4000-8000-000000000103',
        117000,
        118000,
        'manual',
        NULL,
        :'frota_user_id'::UUID,
        NOW() - INTERVAL '3 days'
    ),
    (
        'f4000000-0000-4000-8000-000000000203',
        'f4000000-0000-4000-8000-000000000104',
        50000,
        52000,
        'manual',
        NULL,
        :'frota_user_id'::UUID,
        NOW() - INTERVAL '20 days'
    )
ON CONFLICT (id) DO NOTHING;

INSERT INTO planos_revisao_km (
    id,
    codigo,
    nome,
    fabricante_referencia,
    intervalo_km,
    observacao,
    ativo
)
VALUES (
    'f4000000-0000-4000-8000-000000000301',
    'stg_leves_10000',
    'STAGING ONLY - Revisão fictícia 10.000 km',
    'STAGING ONLY',
    10000,
    'Fixture T4: revisão próxima.',
    TRUE
)
ON CONFLICT (id) DO UPDATE SET
    codigo = EXCLUDED.codigo,
    nome = EXCLUDED.nome,
    fabricante_referencia = EXCLUDED.fabricante_referencia,
    intervalo_km = EXCLUDED.intervalo_km,
    observacao = EXCLUDED.observacao,
    ativo = TRUE;

INSERT INTO veiculo_plano_revisao (
    veiculo_id,
    plano_id,
    km_ultima_revisao,
    configurado_por
)
VALUES (
    'f4000000-0000-4000-8000-000000000103',
    'f4000000-0000-4000-8000-000000000301',
    110000,
    :'frota_user_id'::UUID
)
ON CONFLICT (veiculo_id) DO UPDATE SET
    plano_id = EXCLUDED.plano_id,
    km_ultima_revisao = EXCLUDED.km_ultima_revisao,
    configurado_por = EXCLUDED.configurado_por,
    atualizado_em = NOW();

INSERT INTO rotinas_preventivas (
    id,
    codigo,
    nome,
    descricao,
    checklist_perfil_id,
    modulo_gestor_id,
    modulo_executor_id,
    periodicidade_tipo,
    intervalo_dias,
    exige_intervalo_individual,
    antecedencia_alerta_dias,
    exige_evidencia,
    ativo
)
VALUES (
    'f4000000-0000-4000-8000-000000000401',
    'stg_rotina_semanal',
    'STAGING ONLY - Rotina semanal fictícia',
    'Fixture T4: rotina vencida.',
    (SELECT id FROM checklist_perfis WHERE codigo = 'veiculo_leve_fiorino'),
    (SELECT id FROM modulos WHERE codigo = 'frota'),
    (SELECT id FROM modulos WHERE codigo = 'frota'),
    'dias',
    7,
    FALSE,
    2,
    FALSE,
    TRUE
)
ON CONFLICT (id) DO UPDATE SET
    codigo = EXCLUDED.codigo,
    nome = EXCLUDED.nome,
    descricao = EXCLUDED.descricao,
    checklist_perfil_id = EXCLUDED.checklist_perfil_id,
    modulo_gestor_id = EXCLUDED.modulo_gestor_id,
    modulo_executor_id = EXCLUDED.modulo_executor_id,
    periodicidade_tipo = 'dias',
    intervalo_dias = 7,
    exige_intervalo_individual = FALSE,
    antecedencia_alerta_dias = 2,
    exige_evidencia = FALSE,
    ativo = TRUE;

INSERT INTO rotinas_veiculo (
    id,
    veiculo_id,
    rotina_id,
    ativo,
    intervalo_dias_override,
    base_calculo_em,
    ultima_execucao_em,
    proxima_execucao_em,
    observacao
)
VALUES (
    'f4000000-0000-4000-8000-000000000402',
    'f4000000-0000-4000-8000-000000000104',
    'f4000000-0000-4000-8000-000000000401',
    TRUE,
    7,
    NOW() - INTERVAL '30 days',
    NOW() - INTERVAL '30 days',
    NOW() - INTERVAL '23 days',
    'STAGING_ONLY: rotina propositalmente vencida.'
)
ON CONFLICT (veiculo_id, rotina_id) DO UPDATE SET
    ativo = TRUE,
    intervalo_dias_override = 7,
    base_calculo_em = EXCLUDED.base_calculo_em,
    ultima_execucao_em = EXCLUDED.ultima_execucao_em,
    proxima_execucao_em = EXCLUDED.proxima_execucao_em,
    observacao = EXCLUDED.observacao;

INSERT INTO documentos (
    id,
    tipo_id,
    entidade_tipo,
    veiculo_id,
    numero,
    data_emissao,
    data_validade,
    observacao,
    vigente,
    ativo,
    metadata,
    criado_por
)
VALUES (
    'f4000000-0000-4000-8000-000000000501',
    (SELECT id FROM documento_tipos WHERE codigo = 'crlv'),
    'veiculo',
    'f4000000-0000-4000-8000-000000000104',
    'STAGING-CRLV-001',
    CURRENT_DATE - 350,
    CURRENT_DATE + 15,
    'STAGING_ONLY: documento próximo do vencimento.',
    TRUE,
    TRUE,
    '{"staging_only": true, "cenario": "documento_proximo_vencimento"}'::JSONB,
    :'admin_user_id'::UUID
)
ON CONFLICT (id) DO UPDATE SET
    tipo_id = EXCLUDED.tipo_id,
    entidade_tipo = 'veiculo',
    motorista_id = NULL,
    veiculo_id = EXCLUDED.veiculo_id,
    empresa_id = NULL,
    referencia_operacional = NULL,
    numero = EXCLUDED.numero,
    data_emissao = EXCLUDED.data_emissao,
    data_validade = EXCLUDED.data_validade,
    observacao = EXCLUDED.observacao,
    vigente = TRUE,
    ativo = TRUE,
    metadata = EXCLUDED.metadata;

INSERT INTO checklists (
    id,
    veiculo_id,
    motorista_id,
    template_version_id,
    tipo,
    status,
    km,
    observacoes_gerais,
    responsavel_id,
    data_inicio,
    data_conclusao,
    checklist_perfil_id,
    contexto_id,
    offline_operation_id,
    offline_payload_hash,
    offline_snapshot_version,
    offline_snapshot_at,
    offline_km_baseline,
    offline_sync_status
)
SELECT
    'f4000000-0000-4000-8000-000000000601',
    'f4000000-0000-4000-8000-000000000102',
    'f4000000-0000-4000-8000-000000000100',
    template.versao_atual_id,
    'operacional',
    'concluido',
    NULL,
    'STAGING_ONLY: checklist de saída para custódia aberta.',
    :'motorista_user_id'::UUID,
    NOW() - INTERVAL '2 days',
    NOW() - INTERVAL '2 days' + INTERVAL '15 minutes',
    perfil.id,
    contexto.id,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL
FROM checklist_perfis perfil
JOIN checklist_templates template
  ON template.id = perfil.template_id
JOIN checklist_contextos contexto
  ON contexto.codigo = 'saida_p4'
WHERE perfil.codigo = 'carreta_p4'
ON CONFLICT (id) DO UPDATE SET
    motorista_id = EXCLUDED.motorista_id,
    template_version_id = EXCLUDED.template_version_id,
    status = 'concluido',
    observacoes_gerais = EXCLUDED.observacoes_gerais,
    responsavel_id = EXCLUDED.responsavel_id,
    checklist_perfil_id = EXCLUDED.checklist_perfil_id,
    contexto_id = EXCLUDED.contexto_id,
    offline_operation_id = NULL,
    offline_payload_hash = NULL,
    offline_snapshot_version = NULL,
    offline_snapshot_at = NULL,
    offline_km_baseline = NULL,
    offline_sync_status = NULL;

INSERT INTO ciclos_custodia (
    id,
    veiculo_id,
    checklist_perfil_id,
    checklist_saida_id,
    status,
    custodiante_atual_id,
    cavalo_atual_id,
    km_saida,
    observacao_saida,
    aberto_em,
    aberto_por
)
VALUES (
    'f4000000-0000-4000-8000-000000000602',
    'f4000000-0000-4000-8000-000000000102',
    (SELECT id FROM checklist_perfis WHERE codigo = 'carreta_p4'),
    'f4000000-0000-4000-8000-000000000601',
    'aberto',
    'f4000000-0000-4000-8000-000000000100',
    'f4000000-0000-4000-8000-000000000101',
    NULL,
    'STAGING_ONLY: custódia aberta para homologação.',
    NOW() - INTERVAL '2 days',
    :'motorista_user_id'::UUID
)
ON CONFLICT (id) DO UPDATE SET
    checklist_perfil_id = EXCLUDED.checklist_perfil_id,
    checklist_saida_id = EXCLUDED.checklist_saida_id,
    status = 'aberto',
    custodiante_atual_id = EXCLUDED.custodiante_atual_id,
    cavalo_atual_id = EXCLUDED.cavalo_atual_id,
    observacao_saida = EXCLUDED.observacao_saida,
    aberto_por = EXCLUDED.aberto_por,
    encerrado_em = NULL,
    encerrado_por = NULL;

INSERT INTO ocorrencias (
    id,
    veiculo_id,
    item_id,
    descricao,
    gravidade,
    responsavel,
    prazo,
    status,
    aberta_por,
    bloqueante,
    status_tratativa,
    email_status,
    email_erro,
    origem_operacional
)
SELECT
    'f4000000-0000-4000-8000-000000000701',
    'f4000000-0000-4000-8000-000000000102',
    item.id,
    'STAGING_ONLY: pendência fictícia para homologação.',
    'media',
    'frota',
    CURRENT_DATE + 7,
    'aberta',
    :'admin_user_id'::UUID,
    TRUE,
    'nao_conformidade_aberta',
    'pendente_configuracao',
    'EMAIL_PROVIDER=sandbox: nenhum envio externo.',
    'staging_fixture'
FROM checklist_items item
JOIN checklist_categorias categoria
  ON categoria.id = item.categoria_id
JOIN checklist_template_versions versao
  ON versao.id = categoria.template_version_id
JOIN checklist_perfis perfil
  ON perfil.template_id = versao.template_id
WHERE perfil.codigo = 'carreta_p4'
ORDER BY categoria.ordem, item.ordem
LIMIT 1
ON CONFLICT (id) DO NOTHING;

INSERT INTO ordens_trabalho (
    id,
    veiculo_id,
    setor_id,
    modulo_id,
    origem_tipo,
    titulo,
    descricao,
    prioridade,
    status,
    bloqueia_veiculo,
    km_abertura,
    prazo_em,
    responsavel_id,
    aberta_por,
    tipo_os,
    execucao_tipo,
    metadata
)
VALUES (
    'f4000000-0000-4000-8000-000000000801',
    'f4000000-0000-4000-8000-000000000103',
    (SELECT id FROM setores WHERE codigo = 'frota'),
    (SELECT id FROM modulos WHERE codigo = 'frota'),
    'manual',
    'STAGING ONLY - OS fictícia do Gol',
    'Cenário T4 para fluxo de ordem de serviço.',
    'media',
    'aberta',
    FALSE,
    118000,
    NOW() + INTERVAL '5 days',
    :'frota_user_id'::UUID,
    :'admin_user_id'::UUID,
    'corretiva',
    'interna',
    '{"staging_only": true, "cenario": "os_aberta"}'::JSONB
)
ON CONFLICT (id) DO NOTHING;

SELECT
    'STAGING_ONLY' AS ambiente,
    (SELECT COUNT(*) FROM staging_fixture_users) AS usuarios_mapeados,
    (SELECT COUNT(*) FROM veiculos WHERE id::TEXT LIKE 'f4000000-0000-4000-8000-00000000010%') AS veiculos,
    (SELECT COUNT(*) FROM ocorrencias WHERE id = 'f4000000-0000-4000-8000-000000000701') AS pendencias,
    (SELECT COUNT(*) FROM ordens_trabalho WHERE id = 'f4000000-0000-4000-8000-000000000801') AS ordens_servico,
    (SELECT COUNT(*) FROM ciclos_custodia WHERE id = 'f4000000-0000-4000-8000-000000000602') AS custodias_abertas,
    (
        SELECT COUNT(*)
        FROM checklists
        WHERE id = 'f4000000-0000-4000-8000-000000000601'
          AND offline_operation_id IS NULL
          AND offline_payload_hash IS NULL
          AND offline_sync_status IS NULL
    ) AS checklists_online_compativeis_048_049;

\if :rollback_after
ROLLBACK;
\echo 'STAGING_ONLY: validação concluída com ROLLBACK.'
\else
COMMIT;
\echo 'STAGING_ONLY: fixtures aplicadas com COMMIT.'
\endif
