# Homologação final de Manutenção de Carretas

Rodada de 1 e 2 de dezembro de 2026, horário de Brasília. Branch isolada **teste/carretas-059-final** sobre **f0351dd672b497945e7ab2b4ae7deec8605e12c6**. O [relatório do fluxo anterior](HOMOLOGACAO_FLUXO_CHECKLIST_OS.md) registra a atualização 056 → 059, o reenvio e a compatibilidade com OS e fotos legadas. A nova rodada aplicou a migration 060 apenas ao Supabase descartável em 127.0.0.1:56321. O ERP de teste usou 127.0.0.1:4328, e-mail sandbox, contas e placas fictícias. A árvore original e seu diff do dashboard foram preservados.

## Escopo comprovado

O catálogo de produção consultado em modo somente leitura tinha 35 itens ativos do REG.048 e zero regras de OS. O candidato herdava a fila genérica de Manutenção de Carretas. A migration 060 adiciona uma regra de OS para cada um dos 32 itens físicos, com destino a Manutenção de Carretas e prioridade inicial Média. Pneus usa os defeitos técnicos já cadastrados. Documento, Laudo de Vistoria e Permissão do Porto permanecem no fluxo documental.

Os dois perfis usam a mesma fila. O gestor com permissão de aprovação no setor define prioridade e imprime. A oficina com permissão de edição trata a ordem e anexa evidência. A priorização grava autor e horário em cada histórico uma vez por alteração. O banco rejeitou priorização pela oficina, alteração direta da prioridade e tratativa pelo gestor sem edição. A impressão usa os detalhes do problema registrados na OS.

Tanque do lado direito, tanque do lado esquerdo e tanque/sistema ARLA foram confirmados no catálogo real e no local em Manutenção de Cavalos. Nenhuma nova regra de Abastecimento foi introduzida.

### Impressão e fila da oficina

No Playwright, a inspeção de QA26P04 gerou a OS 175, Assoalho, a OS 176, Lonas de Freio, e a OS 177, Mangueiras. O gestor alterou a 175 de Média para Baixa e a 177 de Média para Crítica. As alterações ficaram no histórico e na Linha de Vida, com autor e horário.

| Operação | Ordem observada |
|---|---|
| Imprimir duas OS selecionadas | 177, 175 |
| Imprimir todas as três OS da placa | 177, 176, 175 |
| Imprimir uma OS individual | 176 |
| Fila da oficina, em emulação mobile | 177, 176, 175 |

Os PDFs curtos ocuparam uma página A4. O teste conferiu placa, número, problema e prioridade. Um documento de 66 linhas usou várias páginas com cabeçalho de tabela repetível. Seleções de placas diferentes são agrupadas em documentos próprios, com um botão de abertura por placa. A comparação do banco antes e depois das impressões preservou as mesmas OS e os mesmos registros nos dois históricos. A oficina concluiu as três OS na interface, anexou evidência e gerou nove tratativas em cada histórico. A amostra de impressão foi executada duas vezes com inspeções distintas na mesma placa, totalizando seis OS, além das 32 da matriz.

## Matriz das cinco placas

Os checklists de carga foram submetidos e reenviados pela função transacional chamada pelo ERP. As tratativas de carga usaram contas autenticadas de cada setor, Storage do Supabase local e as RPCs que a interface usa. O teste focal de Carretas usou Playwright na fila, na impressão e na tratativa.

| Placa fictícia | Checklist | Setor | Esperadas | Recebidas | Concluídas |
|---|---|---|---:|---:|---:|
| QA26C01 | REG.047 | Manutenção de Cavalos | 29 | 29 | 29 |
| QA26C01 | REG.047 | Frota | 8 | 8 | 8 |
| QA26C01 | REG.047 | Rastreamento | 4 | 4 | 4 |
| QA26C01 | REG.047 | Borracharia | 1 | 1 | 1 |
| QA26C01 | REG.047 | Lavagem | 1 | 1 | 1 |
| QA26C02 | REG.047 | Manutenção de Cavalos | 29 | 29 | 29 |
| QA26C02 | REG.047 | Frota | 8 | 8 | 8 |
| QA26C02 | REG.047 | Rastreamento | 4 | 4 | 4 |
| QA26C02 | REG.047 | Borracharia | 1 | 1 | 1 |
| QA26C02 | REG.047 | Lavagem | 1 | 1 | 1 |
| QA26P04 | REG.048 | Manutenção de Carretas | 32 | 32 | 32 |
| QA26G02 | REG.002 | Setores a definir para 27 reprovações | Indefinidas | 0 | 0 |
| QA26F03 | REG.003 | Setores a definir para 24 reprovações | Indefinidas | 0 | 0 |
| Total com rota | | | 118 | 118 | 118 |

O reenvio manteve uma OS por item e inspeção nos dois cavalos e na carreta. A oficina precisou de evidência antes de resolver cada OS. As 118 evidências foram baixadas e comparadas com os arquivos enviados. Os gestores setoriais consultaram somente suas próprias ordens e seus eventos. O SQL conferiu as três mudanças de etapa por OS nos dois históricos, comparou autor e instante e vinculou a evidência a um objeto. A auditoria encontrou zero divergências e zero OS duplicadas por checklist e item nas cinco placas. As tentativas do Gol e da Fiorino sofreram rollback, com zero checklist e zero OS residual.

| Placa | OS auditadas, incluindo impressão | Tratativas no setor | Tratativas na Linha de Vida | Divergências | Duplicidades |
|---|---:|---:|---:|---:|---:|
| QA26C01 | 43 | 129 | 129 | 0 | 0 |
| QA26C02 | 43 | 129 | 129 | 0 | 0 |
| QA26P04 | 38 | 114 | 114 | 0 | 0 |
| QA26G02 | 0 | 0 | 0 | 0 | 0 |
| QA26F03 | 0 | 0 | 0 | 0 | 0 |

### Itens sem regra

- **Gol, REG.002, 27 itens reprovados** — Sistema de Freio, Suspensão, Câmbio / Embreagem, Vazamento (água / óleo), Elétrica (Faróis, Giroflex, Luzes Intermitentes), Rodas (Condições / Parafusos), Água / Óleo (Nível e Pressão), Vidros, Limpador, Espelhos, Portas (Maçanetas, Elevador), Boca de Lobo, Painel (Condições), Bancos Dianteiros (Condições), Banco Traseiro (Condições), Forração / Tapetes (Condições), Elétrica (Salão, Painel, Buzina), Som / Autofalante, Cama (Carro Batedor), Limpeza, Rastreamento, Cones (Batedor), Bandeirolas (Batedor), Estepe, Triângulo, Macaco, Extintor, Chave de Roda e Calota. A aplicabilidade dos acessórios de Batedor deve ser confirmada no cadastro operacional. Documentos, Licenças / Autorizações e CTF são os três itens documentais sem rota de OS.
- **Fiorino, REG.003, 24 itens reprovados** — Fluído de Freio, Suspensão, Câmbio / Embreagem, Vazamento (água / óleo), Elétrica, Rodas (Condições / Parafusos), Água / Óleo (Nível e Pressão), Vidros, Limpador, Espelhos, Portas (Maçanetas, Elevador), Boca de Lobo, Painel (Condições), Bancos Dianteiros (Condições), Forração / Tapetes (Condições), Som / Autofalante, Elétrica (Salão, Painel, Buzina), Limpeza do Baú, Tampa da Mala, Estepe, Triângulo, Extintor, Chave de Roda, Calota, Macaco e Rastreamento. CRLV e CNH são os itens documentais sem rota de OS.
- **Cavalos, REG.047** — Foto - Frente do cavalo, Foto - Lado direito, Foto - Lado esquerdo e Foto - Parte traseira são capturas de evidência. Os 43 itens com defeito e rota estão na matriz.

A finalização de Gol e Fiorino reportou nominalmente os itens sem defeito selecionável. Para liberar esses perfis, é preciso definir defeitos, setores responsáveis e aplicabilidade dos itens especiais.

## Recuperação e teste físico

A consulta ao deployment anterior confirmou, em memória e sem mostrar valores, dois arquivos de backup .env.local acessíveis pelo inventário autenticado da Vercel. A integridade SHA-1 bateu com o manifesto. O backup P5 tinha 16 atribuições e quatro campos sensíveis preenchidos nas categorias Supabase, SMTP, Vercel e Questar. O backup Questar tinha 12 atribuições e três campos sensíveis preenchidos nas categorias Supabase, SMTP e Vercel. Antes de publicar outro artefato, excluir esses backups do pacote e tratar as credenciais remanescentes no artefato anterior.

O inventário hospedado listou oito backups físicos na consulta de 1 de dezembro. O mais recente observado era o **2432488382**, de 01/12/2026 às 07:28:59 BRT, com PITR desativado. Os aliases operacional e de homologação consultados usam o mesmo projeto. A conta conectada também lista outro projeto, sem indicação de que seja descartável. Para restaurar o ambiente hospedado, falta um projeto de destino isolado e autorizado, acesso de leitura e exportação dos objetos privados e credenciais próprias de escrita para o Storage de destino. [Backups e recuperação do Supabase](https://supabase.com/docs/guides/platform/backups).

O ensaio local leu a referência de **qa-upgrade/legacy/painel.png** no banco 056 restaurado. A cópia dos bytes para um bucket privado descartável abriu em Chromium via URL assinada com HTTP 200, decodificou como PNG e manteve o SHA-256 **474d60f3ac045b64cf3833cfe7fe07ffb71952b90c899bccaee0b56a161aac90**. A abertura de foto legada hospedada após restauração permanece pendente.

Para fechar a recuperação, restaurar a base em projeto separado com integrações isoladas, comparar Auth, RLS, versões e contagens, exportar e reimportar os objetos privados preservando buckets, caminhos e tipos, comparar tamanho e hash e abrir pelo ERP a foto de um checklist restaurado com o perfil correto. Conectar um ERP com HTTPS confiável somente a esse destino. No iPhone, fotografar um defeito, finalizar em modo avião, fechar e reabrir o app, reconectar e conferir uma OS, uma foto e uma confirmação para a mesma operação. Faltam o destino HTTPS isolado e o iPhone físico. A fila da oficina foi exercitada em emulação Chromium mobile. [Restauração em projeto novo](https://supabase.com/docs/guides/platform/clone-project) e [exportação de objetos](https://supabase.com/docs/guides/storage/management/download-objects).

## Reprodução e liberação

Os scripts em **scripts/staging/carretas** usam a instância descartável 001–060 com as fixtures 056 → 059 do relatório anterior. Para repetir, use chaves locais, EMAIL_PROVIDER=sandbox, integrações externas desligadas e uma senha fictícia via QA_CARRETAS_PASSWORD. Rode preparar-contas.mjs, aplique fixtures.sql pelo psql do container local e execute finalizar.sql com a variável psql **lote=impressao**. O teste playwright-carretas.mjs usa QA_CARRETAS_CHECKLIST_ID igual ao ID da inspeção de impressão e QA_PW_CORE quando Playwright for externo ao projeto. Com as três OS da amostra concluídas, rode finalizar.sql com **lote=matriz**, tratativas.mjs e auditar.sql.

Vitest 90/90, TypeScript, build 52/52, git diff --check e lint do banco passaram. ESLint registrou os dois avisos históricos. As verificações SQL de atomicidade, reenvio offline, roteamento por item, evidência, isolamento e grants passaram. O teste de hardening legado foi alinhado à migration 058 para verificar a recusa de processar uma inspeção em andamento e a permissão de processar a inspeção concluída.

**Aprovado no Supabase descartável** para REG.047 e para o fluxo físico do REG.048 de Carretas. **Produção bloqueada** pela restauração hospedada e pelo teste físico de fotos e offline. Gol e Fiorino dependem também de definição e homologação do catálogo por setor.

Qualquer publicação futura exige confirmar a recuperação, pausar escritas, aplicar 057–060 em ordem no destino autorizado e publicar o app. Antes de retomar as escritas, conferir catálogo, fila, evidência, histórico, fotos legadas, RLS e reenvio. Se houver regressão, manter escritas pausadas. O app anterior pode servir leitura após reversão. O fluxo anterior de conclusão não atende à exigência de evidência do banco novo. A reversão de banco exige janela, reconciliação dos dados posteriores e um destino recuperado previamente validado. Push, deploy e gravações em produção dependem de autorização explícita.
