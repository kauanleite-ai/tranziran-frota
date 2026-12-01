# Homologação Checklist → OS → Tratativa → Linha de Vida

28/11/2026, horário de Brasília. Resultado da rodada inicial: **reprovado**. A seção **Revalidação após as correções** registra o resultado da nova rodada.

Execução Playwright na branch `teste/fluxo-checklist-os`, Next em `http://127.0.0.1:4317` e Supabase descartável `tranziran-frota-p56-dbtest` com migrations 001–056 e API em `http://127.0.0.1:54321`. O login via navegador confirmou o host local do Auth. O app de teste rodou com `EMAIL_PROVIDER=sandbox` e credenciais de telemetria desativadas. Os dados e as imagens são fictícios. O checkout, incluindo o dashboard com tratamento explícito de erros de consulta, foi preservado. O hash do dashboard permaneceu `0945101d6105fa4ae1a5e9917df5304fc8b5ec7a`.

## 1. Checklist de coordenador e geração de OS

- Passos: entrar como coordenador, selecionar `HML-CAV-001`, REG.047 Operacional/Rotina, motorista fictício e KM 100001. Preencher o Rádio como conforme, reprovar Painel e Bancos para Manutenção e Pneus para Borracharia. Preencher os demais campos exigidos pelo template e anexar as imagens. Finalizar.
- Esperado: checklist concluído, duas OS de Manutenção e uma de Borracharia.
- Observado: checklist `85446b43-5aac-4fda-9796-c753571155d8` concluído com 47 respostas (44 OK, 3 NOK), nove registros de fotos e duas OS. A #2 reúne Painel e Bancos. A #1 contém Pneus. A RPC vigente agrupa por módulo e setor.
- Evidência: `test-fluxo-checklist-os-routing.sql` informou `Esperadas 3 OS ... Obtidas 2 (1 Manutenção, 1 Borracharia)`.

## 2. Replay online e offline

- Online: depois da confirmação do primeiro checklist, o detalhe não oferece reenvio. Para reproduzir uma resposta perdida, a confirmação do servidor foi descartada uma vez pelo Playwright antes de repetir o clique no mesmo formulário. O cenário com três reprovações foi executado como complemento após a rodada inicial, na placa isolada `HML-CAV-002`, com `playwright-fluxo-checklist-replay.js`.
- Esperado no replay: as contagens persistidas após o primeiro envio permaneceriam iguais.
- Observado: a primeira gravação `be1fbfaf-ceda-46db-8f04-6c3e239d6d58` teve sete fotos, duas OS e dois eventos de abertura. A segunda `40f97f26-2488-4157-911e-2ef80156da88` teve outras sete fotos e três entradas de pendência herdada no histórico das OS. A segunda gravação não abriu novas OS nem criou novos eventos na Linha de Vida.
- Offline: preparar `HML-CAV-001` online, selecionar a placa em `/offline` com a rede desligada, iniciar checklist Inicial, registrar dez fotos-base e quatro evidências de itens, responder os demais itens e finalizar para congelar a operação. Após reconectar, descartar a primeira resposta HTTP 200 e acionar **Tentar novamente** na mesma fila.
- Esperado no offline: concluir e confirmar a mesma operação uma vez, sem duplicar fotos, ordens ou eventos.
- Observado: `RETRYABLE: OFFLINE_RETRYABLE: Erro ao estabelecer marco inicial das rotinas: Usuario sem permissao para recalcular esta rotina.` O checklist `b9e54f94-900e-4ee7-a0ec-c2905e49cbbf` foi revertido. Permaneceram 14 objetos de foto submetidos pela fila e três registros de pendência herdada referenciando o checklist revertido. O reenvio não aumentou a contagem de objetos. Como a operação não concluiu, o replay de uma operação offline confirmada ainda precisa ser testado.
- Evidência: `test-fluxo-checklist-os-offline.sql` reproduz a recusa na RPC `recalcular_rotina_veiculo` sob o coordenador, em transação revertida. `test-fluxo-checklist-os-replay.sql` compara persistência online antes e depois do reenvio e detecta o histórico residual offline.

## 3. Escopo dos gestores

- Passos: abrir a fila própria, o próprio detalhe e a URL do detalhe da OS do outro setor em sessões independentes de Manutenção e Borracharia. Registrar uma tratativa própria e abrir `/registro-vida` com a permissão de Registro de Vida habilitada nas duas contas.
- Esperado: visibilidade e tratativa apenas no setor de cada gestor, inclusive nos históricos.
- Observado: a fila e o detalhe próprios exibiram as OS corretas. A URL direta de outro setor não exibiu o detalhe, o histórico nem a tratativa. Ambos registraram tratativas próprias. O Registro de Vida exibiu eventos de OS dos dois setores nas duas contas.
- Evidência: `test-fluxo-registro-vida-setor.sql` executa a leitura sob cada identidade autenticada e detecta duas violações da expectativa de escopo. Esta evidência diz respeito aos gestores que receberam o módulo Registro de Vida.

## 4. Tratativa, auditoria e Abastecimento

- Passos: no detalhe da OS #1 (`f6d6227f-0331-475b-b9ce-8a728b9203df`), como gestor de Borracharia, registrar **Em tratamento** com a nota `QA Fluxo: início da tratativa de pneu fictício`. Em seguida, selecionar **Concluída** e registrar com as notas `QA Fluxo: execução concluída sem anexo` e `QA Fluxo: substituição fictícia e conferência final`, sem evidência.
- Esperado: etapa Resolvida após evidência obrigatória, autor e horário registrados e uma entrada por atualização tanto no histórico da OS quanto na Linha de Vida.
- Observado: o formulário não ofereceu upload e aceitou concluir sem evidência. A tela exibiu **Concluída**. Autor e horários conferidos no banco foram do gestor fictício de Borracharia, às 13:57:13 e 13:57:31. Cada atualização inseriu duas linhas em cada histórico: mudança de status e tratativa, com o mesmo autor e horário.
- Abastecimento: o módulo e o setor estavam ativos. A consulta ao catálogo local encontrou zero regras de roteamento para esse destino. Sem um item configurado para disparar a regra, o envio ponta a ponta de uma OS de Abastecimento ficou bloqueado.
- Evidência: `test-fluxo-tratativa-os.sql` separa as verificações de evidência, cardinalidade e rota ativa de Abastecimento.

## 5. Fotos e replay mobile

- Passos: abrir Chromium com viewport 390 × 844, toque e user agent de iPhone. Como coordenador, preencher REG.047 Operacional para `HML-CAV-001`, KM 100003, 47 OK, quatro fotos e nota `QA Fluxo mobile: replay com resposta perdida`. Tocar em **Finalizar e enviar**, descartar apenas a resposta e tocar novamente na mesma tela.
- Esperado: uma conclusão e quatro fotos persistidas.
- Observado: o primeiro envio retornou HTTP 200 antes do descarte e gravou o checklist `7d833e67-dbab-4608-8cec-db59e3042935` com quatro fotos. O reenvio retornou `f0e123ca-2fc4-442a-a6b8-e7e6b892784e`, também com quatro fotos. Duas entradas de pendência herdada foram criadas por envio. O teste foi emulado, sem aparelho físico ou Safari/WebKit.
- Evidência: `test-fluxo-checklist-os-replay.sql` com `verificacao=online`.

## Reexecutar as verificações

Use apenas uma instância Supabase local descartável. O arquivo `fixtures-fluxo-checklist-os-local.sql` parte das fixtures mínimas de staging, com quatro veículos fictícios, um motorista fictício e as migrations 001–056. Antes de aplicar esse complemento, crie no Auth local as contas `qa-fluxo-coordenador@example.invalid` (perfil coordenador), `qa-fluxo-manutencao@example.invalid` e `qa-fluxo-borracharia@example.invalid` (perfil gestor), com e-mail confirmado. Aplique o SQL pelo `psql` do container local para atribuir as permissões e cadastrar a placa isolada de replay.

Execute os cenários pelo Playwright com e-mail em sandbox. Os testes SQL recebem o ID da operação, da OS ou da primeira gravação indicado no comentário do arquivo. Os IDs deste relatório são da execução de 28/11 e mudam quando se recria a base. Com PowerShell 5, defina `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)` antes de enviar o SQL por pipe ao `psql`.

TypeScript e `git diff --check` passaram. Os 15 testes do motor offline passaram isoladamente. Na suíte Vitest completa, 84 de 85 passaram. A falha preexistente está em `tests/mobile-checklist-groups.test.ts:74`, que exige a chamada literal `.in('veiculo_id', vehicleIds)` anterior ao processamento em lotes. As dez verificações de regressão SQL reproduziram as divergências acima. O design e o código de produção ficaram fora das alterações desta rodada.

## Reexecução em janela visível

28/11/2026, das 14:07 às 14:12 em Brasília. O Playwright MCP conduziu o login, as trocas de conta e os testes na mesma aba do Chrome, com janela visível no Windows. A URL canônica respondeu HTTP 200 no login. A execução usou o ERP local em `127.0.0.1:4317` e confirmou o Auth em `127.0.0.1:54321`.

- Online em `HML-CAV-003`: o checklist `1ad97009-67dd-4bd2-8fe7-30050c3ab581` gravou três reprovações, sete fotos e as OS #5 e #6. O reenvio do mesmo formulário após a perda simulada da resposta criou `767bc8f0-3ed1-4959-a314-022389167ee6` com mais sete fotos e zero OS.
- Offline em `HML-CAV-003`: após registrar 14 fotos e congelar a operação, as tentativas das 14:09:53 e 14:09:57 exibiram a recusa de permissão de recálculo de rotina. Ficaram três registros de histórico associados ao checklist revertido `18186985-8701-4c91-bc51-3e68e1e709e8`.
- Gestores: ambos abriram e trataram a OS própria. O detalhe e a tratativa da OS do outro setor ficaram indisponíveis. O Registro de Vida exibiu eventos do outro setor nas duas contas.
- Tratativa da OS #5: a interface encerrou como **Concluída**, sem campo de anexo. O gestor de Borracharia foi registrado às 14:10:39 e às 14:10:50. Cada atualização gerou duas entradas no histórico e duas na Linha de Vida. O catálogo seguia com zero regras ativas para Abastecimento.
- Mobile em viewport 390 × 844 na mesma aba: o primeiro envio com quatro fotos gravou `67224ece-340b-48c1-b48b-5564842ffe0b`. O reenvio após a resposta perdida gravou `f8f97721-1052-4a9e-98b8-1d6848f2378f` com outras quatro fotos. A janela permaneceu aberta na tela desse checklist.

## Revalidação após as correções

28/11/2026, horário de Brasília. Resultado da revalidação local **PASS**. Branch `teste/fluxo-checklist-os`. As escritas ocorreram no Supabase local descartável `tranziran-frota-p56-dbtest`, com Auth e Storage em `127.0.0.1:54321`. A aplicação foi testada em `127.0.0.1:4317`, com notificações externas em sandbox. O catálogo local registra 59 migrations, de 001 a 059. O conteúdo modificado do dashboard manteve o hash `0945101d6105fa4ae1a5e9917df5304fc8b5ec7a`.

### 1. Finalização, reenvio e reversão

| Cenário | Passos e resultado esperado | Resultado observado e evidência |
|---|---|---|
| Desktop com fotos | Em `HML-CAV-006`, concluir o primeiro checklist como coordenador. Descartar a resposta da action após o HTTP 200, recarregar e escolher **Retomar envio anterior**. A mesma tentativa deve reaparecer com as mesmas fotos. | **PASS**. Checklist `45dae627-0f81-486d-ae1f-f6e6e064c07f`, 47 respostas, 19 caminhos distintos de foto incluindo as dez fotos-base, zero OS no caso conforme. Playwright abriu o mesmo ID após recarregar. O desktop passou a solicitar as fotos-base obrigatórias antes de exibir as categorias. |
| Mobile com fotos e reprovações | Em `HML-CAV-005`, abrir **Novo checklist** pela home mobile, preencher o REG.047, registrar as reprovações e sete fotos. Descartar a confirmação HTTP 200, recarregar e retomar. | **PASS** no Chromium com toque e viewport 390 × 844. Checklist `ede9160a-77c6-4e73-b554-dae43240187f`, 47 respostas, sete caminhos distintos de foto e três OS. O fluxo saiu da home mobile e retornou a tela de finalização. |
| Offline concluído, resposta perdida e reenvio | Preparar `HML-CAV-004` online, preencher o checklist inicial desconectado, reconectar e descartar a primeira confirmação HTTP 200. Reenviar a mesma operação pela fila. O recálculo deve funcionar sob o coordenador dentro do escopo do checklist. | **PASS**. A fila exibiu **Sincronizado**, com uma operação `COMPLETED`, checklist `761f6061-22d5-40e5-bce3-5645bfe77cd2`, 47 respostas e 14 caminhos distintos de foto, dez deles da base. A regressão SQL executou o recálculo na identidade do coordenador. |
| Reversão após upload | Em `HML-CAV-008`, enviar sete fotos e provocar uma falha na gravação do evento de OS com uma restrição temporária limitada à placa fictícia. A ação deve reverter as gravações e remover as sete fotos da tentativa. | **PASS**. O formulário confirmou a reversão. A consulta local encontrou zero checklists, OS, eventos, estados de item, históricos de estado, vínculos e objetos de Storage para a placa. A restrição temporária foi removida ao concluir a inspeção. |
| Nova inspeção válida | Finalizar duas operações distintas da mesma placa com uma pendência de cada item ainda aberta. | **PASS** em SQL. Dois checklists aceitos e três OS no total. O novo checklist preservou a inspeção e reutilizou as pendências em aberto. |

A recuperação do envio online mantém a tentativa congelada por usuário na aba do navegador até receber uma confirmação. Para repetir o cenário mobile em uma base recém-preparada, execute `playwright-fluxo-checklist-replay.js` com o coordenador fictício autenticado no app local. A fila offline usa o identificador persistido no IndexedDB.

### 2. Roteamento por item

- A inspeção de `HML-CAV-005` gerou a OS #19 para **Painel** e #20 para **Bancos**, ambas de Manutenção, e #18 para **Pneus**, de Borracharia. Cada OS ficou ligada à placa, ao checklist e ao item. A repetição da mesma tentativa manteve três OS e os mesmos caminhos das fotos.
- **Abastecimento passou.** Para reproduzir o destino, a regra de **Tanque - lado direito** no REG.047 foi explicitamente apontada para Abastecimento apenas no banco local. O Playwright finalizou a inspeção de `HML-CAV-007` com defeito **Vazamento de combustível**. O checklist `3cfc41c7-17a9-40b5-8b51-c734c546dc56` gravou 47 respostas, cinco fotos e uma OS, #32, com módulo Abastecimento e item de origem correto.

### 3. Tratativa, permissões e Linha de Vida

- A OS #18 passou por **Aberta → Em tratamento → Resolvida → Concluída** na sessão fictícia de Borracharia. A resolução exigiu solução e evidência. O link da evidência retornou HTTP 200 antes e depois da conclusão. O SQL confirmou três atualizações no histórico da OS, três na Linha de Vida e um anexo. A regressão confirmou autor e horário e recusou concluir uma OS aberta ou resolver sem anexo.
- A OS #19 foi tratada pelo gestor fictício de Manutenção. O SQL contou uma atualização no histórico da OS e uma na Linha de Vida. As políticas passaram nos dois cenários de gestão setorial e na visão transversal do setor Gestão, com seleção por placa. Os registros anteriores permaneceram na base.
- Em sessões Playwright independentes, cada gestor viu a própria OS na fila, no detalhe e no Registro de Vida. O link da OS do outro setor ficou ausente da fila, e a URL direta não mostrou o detalhe, o histórico ou o formulário de tratativa. Os eventos da outra OS não apareceram no Registro de Vida.
- Durante a revalidação, o upload de evidência foi aceito, mas o link ficou indisponível. A política de leitura do Storage consultava uma tabela sem grant para o usuário autenticado. A regra agora aplica a visibilidade da própria OS ao arquivo vinculado. A regressão SQL e o navegador confirmaram a leitura após a correção.

### 4. Sessão real e verificações técnicas

- A sessão real foi usada em modo somente leitura. A interface identificou perfil `admin` e exibiu 13 destinos de navegação. As filas de OS consultadas responderam e uma delas exibia uma OS. A Linha de Vida abriu com cinco entradas visíveis na consulta e o prontuário de um veículo relacionado abriu a partir da interface. A janela permaneceu autenticada. Os resultados foram registrados em agregado, sem dados pessoais.
- As sete verificações SQL passaram. Foram exercitados `test-finalizacao-checklist-atomica.sql`, `test-fluxo-checklist-os-offline.sql`, `test-roteamento-checklist-por-item.sql`, `test-fluxo-registro-vida-setor.sql` para os dois gestores, `test-fluxo-visao-transversal.sql` e `test-fluxo-tratativa-com-evidencia.sql`. Os scripts da rodada inicial continuam documentando as falhas originais.
- TypeScript, Vitest (88 testes), ESLint (zero erros, dois avisos anteriores), build Next.js e `git diff --check` passaram. O build exibiu o aviso de uso dinâmico de cookies emitido pelo dashboard preexistente e terminou com código zero.
- A falha preexistente da verificação automatizada da home mobile era uma expectativa sobre a forma literal da consulta antes do processamento em lotes. O teste agora verifica os lotes. O Playwright conseguiu partir da home para o novo checklist e concluir o fluxo emulado. O resultado mobile é de emulação Chromium em janela visível.

## Ensaio de atualização de uma base existente

28/11/2026. O ensaio usou uma segunda instância descartável, `tranziran-frota-upgrade-056`, com API, Auth e Storage em `127.0.0.1:56321`. O app anterior foi extraído do Git em `50c5f09` e executado na porta 4325. O novo app foi montado dos arquivos selecionados para o commit e executado na porta 4326. Os dois receberam e-mail sandbox e integrações externas desativadas. As contas, os veículos, as OS e as imagens eram fictícios.

### Dados de referência na 056

| Registro legado | Identificação | Evidência antes da atualização |
|---|---|---|
| Checklist com reprovações | `f4110000-0000-4000-8000-000000000001` | Placa HML-CAV-001, Painel, Bancos e Pneus, três PNGs no Storage |
| Checklist conforme | `f4110000-0000-4000-8000-000000000002` | Mesma placa, uma resposta e um PNG no Storage |
| OS #2 de Manutenção | `052e78a1-261d-4658-9561-53f5edc5d86b` | Aberta, continha Painel e Bancos no mesmo registro |
| OS #1 de Borracharia | `2399b6c3-16df-445a-b952-31767f0362cb` | Concluída pela RPC antiga, com histórico e solução legada |

O snapshot inicial contém dois checklists, quatro respostas, quatro fotos, dois registros de OS, três itens de OS, oito entradas de histórico e seis eventos na Linha de Vida. Os três perfis e os três vínculos setoriais foram registrados. Cada gestor via uma OS no banco 056, mas ambos conseguiam ler os seis eventos de OS na Linha de Vida. O coordenador via os dois checklists e as quatro fotos. A comparação desconsidera apenas os campos adicionados por 057 e 059.

As três migrations foram aplicadas em ordem com `supabase migration up --local` na instância do ensaio. A tabela de versões passou de 56 para 59 entradas. Os snapshots antes e depois tiveram o mesmo SHA-256, `df477445393ca3ec37e322289788801738bde5281259be8c381fcfa6494a72dd`. Os quatro PNGs foram baixados com as mesmas permissões e os mesmos bytes. A OS agrupada manteve dois itens, e a OS concluída manteve estado, solução e histórico anteriores. Depois da atualização, Manutenção viu uma OS e um evento, Borracharia viu uma OS e cinco eventos. O coordenador continuou lendo dois checklists e quatro fotos.

### Regressões após aplicar 057–059

| Verificação | Evidência da nova rodada |
|---|---|
| O app anterior e o novo abrem dados legados | O app anterior em 059 abriu as três fotos do checklist reprovado com HTTP 200. O novo abriu os quatro PNGs dos dois checklists com HTTP 200. Nas sessões distintas do app novo, Manutenção conferiu os dois defeitos na OS agrupada e Borracharia abriu a solução e o histórico da OS concluída na 056. Cada gestor teve a leitura do outro setor bloqueada na fila, por URL e no Registro de Vida. |
| Replay desktop online | O Playwright descartou a confirmação HTTP 200, recarregou a página e retomou o checklist `a1a9b33a-d6e2-446e-95f7-89148a46554e`. Persistiram uma inspeção, 47 respostas, 19 caminhos únicos no Storage e dez fotos-base. |
| Replay mobile online e roteamento por item | A emulação 390 × 844 recuperou o checklist `f1b4239b-7e3c-4055-93c7-ddb05579a597` após descartar HTTP 200 e recarregar. O banco registrou 47 respostas, sete caminhos de foto, três OS e três eventos de abertura. Painel e Bancos foram para Manutenção e Pneus para Borracharia. |
| Reenvio offline na emulação mobile | Em `HML-CAV-005`, o navegador perdeu a primeira resposta HTTP 200 no retorno da conexão. **Tentar novamente** recuperou o resultado e a fila mostrou **Sincronizado**. Persistiram uma inspeção `2b61b159-d18b-42eb-88a8-8beb081d13e0`, 47 respostas e 14 caminhos únicos de foto, dez deles da base. O banco confirmou `COMPLETED`. |
| Tratativa da OS nova | A OS `25d4bf0c-8e04-445b-85c8-a5f730a4b74e` percorreu **Aberta → Em tratamento → Resolvida → Concluída**. A interface exigiu evidência para resolver e a URL assinada retornou HTTP 200. O banco encontrou três atualizações com autor e horário, três eventos na Linha de Vida e um anexo. |
| Privilégios e compatibilidade | As sete regressões SQL passaram, incluindo Abastecimento mapeado em transação de teste, visão transversal, evidência obrigatória e recusa de acesso setorial. O início por RPC antiga funcionou em 059, e a conclusão sem evidência foi recusada. O teste foi revertido. A RPC de finalização atômica tem EXECUTE apenas para `service_role` entre os três papéis de API testados. |

O recorte da entrega passou em 24 testes Vitest, TypeScript, ESLint com zero erros e dois avisos preexistentes, build de 49/49 páginas e verificação do bundle do cliente com marcador exclusivo da chave administrativa. `git diff --check` e a conferência do índice passaram. Os testes Playwright foram em Chrome, com desktop e emulação mobile com toque. O iPhone físico permanece pendente.

### Catálogo real de Abastecimento

Consulta em transação somente leitura no projeto de homologação `checklist` (`tlupbjewuqkglockeunk`), com 56 migrations registradas. O módulo e o setor de Abastecimento estão ativos. A consulta retornou **zero regras para esse destino**, inclusive inativas. Entre os itens ativos das versões correntes pesquisados por tanque, combustível, abastecimento, diesel ou ARLA, não houve item sem destino. Os três candidatos constam do REG.047.

| Item | Destino atual | Decisão operacional pendente |
|---|---|---|
| Tanque - lado direito | Manutenção de cavalos | Definir se vazamento de combustível entra em Abastecimento e se dano do tanque e tampa/vedação permanecem em Manutenção. |
| Tanque - lado esquerdo | Manutenção de cavalos | Confirmar a mesma política para este lado ou definir uma exceção. |
| Tanque / sistema ARLA | Manutenção de cavalos | Definir o responsável por vazamento ou falha do sistema ARLA. |

As regras atuais de roteamento são por item. Transferir a regra inteira dos dois tanques envia todas as reprovações associadas para o novo destino. Separar vazamento de dano estrutural no mesmo item exige uma regra que considere o defeito. A alteração feita no ensaio da rodada anterior só demonstrou o caminho para Abastecimento.

### Sequência de publicação e critérios de interrupção

1. Confirmar o projeto e o deployment efetivamente em serviço, conferir 001–056 sem gaps no destino e comparar os arquivos 051–056 com o histórico de entrega antes de publicar. O Git desta branch tinha 001–050 no ancestral `50c5f09`. As migrations 051–056 já existiam no checkout local e na homologação remota, mas ficaram fora do recorte da entrega 057–059. O commit é incremental sobre uma base 056 instalada e não substitui a integração das outras mudanças já em homologação.
2. Preparar a imagem do app novo e guardar o ID do último deployment estável. Fazer uma janela com pausa de finalizações, sincronizações e tratativas. Contabilizar filas offline pendentes por equipe e combinar a retomada após o smoke.
3. Validar o último ponto recuperável no painel do Supabase, registrar o horário UTC e escolher o backup ou PITR que inclua o início da janela. Fazer o inventário separado de objetos dos buckets, com caminhos, tamanhos e checksums. Restaurar primeiro em um destino isolado e comparar migrações, Auth, RLS, IDs e contagens, abrir arquivos por URLs assinadas e medir o tempo e a perda potencial de dados. Os backups do banco contêm metadados do Storage. Os arquivos do Storage precisam de cópia e verificação próprias. [Backups do Supabase](https://supabase.com/docs/guides/platform/backups).
4. Depois de aprovado o ponto de restauração e com as escritas pausadas, aplicar 057, 058 e 059 em ordem. O app novo depende da coluna `ordens_trabalho.resolvida_em` de 059 e da RPC transacional de 057. A API 056 retornou SQLSTATE `42703` para a leitura dessa coluna. O deploy do app novo vem depois da atualização do banco.
5. Com o app novo ativo, conferir login, abertura das fotos e OS legadas, histórico por placa e isolamento entre setores. Validar um único checklist e suas fotos, OS e eventos antes e após a confirmação ou reenvio. Confirmar a exigência de evidência e as três transições de tratativa. Conferir erros de HTTP/RPC/Storage, eventos em duplicidade e fila offline. Liberar as escritas somente após o smoke combinado.

Interromper se houver projeto divergente, gaps de migrations, backup ou restauração não comprovados, perda de linhas ou objetos legados, exposição entre setores, duplicidade, erro na publicação da função ou etapa de evidência indisponível. O app antigo pode voltar pelo ID do deployment aprovado para oferecer leitura. A conclusão via UI antiga usa a RPC de quatro argumentos e não fornece evidência. Enquanto o banco estiver em 059, manter as escritas de checklist/tratativa suspensas em uma reversão de app até reintroduzir a versão compatível ou restaurar o banco 056. [Reversão de deployments no Vercel](https://vercel.com/docs/instant-rollback).

Para reverter o banco, preservar um snapshot do estado no momento do incidente e identificar as operações aceitas após a janela. Decidir com o responsável operacional como reconciliar ou reaplicar essas operações. Restaurar primeiro banco e objetos em ambiente separado e conferir a leitura e a segurança antes de trocar o destino ou restaurar o projeto autorizado. As migrations introduzem evidências e estados que não devem ser descartados por uma reversão improvisada de DDL.

O deployment estável da homologação consultado pelo Vercel CLI foi `dpl_GQ6thwxmRdtrY4w6MXmKwRjetA6K`, em estado **Ready**, com o alias `tranziran-frota-homologacao.vercel.app`. Seu ID é uma referência de reversão da homologação. A identificação da fonte efetivamente publicada segue necessária antes de empacotar a promoção.

O `pg_restore` direto da 056 encontrou um conflito anterior a esta entrega. As policies `eventos_vida_select`, `modulos_select` e `regras_roteamento_select` chamam `usuario_tem_modulo_id(uuid)`. Restaurar o SQL tornou a chamada ambígua com `usuario_tem_modulo_id(uuid,text)`, cujo segundo argumento tem valor padrão. A restauração assistida em outro banco local isolou essas três definições e recriou seus vínculos com a assinatura de um argumento. O snapshot restaurado ficou idêntico ao inicial. Isso confirma uma recuperação lógica local assistida. O backup/PITR e os objetos do projeto hospedado ainda precisam de restauração comprovada em destino autorizado.

### Resultado para publicação

**Bloqueado para produção.** A sequência 056 → 059 preservou os dados no ensaio local. A reversão do app isoladamente não restaura o procedimento antigo de conclusão. Permanecem a comprovação da restauração do destino real, a integração da entrega com a base do app efetivamente publicada e a validação em iPhone físico. O roteamento para Abastecimento permanece conforme o catálogo real até decisão sobre os três itens do REG.047. Push, merge, deploy e aplicação remota dependem de autorização explícita.
