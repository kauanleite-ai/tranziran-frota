# T4 — Staging ready 001–049

Data: 2026-08-24

Branch: `staging`

## Decisão local

Readiness local aprovado. A próxima ação autorizável é criar um projeto Supabase
exclusivo de staging; nenhum recurso remoto foi criado nesta rodada.

## Integração PWA/offline

- `feature/pwa-offline-frota` integrada por fast-forward, com histórico preservado.
- PWA instalável, manifest, Service Worker e shell offline: PASS.
- IndexedDB, snapshots, draft progressivo, fila e sync engine: PASS.
- Cavalo, Carreta P4, Gol e Fiorino usam o mesmo motor offline: PASS.
- Fotos, NC, KM, retry e replay idempotente: PASS.
- Auth offline preserva draft e exige reautenticação antes do sync quando aplicável.
- Teste técnico desktop completo já aprovado; teste real em iPhone/Android pendente.
- Custódia exige conectividade por exclusividade de estado compartilhado.

## Banco e migrations

- Migrations oficiais: 001–049.
- Migrations 001–047: inalteradas.
- Migration 048 SHA-256:
  `EE3B2A67B56EDC58D6658B3A8E44A24DD0FA4C64C060EB6C9955E67B4193BD53`.
- Migration 049 SHA-256:
  `A384582F117AD257A95E1772BD5C826D5855D459C364063205A46100B6CF0E94`.
- `supabase db reset` 001→049: PASS.
- Auditoria de history, colunas, constraints, índice, RPCs, grants, RLS, policies,
  trigger e quatro buckets privados: PASS.
- Reset final removeu usuários Auth, fixtures e objetos Storage locais.

## Readiness de staging

- Preflight com refs fictícios, URLs HTTPS controladas e confirmação explícita: PASS.
- Detecção de refs, arquivos `.env` sensíveis e padrões de credencial versionados: PASS.
- Fixtures `STAGING_ONLY`, fictícias e sem `INSERT` em `auth.users`: PASS.
- Reaplicação local das fixtures sem duplicidade: PASS.
- Compatibilidade das fixtures online com os campos/constraints 048–049: PASS.
- `EMAIL_PROVIDER=sandbox` impede SMTP e Resend: PASS.
- Login permanece e-mail/senha; OAuth/callback não foram adicionados.

## Engenharia

- Smoke offline automatizado pós-merge: 15/15 PASS.
- TypeScript: PASS.
- Lint: PASS, com 0 erros e os mesmos 2 warnings históricos.
- Build Next.js de produção com configuração fictícia de staging: PASS.
- Manifest, ícones e Service Worker presentes no build: PASS.
- Bundle cliente sem localhost, host de produção, service role ou SMTP: PASS.
- `git diff --check`: PASS.

## Segurança

- Push: não realizado.
- Upstream: não configurado.
- Supabase remoto: não alterado.
- Vercel remoto: não alterado.
- Produção, branch `main`, VPS e n8n: não alterados.
