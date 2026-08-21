# T4 — preparação local de staging

Este diretório é **STAGING_ONLY**. Nenhum arquivo daqui deve ser executado contra produção.

## Arquitetura oficial

- Git: branch `staging`.
- Frontend: projeto Vercel exclusivo `tranziran-frota-staging`.
- Backend: projeto Supabase exclusivo de staging, incluindo Database, Auth e Storage.
- VPS/n8n: fora deste T4.

## Preflight

O `preflight-staging.ps1` é somente leitura: ele não autentica, não vincula projetos, não aplica migrations e não chama serviços remotos.

Antes de qualquer ação remota futura, configure no processo local, sem gravar secrets no repositório:

- `NEXT_PUBLIC_SUPABASE_URL`: URL do Supabase staging.
- `NEXT_PUBLIC_APP_URL`: domínio HTTPS estável do Vercel staging.
- `EMAIL_PROVIDER=sandbox`: suprime todas as chamadas SMTP/Resend no código.

Execute informando os dois project refs. O script falhará se os refs forem iguais, se a URL não corresponder ao staging, se houver vínculo inesperado, se a branch/working tree estiver incorreta ou se migrations/hashes divergirem.

```powershell
.\scripts\staging\preflight-staging.ps1 `
  -StagingProjectRef '<STAGING_PROJECT_REF>' `
  -ProductionProjectRef '<PRODUCTION_PROJECT_REF>' `
  -ConfirmRemoteAction
```

O parâmetro de confirmação apenas registra a revisão humana. O script nunca executa ação remota.

## E-mail seguro

Staging deve usar obrigatoriamente `EMAIL_PROVIDER=sandbox`. Nesse modo:

- SMTP e Resend não são chamados;
- destinatários configurados não recebem mensagens;
- ocorrências registram `pendente_configuracao` com a causa explícita;
- notificações de OS registram `ignorado_regra` com metadata de sandbox.

Não copie `SMTP_PASS`, `RESEND_API_KEY`, remetentes ou destinatários de produção. Para testar entrega real em uma rodada futura, deve existir uma autorização específica e um provedor capturador de e-mails.

## Auth

O login atual usa somente e-mail/senha por `signInWithPassword`. Não há OAuth, callback implementada nem recuperação de senha na interface atual. Isso não bloqueia os usuários fictícios administrados do T4, mas recuperação de senha permanece um gap conhecido.

Crie futuramente, pela **Admin API do Supabase staging**, os seguintes usuários fictícios:

| Perfil no banco | Identidade fictícia |
|---|---|
| `admin` | `admin.t4@example.invalid` |
| `frota` | `operador.t4@example.invalid` |
| `motorista` | `motorista.t4@example.invalid` |
| `manutencao` | `manutencao.t4@example.invalid` |
| `gestor` | `gestor.t4@example.invalid` |
| `auditor` | `auditor.t4@example.invalid` |
| `diretoria` | `diretoria.t4@example.invalid` |
| `coordenador` | `coordenador.t4@example.invalid` |

O perfil operacional solicitado como “operador” corresponde ao enum real `frota`. O perfil `conferente` não existe no schema 001–047 e não deve ser criado.

## Fixtures

`fixtures-staging.sql` não insere em `auth.users`. Ele exige os oito UUIDs devolvidos pela Admin API, verifica que todos existem no mesmo Supabase e confere os e-mails fictícios antes de inserir perfis ou dados.

Exemplo de execução futura com `psql`:

```powershell
psql '<STAGING_DATABASE_URL>' `
  -v fixture_environment=STAGING_ONLY `
  -v admin_user_id='<UUID>' `
  -v frota_user_id='<UUID>' `
  -v motorista_user_id='<UUID>' `
  -v manutencao_user_id='<UUID>' `
  -v gestor_user_id='<UUID>' `
  -v auditor_user_id='<UUID>' `
  -v diretoria_user_id='<UUID>' `
  -v coordenador_user_id='<UUID>' `
  -f scripts/staging/fixtures-staging.sql
```

Para validar localmente sem persistir as fixtures, acrescente `-v rollback_after=true`.

Dados criados:

- uma empresa e uma unidade fictícias;
- oito perfis associados a usuários Auth fictícios;
- um motorista sem CPF, telefone ou CNH reais;
- um cavalo normal;
- uma carreta P4 com pendência e custódia aberta;
- um Gol com OS aberta e revisão próxima;
- uma Fiorino com rotina vencida e documento próximo do vencimento;
- histórico fictício de KM.

IDs e placas usam prefixos `f400...` e `STG-...`, exclusivos das fixtures. A reaplicação usa chaves determinísticas e `ON CONFLICT`, sem duplicar cenários.

## Storage

A migration 011 cria e configura todos os buckets esperados:

| Bucket | Público | Limite | MIME |
|---|---:|---:|---|
| `checklist-fotos` | não | 10 MiB | JPEG, PNG, WebP |
| `auditoria-fotos` | não | 10 MiB | JPEG, PNG, WebP |
| `ocorrencia-fotos` | não | 10 MiB | JPEG, PNG, WebP |
| `assinaturas` | não | 2 MiB | JPEG, PNG, WebP |

Upload e leitura exigem `authenticated`; deleção exige perfil `admin`. Em staging, apenas confirme que o limite global do Storage é pelo menos 10 MiB. Não crie buckets manualmente.

## Mobile e PWA

- Mobile responsivo: gate obrigatório do T4-5.
- PWA instalável: fora do escopo atual; não há manifest nem service worker.

## Ordem futura, após autorização

1. Provisionar os projetos isolados.
2. Configurar URLs e secrets exclusivos de staging.
3. Executar este preflight.
4. Fazer `supabase db push --dry-run` somente para o ref validado.
5. Aplicar migrations 001–047.
6. Auditar o banco e os quatro buckets.
7. Criar usuários pela Admin API staging.
8. Aplicar as fixtures.
9. Executar T4-1 até T4-12.
