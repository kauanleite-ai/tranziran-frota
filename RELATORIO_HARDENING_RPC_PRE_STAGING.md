# Hardening RPC pré-staging — Tranziran Frota V2

Data: 2026-08-24

Branch: `staging`

Commit inicial: `c38ee505b63497b70f7fdc3ed558b0e6f5576cf0`

Escopo: correção exclusiva do R01 da auditoria, sem tratar as dívidas pré-produção.

## Decisão técnica

A migration `050_hardening_rpc_security_definer.sql` aplica deny by default ao schema `public`: revoga `EXECUTE` de `PUBLIC`, `anon`, `authenticated` e `service_role` e recompõe uma allowlist explícita de 34 RPCs chamadas pelo código e 8 helpers exigidos pelas policies RLS.

Nenhuma função precisa permanecer anônima. Nenhuma chamada RPC por `service_role` foi encontrada no código, portanto essa role também não recebeu `EXECUTE` em functions públicas. Triggers e helpers internos continuam funcionais porque são executados pelos owners/parents `SECURITY DEFINER`, sem exposição direta pela API.

Três funções tiveram o corpo alterado de forma mínima:

- `listar_pendencias_ativas_checklist(uuid)`: exige `auth.uid()` e perfil ativo;
- `listar_fotos_base_faltantes(uuid)`: exige `auth.uid()` e perfil ativo;
- `recalcular_rotina_veiculo(uuid)`: exige autenticação e permissão de edição no módulo gestor/executor da rotina, com bypass apenas para `admin`.

As demais funções preservam corpo e regra de negócio. Migrations 001–049 não foram alteradas.

## Resultado do catálogo

| Métrica | Antes | Depois |
|---|---:|---:|
| Functions em `public` | 73 | 73 |
| `SECURITY DEFINER` | 68 | 68 |
| `SECURITY DEFINER` executável por `anon` | **31** | **0** |
| Qualquer function executável por `anon` | não era zero | **0** |
| `EXECUTE` para `PUBLIC` | não era zero | **0** |
| Functions executáveis por `authenticated` | grants históricos/amplos | **42, todas na allowlist** |
| Functions executáveis por `service_role` | herdadas de `PUBLIC` | **0** |
| Definer sem `search_path` explícito | 0 | 0 |

## Cruzamento código ↔ SQL ↔ grants

Foram encontradas 34 functions chamadas por `.rpc(...)` no código ativo, incluindo quatro nomes selecionados dinamicamente no fluxo online/offline. O catálogo também revelou oito helpers usados diretamente por policies RLS. Nenhuma chamada `admin.rpc(...)` foi encontrada.

Classificação:

- **A:** RPC necessária para aplicação autenticada;
- **B:** RPC administrativa autenticada;
- **C:** helper interno ou de policy;
- **D:** trigger function;
- **E:** legado/diagnóstico sem consumidor atual;
- **F:** necessita investigação. Após o cruzamento, nenhuma ficou em F.

| Function | Tipo | Classe | Uso real | Acesso após 050 |
|---|---|---:|---|---|
| `abrir_ciclo_custodia(...)` | DEFINER | A | actions de custódia | authenticated |
| `associar_foto_base_checklist(...)` | DEFINER | A | checklist-base | authenticated |
| `atribuir_perfil_checklist_veiculo(...)` | DEFINER | B | administração de perfis | authenticated |
| `atualizar_km_veiculo(...)` | DEFINER | C | chamada por parents SQL | owner/interno |
| `bloquear_mutacao_custodia_baseline()` | INVOKER | D | trigger de imutabilidade | trigger |
| `bloquear_resposta_manual_item_documental()` | INVOKER | D | trigger documental | trigger |
| `buscar_defeitos_item_checklist(uuid)` | DEFINER | E | nenhum consumidor atual | owner |
| `carregar_avarias_visuais_checklist(uuid)` | DEFINER | A | detalhes de checklist | authenticated |
| `carregar_documentos_checklist(...)` | DEFINER | A | preparação de checklist | authenticated |
| `carregar_fila_operacional_modulo(text)` | DEFINER | A | fila operacional | authenticated |
| `configurar_plano_revisao_cavalo(...)` | DEFINER | A | revisões | authenticated |
| `confirmar_checklist_offline(...)` | DEFINER | A | confirmação/replay 049 | authenticated |
| `contexto_tecnico_item_os(uuid)` | DEFINER | C | helper de pendência/OS | owner/interno |
| `contexto_tecnico_resposta_defeito(...)` | DEFINER | C | helper de roteamento | owner/interno |
| `criar_os_manutencao_v2(...)` | DEFINER | A | action legada de nova OS | authenticated |
| `diagnosticar_configuracao_perfis_checklist()` | DEFINER | B | configuração administrativa | authenticated |
| `diagnosticar_itens_documentais_sem_regra()` | DEFINER | E | sem chamada atual | owner |
| `encerrar_ciclo_custodia(...)` | DEFINER | A | custódia | authenticated |
| `encontrar_pendencia_equivalente(...)` | DEFINER | C | roteamento contínuo | owner/interno |
| `estabelecer_base_rotinas_checklist(uuid)` | DEFINER | A | finalização online | authenticated |
| `estabelecer_base_rotinas_checklist_offline(uuid)` | DEFINER | A | finalização offline | authenticated |
| `gerar_snapshot_checklist_custodia(uuid)` | DEFINER | C | abertura de custódia | owner/interno |
| `gerar_snapshot_transferencia_custodia(...)` | DEFINER | C | transferência | owner/interno |
| `get_user_empresa_id()` | DEFINER | E | sem policy/caller atual | owner |
| `get_user_perfil()` | DEFINER | C | helper de policies/RPCs | authenticated |
| `handle_new_user()` | DEFINER | D | trigger de `auth.users` | trigger |
| `is_admin_or_frota()` | DEFINER | C | helper de policies | authenticated |
| `listar_custodias_abertas_retorno()` | DEFINER | A | retorno de custódia | authenticated |
| `listar_fotos_base_faltantes(uuid)` | DEFINER | A | checklist/base | authenticated |
| `listar_pendencias_ativas_checklist(uuid)` | DEFINER | A | preparação/snapshot | authenticated |
| `p55_contexto_item_os(uuid)` | DEFINER | E | versão legada substituída | owner |
| `p55_contexto_resposta_defeito(...)` | DEFINER | E | versão legada substituída | owner |
| `p56_estado_documento_item(...)` | DEFINER | C | documentos/checklist | owner/interno |
| `p56_normalizar_documento(text)` | INVOKER | C | helper documental | owner/interno |
| `preparar_retorno_custodia(uuid)` | DEFINER | A | retorno | authenticated |
| `preparar_transferencia_custodia(uuid)` | DEFINER | A | transferência | authenticated |
| `processar_roteamento_checklist(uuid)` | DEFINER | A | finalização/NOK/OS | authenticated |
| `recalcular_rotina_veiculo(uuid)` | DEFINER | A | configuração e parents SQL | authenticated |
| `recalcular_status_operacional_veiculo(uuid)` | DEFINER | C | triggers/roteamento | owner/interno |
| `registrar_acompanhamento_frota_os(...)` | DEFINER | A | OS/frota | authenticated |
| `registrar_avarias_visuais_checklist(...)` | DEFINER | A | finalização | authenticated |
| `registrar_execucao_rotina(...)` | DEFINER | A | rotinas | authenticated |
| `registrar_historico_ordem_servico()` | DEFINER | D | trigger de histórico | trigger |
| `registrar_marco_checklist_continuo(uuid)` | DEFINER | A | finalização online | authenticated |
| `registrar_marco_checklist_continuo_offline(uuid)` | DEFINER | A | finalização offline | authenticated |
| `registrar_marco_revisao_cavalo(...)` | DEFINER | A | revisão | authenticated |
| `registrar_pendencias_herdadas_checklist(uuid)` | DEFINER | E | legado sem caller atual | owner |
| `registrar_retorno_custodia(...)` | DEFINER | A | custódia | authenticated |
| `registrar_snapshot_documental_checklist(uuid)` | DEFINER | A | finalização | authenticated |
| `registrar_snapshot_pendencias_checklist(uuid)` | DEFINER | C | roteamento | owner/interno |
| `registrar_tratativa_os(...)` | DEFINER | A | tratativa de OS | authenticated |
| `remover_checklist_rollback(uuid)` | DEFINER | A | rollback seguro | authenticated |
| `sincronizar_rotinas_veiculo(...)` | DEFINER | C | parents de perfil/rotina | owner/interno |
| `solicitar_validacao_pendencia_checklist(...)` | DEFINER | A | checklist/pendência | authenticated |
| `transferir_ciclo_custodia(...)` | DEFINER | A | wrapper de transferência | authenticated |
| `transferir_ciclo_custodia_comparativo(...)` | DEFINER | A | transferência atual | authenticated |
| `trg_ordem_trabalho_evento_vida()` | DEFINER | D | trigger de evento | trigger |
| `trg_ordem_trabalho_historico()` | DEFINER | D | trigger legado/histórico | trigger |
| `trg_recalcular_status_operacional_checklist()` | DEFINER | D | trigger de status | trigger |
| `trg_recalcular_status_operacional_ocorrencia()` | DEFINER | D | trigger de status | trigger |
| `trg_recalcular_status_operacional_os()` | DEFINER | D | trigger de status | trigger |
| `trg_validar_setor_modulo()` | DEFINER | D | trigger de consistência | trigger |
| `trg_veiculo_status_operacional_historico()` | DEFINER | D | trigger de histórico | trigger |
| `trigger_ocorrencia_historico()` | INVOKER | D | trigger de ocorrência | trigger |
| `trigger_set_updated_at()` | INVOKER | D | trigger de timestamp | trigger |
| `usuario_pode_catalogo_manutencao(text)` | DEFINER | C | helper de policies | authenticated |
| `usuario_pode_modulo_codigo(...)` | DEFINER | A/C | página documentos e policies | authenticated |
| `usuario_pode_modulo_id(...)` | DEFINER | C | helper de policies/RPCs | authenticated |
| `usuario_tem_modulo(text)` | DEFINER | E | helper legado sem caller atual | owner |
| `usuario_tem_modulo_codigo(...)` | DEFINER | C | helper de policies | authenticated |
| `usuario_tem_modulo_id(uuid)` | DEFINER | C | helper de policies | authenticated |
| `usuario_tem_modulo_id(uuid,text)` | DEFINER | C | helper de policies/RPCs | authenticated |
| `usuario_tem_setor(uuid)` | DEFINER | C | helper de policies | authenticated |

## Seis functions prioritárias

| Function | Antes | Depois | Teste anon | Teste authenticated |
|---|---|---|---|---|
| `listar_pendencias_ativas_checklist(uuid)` | PUBLIC/anon; sem auth interna | authenticated; exige usuário/perfil ativo | 42501 | PASS |
| `listar_fotos_base_faltantes(uuid)` | PUBLIC/anon; sem auth interna | authenticated; exige usuário/perfil ativo | 42501 | PASS |
| `sincronizar_rotinas_veiculo(...)` | PUBLIC/anon/authenticated; sem auth | sem grant direto; helper de parents | 42501 | direto 42501; parent administrativo PASS |
| `recalcular_rotina_veiculo(uuid)` | PUBLIC/anon; sem auth | authenticated; auth + módulo/admin | 42501 | admin PASS; sem módulo 42501 |
| `recalcular_status_operacional_veiculo(uuid)` | PUBLIC/anon/authenticated; sem auth | sem grant direto; triggers/parents | 42501 | direto 42501; trigger e roteamento PASS |
| `registrar_pendencias_herdadas_checklist(uuid)` | PUBLIC/anon/authenticated; legado | sem grant direto; nenhum caller atual | 42501 | direto 42501 esperado |

## Provas automatizadas

`scripts/staging/audit-staging-readiness.sql`:

- exige migration history 001–050;
- valida colunas/constraints/índices offline;
- exige zero definer/qualquer function para `anon`;
- exige zero `EXECUTE` para `PUBLIC`;
- exige zero grant de function para `service_role` sem necessidade;
- compara todos os grants `authenticated` com allowlist fechada;
- exige `search_path` explícito em todas as definers;
- preserva checks de RLS, policies, trigger e buckets.

`scripts/staging/test-rpc-hardening.sql`:

- usa duas identidades fictícias e transação com `ROLLBACK`;
- executa chamadas reais das seis prioritárias como `anon`;
- prova três chamadas positivas como admin autenticado;
- prova recusa de authenticated ativo sem módulo;
- prova parents internos, trigger de status, snapshot/roteamento vazio;
- prova a wrapper de marco contínuo offline com helpers internos privados;
- prova confirmação offline e replay idempotente.

## Escopo preservado

Não foram alterados: migrations 001–049, atomicidade de checklist/auditoria, e-mail/outbox, IndexedDB, lock multiaba, KM global, Storage, token público, 3D, performance, documentos, observabilidade ou código morto.

Supabase remoto, Vercel, produção, VPS e branch `main` permaneceram intocados.
