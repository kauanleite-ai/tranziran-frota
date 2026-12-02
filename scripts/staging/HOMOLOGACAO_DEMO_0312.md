# Demonstração Tranziran Frota · 03/12/2026

Branch isolada **teste/carretas-059-final**, a partir de **0bc82a6e1ebabab907522b2fd4b0ced08047b8d9**. O [relatório anterior](HOMOLOGACAO_FINAL_CARRETAS.md) documenta o ensaio de 056 → 060, Carretas e o diagnóstico de recuperação. Esta rodada usa o Supabase descartável em 127.0.0.1:56321 e o ERP em [127.0.0.1:4329](http://127.0.0.1:4329/login), com e-mail sandbox e telemetria externa desativada.

## Situação real consultada em 02/12

A sessão autorizada no ERP de homologação encontrou as cinco placas na tela Veículos. A consulta somente leitura ao Supabase real confirmou todos os perfis, cinco veículos ativos e em estado **Aguardando avaliação**, zero checklists concluídos e zero OS em aberto nessas placas. No cadastro dos cavalos, as placas aparecem compactadas como SRT2F12 e SRV3C01.

| Ambiente | Versão observada |
|---|---|
| ERP operacional | Deployment Vercel **dpl_Fpk4RQwnJN4Sp1mYy24cNbkwsZPM**, Ready desde 14/11/2026. A inspeção anterior da fonte publicada identificou 50c5f09 como âncora Git e código adicional do checkout de publicação. |
| ERP de homologação hospedado | Deployment Vercel **dpl_GQ6thwxmRdtrY4w6MXmKwRjetA6K**, Ready desde 23/09/2026. |
| Supabase real compartilhado pelos aliases consultados | Projeto checklist, ref **tlupbjewuqkglockeunk**, última migration **056**. |
| Supabase isolado da demonstração | Migrations **001–062**. |

Os testes com as placas reais usaram somente cópias de seus dados de cadastro, com unidades, contas, motorista, fotos e ocorrências de teste. Uma base fictícia marcada como concluída permite demonstrar a inspeção operacional. Na operação real, o checklist inicial deve seguir o estado real do veículo. Nenhum defeito simulado foi enviado ao ERP hospedado.

## Regras de Gol e Fiorino

- **Borracharia** recebe pneus em uso e pneu do estepe. A observação pode identificar a posição. O formulário registra “Pneus em uso” e “Pneu do estepe” como itens próprios.
- **Manutenção de Leves** recebe todos os demais defeitos físicos dos dois templates, inclusive roda, parafuso, calota, roda e fixação do estepe e ferramentas. A fila exige acesso ao módulo e a leitura e a tratativa respeitam a RLS por setor.
- **Documentais**, sem OS de oficina, são Documentos, Licenças / Autorizações e CTF no Gol, CRLV e CNH na Fiorino, e Documento, Laudo de Vistoria e Permissão do Porto na carreta.
- **Condicionais** são Cama (Carro Batedor), Cones (Batedor) e Bandeirolas (Batedor). A fixture do Gol foi considerada de uso comum e os três foram respondidos como N/A. Quando aplicáveis, as reprovações têm destino Manutenção de Leves. As quatro fotos de identificação do REG.047 são evidências do veículo e não geram OS.

Todo item reprovável dos dois templates recebeu defeito e destino. Tanques e ARLA continuam em Manutenção de Cavalos. A migration 061 versiona catálogo, setor e módulo. A 062 concede leitura de três colunas de anexos, subordinada à RLS do evento pai. A Linha de Vida filtra pela placa antes de buscar eventos e abre a evidência com URL assinada usando a sessão do próprio perfil.

## Matriz da simulação completa

Esperadas, recebidas pelo perfil do setor e concluídas. As 170 OS da matriz correspondem a itens reprovados distintos. Foram enviadas 178 fotos de checklist, incluindo as quatro fotos de identificação de cada cavalo. Cada item NOK foi comparado por placa, ID do checklist, defeito, setor e caminho de foto. A auditoria verificou uma entrada na Linha de Vida e uma no histórico da OS por etapa de tratativa, com o mesmo autor, horário e evidência. Os perfis setoriais só retornaram as próprias ordens e eventos. O reenvio da mesma operação manteve as quantidades.

| Placa | Template | Setor | Esperadas | Recebidas | Concluídas |
|---|---|---|---:|---:|---:|
| SRT-2F12 | REG.047 | Manutenção de Cavalos | 29 | 29 | 29 |
| SRT-2F12 | REG.047 | Frota | 8 | 8 | 8 |
| SRT-2F12 | REG.047 | Rastreamento | 4 | 4 | 4 |
| SRT-2F12 | REG.047 | Borracharia | 1 | 1 | 1 |
| SRT-2F12 | REG.047 | Lavagem | 1 | 1 | 1 |
| SRV-3C01 | REG.047 | Manutenção de Cavalos | 29 | 29 | 29 |
| SRV-3C01 | REG.047 | Frota | 8 | 8 | 8 |
| SRV-3C01 | REG.047 | Rastreamento | 4 | 4 | 4 |
| SRV-3C01 | REG.047 | Borracharia | 1 | 1 | 1 |
| SRV-3C01 | REG.047 | Lavagem | 1 | 1 | 1 |
| BRQ-2C51 | REG.048 | Manutenção de Carretas | 32 | 32 | 32 |
| LMT-2I16 | REG.002 | Borracharia | 2 | 2 | 2 |
| LMT-2I16 | REG.002 | Manutenção de Leves | 24 | 24 | 24 |
| RJK-2D39 | REG.003 | Borracharia | 2 | 2 | 2 |
| RJK-2D39 | REG.003 | Manutenção de Leves | 24 | 24 | 24 |
| **Total** | | | **170** | **170** | **170** |

A matriz foi executada pela função transacional do ERP e, para tratamento, com sessões autenticadas individuais e fotos no Storage local. A saída de **ensaiar.mjs matriz** registra a associação item a item com os números das OS.

## Roteiro para apresentar

No computador da homologação descartável, execute a partir da raiz original, caso o servidor tenha sido encerrado:

```powershell
& ./.env.carretas-qa/scripts/staging/demo-0312/abrir.ps1
```

O script usa o Supabase local confirmado em 56321, inicia o ERP em 4329 e recompila se o build estiver ausente. Use **-Compilar** para refazer o build.

1. **BRQ-2C51**. Abra o [checklist da demonstração](http://127.0.0.1:4329/checklists/eb1eef60-8121-c32f-b509-b0d971f5fec6) como **qa-fluxo-coordenador@example.invalid**. Na [fila de Carretas](http://127.0.0.1:4329/manutencao-carretas/os), use **qa-carretas-gestor@example.invalid**. As OS 353, 354 e 355 ficaram abertas. Rebaixe a 353, eleve a 355, selecione duas e imprima em uma folha. Em seguida, confira as três ordens independentes com **qa-carretas-oficina@example.invalid**. As OS do ensaio anterior 348, 349 e 350 ficaram concluídas com evidência e aparecem na [Linha de Vida da BRQ-2C51](http://127.0.0.1:4329/registro-vida?placa=BRQ-2C51).
2. **LMT-2I16**. O [checklist de demonstração do Gol](http://127.0.0.1:4329/checklists/0c12d949-e53d-4b13-8316-3355b3f02044) deixou duas OS abertas, a 362 de pneu em uso em Borracharia e a 363 de roda em Manutenção de Leves. O [checklist completo](http://127.0.0.1:4329/checklists/b7d0da14-098b-981b-0cac-aecff431841e) também mostra pneu em uso (OS 211), pneu do estepe (210) e roda (231), todos com tratativa concluída. Entre em [Borracharia](http://127.0.0.1:4329/borracharia/os) com **qa-fluxo-borracharia@example.invalid** e em [Manutenção de Leves](http://127.0.0.1:4329/manutencao-leves/os) com **qa-demo-leves@example.invalid**. Na [Linha de Vida do Gol](http://127.0.0.1:4329/registro-vida?placa=LMT-2I16), cada conta abre as evidências autorizadas.

No ensaio de impressão da BRQ-2C51, o gestor mudou duas prioridades. A seleção saiu na ordem 350, 348 em uma folha. A seleção de todas saiu como 350, 349, 348. A oficina recebeu as três OS nessa mesma ordem e concluiu cada uma. A comparação antes e depois confirmou que a impressão preservou os registros das ordens e dos históricos.

Na sessão de oficina e de borracharia, o Playwright confirmou fila, isolamento inclusive por URL direta, autor e abertura HTTP 200 das evidências da Linha de Vida. O reenvio offline da Fiorino em Chromium mobile passou após perda da resposta HTTP 200, com um checklist confirmado, duas OS e sete fotos únicas.

| Reenvio após perda da resposta | Checklist recuperado | OS | Fotos únicas |
|---|---|---:|---:|
| Desktop, Fiorino, recarga e retomada | d38c6ed4-30ff-4344-bee7-0fe89ca6210e | 2 | 2 |
| Mobile, Gol em Chromium mobile, recarga e retomada | 0c12d949-e53d-4b13-8316-3355b3f02044 | 2 | 6 |
| Offline, Fiorino em Chromium mobile, reconexão e retentativa | d49f79e2-689b-41a7-b667-d38839679893 | 2 | 7 |

No desktop, o erro reproduzido era a recusa do marco de KM para o tipo legado Saída. A finalização usa a natureza operacional já calculada ao persistir novas inspeções com tipos legados de saída ou retorno. A evidência offline foi validada em emulação. O dispositivo físico continua pendente.

Os checklists concluídos tiveram somente fotos referenciadas e únicas por caminho. O inventário local também encontrou quatro imagens fictícias sem referência, de tentativas mobile interrompidas antes do envio. Não fazem parte da matriz nem da apresentação.

As verificações incluíram Vitest 90/90, TypeScript, build com 53 páginas, ESLint com dois avisos históricos, git diff --check, testes SQL de catálogo e leitura dos anexos e lint local do banco. O Playwright usou Edge Chromium desktop e emulação mobile.

## Publicação e recuperação

A demonstração está restrita ao loopback. Para publicar, primeiro comprovar backup e restauração em destino hospedado isolado, incluindo o download e a abertura de foto legada do Storage. A recuperação validada até agora é local e fictícia. O iPhone físico em HTTPS é uma pendência distinta da emulação. Tratar as credenciais encontradas nos dois backups .env do deployment antigo e verificar que o pacote futuro exclui esses arquivos.

Com a licença de publicação e os bloqueios resolvidos, confirmar o destino e as versões, pausar as escritas, aplicar 057–062 em ordem, publicar o app e conferir sessões, setores, roteamento dos quatro templates, fotos, Linha de Vida, reenvio e evidências. Em caso de regressão, manter as escritas pausadas. A reversão do app anterior pode oferecer leitura. A escrita de tratativas exige compatibilidade com a evidência no banco ou recuperação coordenada do estado anterior, que inclui a reconciliação de dados após o backup.
