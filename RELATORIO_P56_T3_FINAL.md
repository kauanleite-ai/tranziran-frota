# P5.6-T3 — Homologação funcional local

Data: 2026-08-21

Branch: `feature/trz-frota-v2-core`

## Decisão

APROVADO PARA STAGING.

## Resultado

- T3-0 e T3-1: PASS.
- T3-2A até T3-2E: PASS.
- T3-3 até T3-9: PASS.
- Falhas funcionais remanescentes: 0.
- Hard blockers: 0.
- TypeScript: PASS.
- Lint: PASS, com 0 erros e 2 warnings históricos conhecidos.
- Build Next.js: PASS.
- `git diff --check`: PASS.

## PostgreSQL/Supabase local

- Sandbox: `tranziran-frota-p56-dbtest`.
- Projeto remoto vinculado: não.
- `project-ref`: ausente.
- Migrations 001–047 aplicadas por `supabase start`: PASS.
- Migrations 001–047 reaplicadas por `supabase db reset`: PASS.
- Migrations faltantes: 0.
- Auditoria SQL pós-migrations: PASS.
- Fixtures removidas no reset final.

## Correções de homologação

1. Migration 043: grants mínimos para a role `authenticated`.
2. Migration 044: agregação segura de UUID no status operacional.
3. Migration 045: rollback seguro de checklist por RPC.
4. Migration 046: `search_path` para funções que usam `extensions.digest`.
5. Migration 047: marco contínuo de KM, histórico e agenda de checklist.
6. Server action: reativação da RPC de avarias visuais.

## Hashes SHA-256

- 031: `04C4B95B13640C8E2BBD1B115091E21DF39484905CD00651E7BE3C4C634C498B`
- 043: `FB1BAC58F7F726447E9EDBD14EBDBD710ACBE5AB8C8DD0105B820E6307E2557F`
- 044: `90E472F306519A417A697BBD32865C117F103F2A02D7F68AFD9058C6F534BF2D`
- 045: `2D3960AE69F0B38ECA8870C64510B9939362A172375E630E8F34939FA42A4181`
- 046: `CFBD1B37AF52E957142A6E40D151AAB7230FDD640522BFD12AB3D3B94B6DDCC9`
- 047: `D58F5EC9F9213147D6808CB6525335300389262E9539F051706FFB1959E79782`

## Segurança

- Supabase remoto: não alterado.
- Produção: não alterada.
- Servidor externo: não envolvido.
- Branch `main`: não alterada.
