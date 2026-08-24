# PWA / Offline — arquitetura operacional

## Fronteiras

| Camada | Responsabilidade | Não armazena |
| --- | --- | --- |
| Service Worker / Cache Storage | `/offline`, manifest, ícones e assets versionados do shell | Respostas de Supabase/Auth, payloads de checklist e fotos operacionais |
| IndexedDB (`tranziran-frota-offline`) | Snapshot, draft, respostas, Blob, fila, tentativas, erros e metadados | Senha, service role ou segredo administrativo |
| Supabase | Fonte oficial, regras, RLS, NC/OS, histórico, documentos, KM e Storage | Estado de interface ainda não sincronizado |

Rotas reais usadas no corte:

- `/mobile/checklists`: entrada autenticada da operação;
- `/mobile/offline`: preparação online e controlada do dispositivo;
- `/offline`: shell estático e formulário operacional que abre sem servidor.

O Service Worker ignora requisições externas, `/api`, `/auth`, métodos diferentes de
`GET` e chamadas com `next-action`. Uma nova versão permanece em `waiting`; não há
`skipWaiting` automático nem reload destrutivo.

## Modelo local

O schema IndexedDB v1 contém:

- `snapshots`: identidade básica, permissões, veículos, motoristas, perfil,
  template/versionamento, itens, políticas de foto, defeitos, documentos, pendências
  herdadas, KM e slots de foto-base;
- `checklists`: cabeçalho, etapa atual, observações, avarias visuais, status e payload
  congelado;
- `answers`: uma resposta por checklist/item;
- `photos`: Blob e estado de upload por proprietário (`ANSWER`, `BASE` ou
  `VISUAL_DAMAGE`);
- `operations`: fila ordenada, etapa, tentativas, erro e próxima tentativa;
- `metadata`: usuário local ativo e metadados de sincronização.

Os estados centralizados são `LOCAL_DRAFT`, `PENDING_SYNC`, `SYNCING`, `SYNCED`,
`SYNC_ERROR` e `CONFLICT`. Alterações de resposta, observação, foto, avaria e etapa
são persistidas progressivamente. A finalização cria uma versão imutável e um SHA-256
canônico antes de enfileirar.

## Sincronização e idempotência

Ordem obrigatória:

1. enviar somente fotos ainda pendentes por caminho determinístico;
2. manter o Blob local após cada upload;
3. enviar o payload congelado ao serviço homologado de finalização;
4. confirmar o mesmo UUID do checklist e a chave da operação;
5. marcar `SYNCED`;
6. limpar respostas e Blobs somente depois da confirmação integral.

A migration `048_checklist_offline_idempotencia.sql` adiciona a chave única da
operação, fingerprint, versão/data do snapshot, baseline de KM e estado de
processamento. O UUID definitivo nasce no dispositivo. Reenvio do mesmo UUID,
operação e hash retorna o checklist existente; colisão de UUID/chave/hash vira
conflito.

A migration `049_confirmacao_checklist_offline.sql` encapsula a transição final
`PROCESSING` → `COMPLETED` em uma RPC `SECURITY DEFINER`. Ela valida usuário,
checklist, operação e fingerprint sem conceder `UPDATE` direto em `checklists` à
role autenticada. A Server Action offline devolve um envelope explícito para que
conflitos e expiração de autenticação não sejam ocultados pelo build de produção.

Os wrappers de KM bloqueiam a linha do veículo (`FOR UPDATE`), comparam o KM atual
ao baseline do snapshot e executam o marco original na mesma transação. Uma alteração
remota concorrente produz `OFFLINE_CONFLICT_KM`, sem last-write-wins.

O motor não depende de Background Sync. Ele tenta no início da aplicação, evento
`online`, `pageshow`, retorno ao foreground e botão “Tentar novamente”.

## Auth e conflitos

O primeiro login e a preparação exigem Internet. O shell offline usa somente o
último usuário que preparou snapshot no dispositivo. Token expirado não apaga nem
bloqueia o draft; a fila classifica a resposta como `AUTH_REQUIRED` e aguarda nova
autenticação.

Mudança de perfil/template, colisão idempotente e mudança de KM são preservadas como
`CONFLICT`. Erros de rede usam retry com backoff. Payload inválido permanece local
como `PERMANENT_ERROR` para diagnóstico.

## Custódia

Saída, transferência e retorno permanecem exclusivamente online nesta versão. A
auditoria encontrou estado compartilhado e bloqueio transacional nas RPCs atuais:

- `abrir_ciclo_custodia` cria o ciclo único a partir de checklist concluído;
- `transferir_ciclo_custodia_comparativo` troca custodiante e baseline imutável;
- `registrar_retorno_custodia` encerra o ciclo e gera o comparativo;
- transferência e retorno usam baseline/fingerprint e `FOR UPDATE`.

Enfileirar essas operações sem um protocolo adicional de reserva permitiria que o
ciclo ou custodiante mudasse enquanto o aparelho estivesse offline. A restrição é
explícita na UI/snapshot e evita last-write-wins; checklists dos quatro perfis não
dependem dela.
