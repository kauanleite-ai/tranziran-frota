# PWA / Offline — teste técnico local

## Pré-requisitos

- Docker Desktop com Engine ativo;
- sandbox local `tranziran-frota-p56-dbtest` sem `project-ref` e sem `.env`;
- migrations `001–048` aplicadas por `supabase db reset`;
- navegador Chromium com DevTools.

Inicie a aplicação usando somente as credenciais emitidas pela stack local:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/pwa/start-local-offline.ps1
```

Para reproduzir exatamente o shell de produção local:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/pwa/start-local-offline.ps1 -Build
powershell -ExecutionPolicy Bypass -File scripts/pwa/start-local-offline.ps1 -Production
```

O script aborta se encontrar vínculo remoto, `project_id` inesperado ou URL que não
seja `127.0.0.1`/`localhost`.

## Cenário reproduzível

1. Abra `http://localhost:3000/login` e autentique um usuário da stack local.
2. Acesse `/mobile/offline`, instale o PWA quando disponível e prepare um veículo.
3. Confirme que o navegador abriu `/offline` e mostra a data do snapshot.
4. Em DevTools > Application, confirme:
   - manifest `Tranziran Frota`, `standalone`, `start_url=/offline`;
   - Service Worker ativo em `/sw.js`;
   - Cache Storage somente com shell/assets;
   - IndexedDB `tranziran-frota-offline` com as seis stores.
5. Em Network, selecione `Offline`.
6. Inicie o checklist, informe KM (exceto P4), responda itens, registre NOK com
   defeito/observação e adicione uma foto.
7. Avance uma categoria, feche a aba/PWA e abra novamente `/offline`.
8. Selecione o veículo e confirme a retomada na mesma etapa, com respostas e Blob.
9. Finalize offline e confirme “Aguardando sincronização”; o servidor ainda não deve
   listar o checklist.
10. Retorne Network para `No throttling`.
11. Confirme sincronização automática; se necessário use “Tentar novamente”.
12. No PostgreSQL local, confirme uma única linha para o UUID/operação e status
    `COMPLETED`; no Storage local, confirme os caminhos determinísticos.
13. Repita manualmente a tentativa e confirme zero duplicidade de checklist,
    respostas, fotos e NC/OS.

Perfis a repetir com o mesmo motor:

- Cavalo;
- Carreta P4 (sem hodômetro próprio);
- Veículo Leve Gol (com mapa visual);
- Veículo Leve Fiorino (com mapa visual).

Custódia deve exibir a restrição online, não uma operação offline silenciosa.
