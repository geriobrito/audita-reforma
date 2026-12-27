# Changelog

Todas as mudanças relevantes deste projeto serão documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e o projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

A seção "Para quem confere notas" abre cada versão e alimenta a página Novidades do site. Ela aceita só uma lista simples, com texto, **negrito** e `código`.

## [0.7.0] — 2026-12-27

### Para quem confere notas

- **Correção para emitente com CPF, como o produtor rural pessoa física:** a NF-e sem o grupo `IBSCBS` saía com divergência, e isso estava errado nas notas de 03/08 a 31/12/2026. A obrigação da pessoa física só começa em 01/01/2027. Agora a falta sai como não conferida, com o motivo e a fonte. Se você conferiu notas assim nas versões até a 0.6.0, confira de novo.
- **Emitente com CPF desde 01/01/2027:** a falta do grupo também sai como não conferida, porque o emitente pode ser nanoempreendedor, que é dispensado de emitir documento fiscal, e o XML não mostra isso.
- **Emitente com CNPJ:** a falta do grupo continua erro. Nas notas de 2026, a mensagem agora avisa que a pessoa física inscrita no CNPJ ainda não estava obrigada.
- **Confirmar informações que o XML não traz:** quando a conferência depende de um dado que falta na nota, como o regime do emitente ou se houve plataforma digital, o site mostra um painel com as perguntas, agrupadas por emitente. Você escolhe a que notas a resposta se aplica e pode desfazer quando quiser. Faz diferença principalmente na NFS-e com competência de outubro a dezembro de 2026.
- **O que a sua resposta muda:** só o que sairia como não conferido. Ela nunca retira um erro e pode revelar uma divergência. Se contradiz a nota, vale a nota, e sai um aviso. No detalhe e na impressão, aparece o selo "Confirmado por você". Sem resposta, ou com "Não sei", nada muda.
- **Suas respostas ficam só na página:** não são gravadas nem enviadas, e somem ao recarregar ou limpar o lote. Só saem na impressão e no arquivo CSV ou JSON que você baixar.
- **As mesmas respostas na linha de comando:** a CLI lê um arquivo, com a opção `--contexto`, e o relatório mostra "Confirmado pelo usuário".
- **Calculadora IBS/CBS:** a nova página "Calcular" simula o IBS e a CBS de uma operação sem precisar do XML. Informe a data, o regime, o `cClassTrib` e o valor, e veja a base, a alíquota, a redução, o valor de cada tributo e as fontes. É uma simulação: não substitui a nota, a apuração nem a calculadora oficial da Receita Federal.
- **O que a calculadora não calcula:** no Simples Nacional e no MEI, ela só explica o motivo, salvo para quem optou por IBS e CBS no regime regular, a partir de 2027. Janeiro e fevereiro de 2027 saem como estimativa. Código sem alíquota clara nas fontes oficiais sai sem valor.
- **Selo "COM AVISO" na lista:** a nota que só tem avisos mostra esse selo, e não mais "NÃO CONFERIDO", como já fazia o título "Nota com aviso". A situação, o filtro e as contagens não mudam: ela continua em "Não conferidas".
- **NFS-e de serviços financeiros, FGTS e intermediação de planos de saúde:** alíquota diferente de 0,1% de IBS ou de 0,9% de CBS agora é aviso, e não mais "não conferido", porque a lei aplica essas alíquotas também aos regimes específicos em 2026. Vale para os `cClassTrib` 010001, 010002 e 011003, como já era na NF-e com código sem alíquota padrão. Em nota de homologação, continua como não conferido.

### Mudanças incompatíveis

Só para quem roda a CLI em automação ou lê os relatórios em outro sistema. Nenhuma função exportada foi removida, nenhum campo ou coluna muda de lugar, e o `schemaVersion` do JSON continua 2.

- **O código de saída da CLI pode passar de `1` para `0`**: é o caso do lote em que a única divergência era a falta do grupo `IBSCBS` em NF-e de emitente com CPF. Era um erro indevido. A nota passa a sair com a situação `nao_conferido`.
- **NFS-e com alíquota diferente em `cClassTrib` de regime específico**: `kind` passa de `unchecked` a `warning` no JSON, e `natureza`, de `nao_conferido` a `aviso` no CSV. A situação da nota não muda.

### Adicionado

- **Núcleo**: `auditXml` aceita `confirmations` e `noteId`, com as respostas do usuário sobre o regime do emitente, a DeRE, a plataforma digital e o PIS e a Cofins. Elas só atuam no que sairia como não conferido e nunca retiram um erro. A resposta que contradiz a nota vira aviso, fora do impacto em reais. O resultado ganha `confirmations`, e o achado, `confirmedBy`, só quando há confirmação. `listContextQuestions` e `CONTEXT_QUESTIONS` trazem as perguntas de cada nota. Fontes e decisões em [docs/contexto-confirmado.md](docs/contexto-confirmado.md).
- **Site**: painel "Confirmar informações" entre o resumo e a lista, só quando há pergunta no lote, com "Desfazer" em cada resposta e "Desfazer todas". A nota atingida ganha o selo no detalhe e na impressão, uma etiqueta na lista e os campos de confirmação no CSV e no JSON exportados. Só as notas atingidas são conferidas de novo. As respostas ficam na memória da página, e os testes barram rede, gravação e endereço nessa tela.
- **CLI**: opção `--contexto <arquivo.json>`, com as respostas do usuário, e bloco "Confirmado pelo usuário" em cada nota atingida. O arquivo é conferido por inteiro antes das notas: se tiver erro, campo desconhecido, resposta duplicada, tamanho ou entradas acima do limite, ou nota fora do lote, a CLI termina com o código `2` e não gera relatório. Formato no README da CLI.
- **Relatórios**: com resposta, a nota ganha `confirmations` no JSON (`schemaVersion` continua 2), e o achado ou aviso que dependeu dela, `confirmedBy`. O CSV ganha, no fim, as colunas `contexto_confirmado` e `efeito_contexto`. Sem resposta, as três saídas são idênticas às de antes.
- **Núcleo**: `calculateIbsCbs` simula o IBS e a CBS de uma operação sem XML, com as alíquotas e as tabelas do auditor. O empate de meio centavo segue a Receita Federal só nessa conta.
- **Site**: página `#calculadora`, com busca local de `cClassTrib`, resultado com fontes clicáveis e cópia em texto simples. O lote aberto na conferência e os dados da simulação continuam na memória ao trocar de tela, e nada é gravado, enviado ou colocado no endereço.

### Corrigido

- **CR001**: a falta de `IBSCBS` em NF-e de emitente com CPF vai de `findings` (`severity: "error"`) para `notices`, com `kind` igual a `unchecked`. A nota que só tinha esse problema passa de `divergencias` a `nao_conferido`. Fontes: Decreto nº 12.955/2026, art. 115, § 3º, e Resolução CGIBS nº 6/2026, art. 617, IV, para 2026; Ato Conjunto RFB/CGIBS nº 6/2026 e Decreto nº 13.140/2026, desde 2027.

### Alterado

- **CR001**: em NF-e de 03/08 a 31/12/2026 de emitente com CNPJ, a mensagem, o "O que fazer" e a base legal da falta de `IBSCBS` ganham a ressalva da pessoa física. A gravidade não muda.
- **Links da base legal**: entram os Decretos nº 12.955 e nº 13.140, as Resoluções CGIBS nº 6 e nº 13 e o Ato Conjunto RFB/CGIBS nº 6, todos de 2026.
- **CR107**: com `cClassTrib` de regime específico, a alíquota diferente sai em `notices` com `kind` igual a `warning`, e a linha do CSV, com `natureza` igual a `aviso`. Em `taxes[].status`, o tributo conferido por inteiro passa a `"aviso"`. O código `NOT_CHECKED`, a situação da nota e as somas não mudam. A mensagem cita a LC 214/2025, art. 348, III, "b", e mantém a alíquota prevista e a informada.
- **Site**: o selo da lista segue o título do detalhe. No celular, "Contato" sai da barra e continua no rodapé.

## [0.6.0] — 2026-12-26

### Para quem confere notas

- **Rejeição prevista em linha própria:** quando a nota técnica ou o Anexo I da NFS-e prevê rejeição para o problema, o relatório mostra o código e a situação dela na data da nota: em produção, ainda não ativa, sem data localizada ou com fontes que se contradizem.
- **Prevista não é o mesmo que rejeitada:** sai a frase "Seria rejeitada hoje pela SEFAZ", porque a nota pode já estar autorizada. As rejeições do valor do imposto só aparecem quando ele também não fecha com a redução e o diferimento informados na nota.
- **Menos erro onde a fonte oficial não basta:** cinco situações passam de divergência a aviso. O relatório continua mostrando o que se esperava, o que veio na nota e o motivo de ser só aviso.
- **Nota de ajuste com o grupo de IBS e CBS:** só a NT 2025.002 o proíbe, e a rejeição ainda não está ativa. Sai a frase "Contraria a legislação".
- **Código fora de vigência:** vale para o CST e o `cClassTrib`. A tabela oficial traz as datas, mas não foi localizada regra de rejeição. Código ausente ou inexistente continua erro, na NF-e só nas datas do próximo item.
- **NF-e anterior a 01/01/2026 ou sem data de emissão válida:** as divergências de grupos, códigos, cálculo e totais passam a ser aviso, inclusive a falta do CST ou do `cClassTrib`. Segundo a NT 2025.002, em 2025 o preenchimento era facultativo e "sem valor jurídico para os novos tributos". As regras de ajuste de competência, estorno de crédito e crédito presumido da Zona Franca de Manaus só geram erro desde 02/02/2026, quando entraram em produção.
- **Totais que nenhuma regra compara com os itens:** `vBCIBSCBS` e `vCredPresCondSus`, na NF-e. Os outros totais continuam erro.
- **Total da NFS-e diferente do valor líquido:** é o campo `vTotNF`. Só o Anexo I da NFS-e prevê essa igualdade.
- **Aviso não soma no impacto em reais:** a diferença de uma nota de 2025 continua visível na nota, mas não entra na soma do lote.
- **Avisos separados do que não foi conferido:** aviso é algo na nota que contraria uma orientação ou não combina. Não conferido é falta de dado ou de fonte, sem dizer nada contra a nota. O site e a CLI mostram os dois em listas separadas.
- **Nota com aviso:** é o novo título da nota que só tem avisos, no lugar de "Nota não conferida". No cartão do IBS e da CBS, a situação passa a "Com aviso", no lugar de "Não conferido em parte". No resumo e no filtro, essas notas continuam em "Não conferidas".
- **Quem já conferiu com a 0.5.1:** a nota que só tinha um desses problemas deixa de contar como divergência e recebe o título "Nota com aviso", ou "Nota não conferida" se algo ficou sem conferir. O impacto em reais só muda em lote com NF-e anterior a 2026 ou sem data.
- **Simples com regime regular de IBS e CBS, em janeiro e fevereiro de 2027:** o aviso de nota sem o grupo `IBSCBS` agora cita o Comunicado Conjunto RFB/CGIBS de 23/12/2026. Ele só dispensa do destaque as empresas do Simples sem esse regime, o que indica que as demais já devem fazer o destaque.
- **Alíquota de janeiro e fevereiro de 2027:** o aviso agora diz que o comunicado orienta destacar 10,4% de CBS e 0,1% de IBS. A ferramenta continua sem comparar a alíquota nesses dois meses, porque ainda falta o ato da Receita Federal e do CGIBS.
- **Importação e combustíveis com tributação monofásica:** o aviso da falta do grupo, nesses dois meses, cita a discussão no STF e também o comunicado, que diz que o cronograma está mantido.
- **Continua aviso, não erro:** comunicado orienta, mas não cria obrigação. Por causa dele, a situação das notas não muda.
- **Fontes oficiais acompanhadas em dias úteis:** os robôs, que rodavam uma vez por semana, agora rodam de segunda a sexta. O da NF-e passa a acompanhar também as notas técnicas, os avisos e o cronograma oficiais, além das tabelas. O da NFS-e passa a acompanhar os trechos da LC 214/2025 usados na conferência de NBS e `cClassTrib`. Nenhuma regra muda sozinha: cada atualização é revisada antes.

### Mudanças incompatíveis

**Atenção, quem roda a CLI em automação.** Confira estes dois pontos antes de atualizar:

- **O código de saída pode passar de `1` para `0`**: é o caso do lote em que os únicos problemas são os cinco que viraram aviso, listados no resumo acima. Uma automação que só olha o código de saída deixa de acusar essas notas. Elas saem com a situação `nao_conferido`, com `severity` igual a `warning` no JSON e `natureza` igual a `aviso` no CSV.
- **O texto do relatório muda**: o bloco "Avisos — não conferido" vira dois, "Avisos" e "Não conferido", e as linhas não trazem mais `[NOT_CHECKED]`. Dentro da causa, a linha começa com "Aviso" ou "Não conferido". Entra a linha "Rejeição prevista" e sai a frase "Seria rejeitada hoje pela SEFAZ". Em automação, leia o JSON ou o CSV.

Os demais são para quem lê os relatórios em outro sistema ou usa os pacotes no próprio código. Nenhuma função exportada foi removida, nenhum campo ou coluna muda de lugar, e o `schemaVersion` do JSON continua 2.

- **`severity` não depende mais do código da regra**: `CR001` a `CR006`, `CR102`, `CR103` e `CR106` podem gerar `"error"` ou `"warning"`. Antes, só a `CR109` gerava `"warning"`. Filtre por `severity`, e não por `ruleCode`.
- **As somas de diferença só contam erro**: `ibsDifferenceCents`, `cbsDifferenceCents`, os valores absolutos, o `impact` das causas e `sumItemTaxDifferences()` deixam de fora o achado com `severity: "warning"`. Para somar os avisos à parte, passe `"warning"` no segundo parâmetro da função.
- **Frase "Seria rejeitada hoje pela SEFAZ"**: não está mais em `message`, assim como "O Anexo I da NFS-e prevê rejeição". Quem filtra por esses textos deve ler `rejection` no JSON ou `rejeicao` no CSV.
- **CSV com três colunas no fim**: `rejeicao`, `situacao_rejeicao` e `natureza` vêm depois de `causa`, que deixa de ser a última. As outras não mudam de lugar, e `tipo_registro` e `severidade` continuam com os mesmos valores.
- **`taxes[].status`**: novo valor `"aviso"`, para o tributo conferido por inteiro, sem erro e com aviso. Antes, ele saía como `"nao_conferido_parcial"` ou `"nao_conferido"`, e o que tinha erro e só avisos, como `"divergencia_parcial"`; agora sai como `"divergencia"`.

### Adicionado

- **JSON**: `rejection` em cada achado, com `code`, `rule`, `source`, `status` (`active`, `inactive`, `undated` ou `conflicting`) e `productionSince`, ou `null` quando nenhuma rejeição foi encontrada.
- **CSV**: `rejeicao` traz o código com a fonte, e `situacao_rejeicao` vale `ativa`, `ainda_nao_ativa`, `sem_data` ou `fontes_divergem`.
- **JSON e CSV**: `kind` em cada item de `notices` (`warning` ou `unchecked`) e coluna `natureza` (`divergencia`, `aviso` ou `nao_conferido`). O código `NOT_CHECKED` e a situação `nao_conferido` continuam.
- **CLI e site**: linha "Rejeição prevista", entre a mensagem e o "O que fazer".
- **`@audita-reforma/core`**: campo opcional `rejection` em `AuditFinding`, função `describeRejection()` e tipos `FindingRejection` e `RejectionStatus`. Campo opcional `kind` em `AuditNotice` (ausente vale `"unchecked"`), função `getNoticeKind()`, tipo `NoticeKind` e `warningNoticesCount` em cada nota do relatório em lote.

### Alterado

- **CR001**: `IBSCBS` em NF-e de ajuste emitida desde 04/12/2026 é aviso, com novo texto e novo "O que fazer".
- **CR002, CR003, CR102 e CR103**: código fora de vigência é aviso, com o motivo na mensagem.
- **CR006**: diferença em `vBCIBSCBS` e nos dois `vCredPresCondSus` é aviso, com novo texto e novo "O que fazer".
- **CR001 a CR006**: os achados que valem para qualquer data são aviso em NF-e anterior a 01/01/2026 (52 condições, entre elas a falta do CST ou do `cClassTrib`) ou a 02/02/2026 (8), e em nota sem data válida. O motivo vem no fim da mensagem; esperado, encontrado e diferença não mudam.
- **CR106**: diferença em `vTotNF` é aviso, com o motivo na mensagem. A diferença em `vIBSTot` continua erro.
- **CR101**: na falta do grupo, a rejeição E0855 aparece com a ressalva de que as fontes oficiais se contradizem, e a mensagem atribui aos comunicados do CGNFS-e a informação de que não há rejeição em 2026.
- **Situação do IBS e da CBS**: aviso impede "conforme", mas não conta como parte não conferida. Só código fora de vigência e NBS que não combina com o `cClassTrib` continuam assim, porque deixam em dúvida a redução.
- **Resumo do impacto**: a frase "notas com divergência também têm partes não conferidas" deixa de contar a nota que, além da divergência, só tem avisos.
- **Site**: a faixa da nota conta à parte divergências, avisos e partes não conferidas, e as páginas de regras e de perguntas explicam cada aviso.
- **Registro de regras**: gravidade por condição e por data, e decisões G1 a G8 em `docs/registro-de-regras.md`, com o roteiro para o referendo do STF.
- **CR001**: mudam o texto e o "O que fazer" do aviso de `IBSCBS` ausente no Simples com regime regular, e o texto do aviso de `cClassTrib` incompatível com o Simples, nas notas de 01/01 a 28/02/2027.
- **CR001 e CR007**: mudam o texto e o "O que fazer" dos avisos de importação e de tributação monofásica sem o grupo e do aviso de alíquota não conferida, nas notas de 01/01 a 28/02/2027. No aviso de item sem CFOP válido, muda só o texto.
- **`@audita-reforma/core`**: `splitLegalCitations()` liga o "Comunicado Conjunto RFB/CGIBS de 23/12/2026" à página do Ministério da Fazenda.
- **Documentação**: comunicado registrado em `docs/fontes-simples.md` e `docs/fontes-nfse.md`, e citado nos READMEs e na página de perguntas frequentes.
- **Robô da NF-e**: roda em dias úteis e acompanha também notas técnicas, informes, atos, avisos do Portal e o cronograma da Receita Federal. As mudanças ficam em issues únicas, com a falha de acesso em issue separada. Se a rede de uma máquina do GitHub não conectar aos sites oficiais, a leitura recomeça em outra, até três vezes, e a execução só fica verde com todas as fontes lidas. Detalhes no README de `packages/dados`.
- **Permissões do robô da NF-e**: a importação e os testes rodam sem permissão de escrita, e o pull request é aberto por um job separado.
- **Robô da NFS-e**: roda em dias úteis e acompanha os seis trechos da LC 214 da CR109 no Planalto, as normas que os alteraram, nos dados abertos do Senado, e o texto que declara o Anexo VIII preliminar. Alteração da lei fora da CR109 fica só no resumo da execução. A leitura usa até três máquinas, como no robô da NF-e.

### Corrigido

- **Exportação de lotes grandes mais rápida**: num lote com 200 mil ocorrências, o JSON sai em cerca de 30% menos tempo e o CSV, em 60% menos. Parte da lentidão entrou na 0.5.0, com o agrupamento por causa. O conteúdo dos arquivos não muda.

## [0.5.1] — 2026-12-25

### Para quem confere notas

- **NFS-e de saúde e de educação desportiva:** a ferramenta agora avisa quando a NBS não combina com o `cClassTrib`. O 200029 (saúde) só vale para as NBS do Anexo III da LC 214/2025, e o 200041 (educação desportiva), só para a 1.2205.12.00.
- **É aviso, não erro:** a nota mostra que os dois códigos não combinam, mas não qual deles está errado. A nota só com esse aviso sai como "não conferida" e não entra no impacto em reais. Vale para o regime regular, com competência de 2026.
- **Educação, insumos agropecuários, cultura e segurança da informação:** nos códigos 200028, 200038, 200039, 200043 e 200044, a lei não informa a NBS de parte dos serviços. Se a NBS da nota estiver fora da lista, a ferramenta diz que não dá para conferir o par.
- **Creche e serviço a pessoas em vulnerabilidade social:** com o 200029, as NBS 1.2201.11.00 e 1.2303.00.00 também saem como "não conferido". O Anexo III da lei não traz as duas, mas o Anexo VIII da NFS-e, uma tabela oficial preliminar, liga as duas a esse código.
- **O que continua fora:** a ferramenta não diz qual `cClassTrib` cada serviço deveria usar. Nenhuma fonte oficial com força de regra traz essa ligação. Nota sem NBS não recebe esse aviso.
- **Novo adiamento da emissão:** o Ato Conjunto RFB/CGIBS nº 27, de 22/12/2026, passou para 01/03/2027 o início do destaque na NFS-e de bens imateriais, condomínio e locações. Na falta do destaque, os avisos de bens imateriais e de locação de bens móveis já mostram a nova data.
- **Simples Nacional:** a nota de quem não optou pelo regime regular de IBS e CBS só é exigida com o destaque desde 01/03/2027. Na NF-e, a data já era essa. Mudou a base legal citada.
- **Simples com regime regular de IBS e CBS:** o adiamento não cita essas empresas. A NF-e delas sem o grupo `IBSCBS`, emitida em janeiro ou fevereiro de 2027, agora recebe um aviso, porque nenhum ato esclarece se o grupo já é exigido. Antes, a nota passava sem apontamento.
- **Quem já conferiu com a 0.5.0:** a situação só pode mudar na NFS-e com um desses sete `cClassTrib` e na NF-e do Simples com regime regular, no caso acima. Nenhum impacto em reais muda.

### Mudanças incompatíveis

Só para quem usa os pacotes no próprio código ou lê os relatórios em outro sistema. Nenhuma função exportada foi removida, e os códigos de saída da CLI não mudam.

- **`findings` pode trazer aviso**: o achado da `CR109` tem `severity` igual a `"warning"` e entra em `findingsCount`. Ter achado não significa mais ter divergência. Para contar só os erros, use `summary.errorCount` ou filtre por `severity`.
- **`classifyInvoiceStatus()`**: o segundo parâmetro deve somar os achados que são aviso (`summary.warningCount + summary.noticesCount`). Sem a soma, a nota que só tem a `CR109` sai como `ok`.
- **`RuleCode`** ganha `"CR109"`, e **`NfseNoticeGroup`**, usado em `AuditNotice.group`, ganha `"cNBS"`. Trate os valores novos em `switch` exaustivo.
- **`DataManifest`** ganha o campo obrigatório `legalExcerpts`. Só muda algo para quem monta esse objeto no próprio código.
- **Relatório CSV**: a linha `aviso` pode vir com `severidade` igual a `warning`. Antes, era sempre `info`. As colunas não mudam.
- **Relatório em texto da CLI**: o título do bloco de achados pode ser `Avisos (1)` ou `Divergências (1) e avisos (1)`. Para ler o resultado por programa, use o JSON ou o CSV.

### Adicionado

- **CR109** (NFS-e): `cClassTrib` 200029 exige NBS do Anexo III da LC 214/2025, e o 200041, a NBS 1.2205.12.00. É o primeiro achado com `severity: "warning"`. Não muda o código de saída da CLI.
- **Aviso `NOT_CHECKED`** no campo `cNBS`, para NBS fora de uma lista incompleta na lei e para o `cClassTrib` 200029 com a NBS 1.2201.11.00 ou 1.2303.00.00, em que as fontes oficiais divergem.
- **`@audita-reforma/dados`**: `NBS_LIST_ENTRIES`, `findNbsList()` e `isNbsInList()`, com as listas de NBS da LC 214/2025, e `legalExcerpts` no manifesto, com o endereço e o hash de cada trecho.
- **`@audita-reforma/core`**: `nbsCode` na leitura da NFS-e, `warningsCount` no relatório da nota e `buildCr109LegalBasis()`. `splitLegalCitations()` passa a ligar os Anexos II, III, IX, X e XI da LC 214/2025.

### Alterado

- **Achado que é aviso**: não conta como divergência na situação da nota, no resumo por tributo, na CLI nem no site. No CSV, sai com `tipo_registro` igual a `aviso` e `severidade` igual a `warning`. O JSON mantém o `schemaVersion` 2.
- **CR001**: falta de `IBSCBS` com `CRT` 1 ou 2 e `tpRegimeIBSCBS` 1, de 01/01 a 28/02/2027, gera aviso `NOT_CHECKED`. Os avisos da tributação monofásica, do `cClassTrib` e das datas em conflito não citam mais o adiamento do Simples para essas notas.
- **CR101**: nos códigos 99.02 e 99.04, o aviso cita 01/03/2027. No 99.01, que é residual, cita as duas datas: 01/03/2027 e 01/01/2027.
- **Base legal**: a CR001 e a CR101 citam o Ato Conjunto RFB/CGIBS nº 27/2026, com link para o arquivo oficial do CGIBS. `OFFICIAL_SOURCE_HOSTS` passa a incluir `www.cgibs.gov.br`.
- **Documentação**: calendário e proveniência atualizados em `docs/fontes-nfse.md` e `docs/fontes-simples.md`.

## [0.5.0] — 2026-12-25

### Para quem confere notas

- **Divergências agrupadas por causa:** um problema que atinge vários campos agora aparece uma vez só. A falta da redução de alíquota, por exemplo, podia gerar cinco divergências soltas no IBS e na CBS. Agora é uma causa, com os cinco campos dentro dela.
- **O que cada causa mostra:** o item da nota, a diferença em reais, quando ela entra na soma, e, em cada campo, o que se esperava, o que veio na nota, a base legal e o que fazer. Problemas sem relação conhecida ficam em causas separadas.
- **"A regra aceita", no CST e no cClassTrib:** esse rótulo substitui "Esperado". A tabela oficial diz quais códigos são aceitos, mas não qual é o certo para a sua operação.
- **O resultado das notas não muda:** as regras, os valores, a situação e o número de divergências são os mesmos da 0.4.1. Quem já conferiu com ela não precisa conferir de novo.
- **Planilha CSV:** ganha a coluna `causa`, no fim. Linhas da mesma nota com o mesmo número são um problema só.

### Mudanças incompatíveis

Só para quem lê os relatórios em outro sistema. Nenhuma função ou tipo exportado pelos pacotes foi removido ou alterado.

- **Relatório CSV**: ganha a coluna `causa`, no fim. As posições das outras não mudam, mas um sistema que exige número fixo de colunas precisa de ajuste.
- **Relatório em texto da CLI**: as divergências passam a vir agrupadas por causa, com outro recuo, e o rótulo "Esperado" vira "A regra aceita" em CST e cClassTrib. Para ler o resultado por programa, use o JSON ou o CSV. Os códigos de saída não mudam.

### Adicionado

- **Achados por causa** no site, na CLI, no JSON e no CSV. Só se juntam ocorrências do mesmo item (na NFS-e, da mesma nota) com relação registrada, e cada uma aparece uma única vez.
- **JSON do relatório**: `causes` em cada nota, com as posições dos achados e dos avisos e a parte da causa no impacto, e `expectedKind` em cada achado (`value` ou `criterion`). O `schemaVersion` continua 2.
- **`@audita-reforma/core`**: `groupByCause()`, `getExpectedKind()`, `describeFindingComparison()` e `describeCauseImpact()`, com os tipos `FindingCause`, `InvoiceCauses`, `ExpectedKind` e `FindingComparison`.
- **Registro único de regras**, interno: cada condição que gera erro ou aviso tem uma entrada com a fonte oficial, ou o motivo de não haver uma, e a vigência. Os testes conferem o registro contra o relatório. Nenhum achado, aviso ou texto mudou com ele. O passo a passo para incluir uma regra está em `docs/registro-de-regras.md`.

### Alterado

- **Detalhe da nota no site**: a lista de causas vem antes dos cartões de IBS e CBS. Os cartões mantêm a situação, os valores e os avisos próprios e apontam para a lista, sem repetir as divergências.

## [0.4.1] — 2026-12-24

### Para quem confere notas

- **Correção importante na tabela de cClassTrib:** a tabela oficial mudou em 23/12/2026 para a versão 1.80, com 182 códigos. Na versão 0.4.0 da ferramenta, uma nota correta com código novo podia receber o erro "não existe na tabela oficial" (`CR003`). Se isso aconteceu, confira a nota de novo.
- **Nove códigos novos:** `200057`, `200058`, `200059`, `410038`, `410039`, `510002`, `550030`, `550031` e `820010`. O `510002` é só da DUIMP, e continua sendo erro na NF-e.
- **Códigos do Renaval na NF-e:** `550024` e `550025` passam a ser aceitos na NF-e, como na tabela nova.
- **Atenção até 04/01/2027:** esse é o prazo oficial para a SEFAZ carregar a tabela nova. Até lá, ela pode recusar um código novo que aqui aparece como válido.
- **Alíquota de 2027 em nota de 2026 agora é aviso:** antes era erro. A lei fixa 0,1% de IBS e 0,9% de CBS para 2026, mas a Nota Técnica 2025.002 v1.62, de 24/12/2026, manda a SEFAZ aceitar até 28/02/2027 as alíquotas dos dois anos (IBS de 0,05% estadual e 0,05% municipal e CBS de 10,4%). Alíquota que não é de nenhum dos dois anos continua erro.
- **Janeiro e fevereiro de 2027:** a alíquota continua sem comparação, e o aviso passa a dizer que a SEFAZ aceita as dos dois anos.
- **CBS errada em nota de 01/03 a 31/12/2027 agora é erro:** antes era aviso. A tabela oficial de 24/12/2026 confirmou os 10,4% de 2027. O IBS de 2027 e a compra governamental continuam como aviso.
- **Tabelas oficiais da CBS e do redutor:** a ferramenta passa a trazer as planilhas de 24/12/2026, com a CBS de 10,4% e o redutor de compra governamental de 39,7% em 2027. São os mesmos percentuais que a conferência já usava.

### Alterado

- `packages/dados`: `CST` e `cClassTrib` do **IT 2025.002 v1.80** (18 CSTs, sem mudança de conteúdo, e 182 classificações tributárias). Mudam os `sourceId` das duas tabelas e a versão citada nas mensagens, nas ações e na base legal.
- `packages/dados`: o `200015` deixa de ser permitido na NFC-e (`documents.nfce`). A ferramenta não confere NFC-e, então isso só afeta quem usa o pacote.
- **`CR007`**: a alíquota de 2027 em nota emitida até 31/12/2026 sai de `findings` e vai para `notices` (`NOT_CHECKED`). A nota sem outro erro passa de `divergencias` a `nao_conferido`, e o código de saída da CLI, de `1` a `0`. Não alcança os códigos de tributação regular, em que a alíquota do item deve ser zero.
- **`CR007`**: a CBS divergente em nota de 01/03 a 31/12/2027 faz o caminho contrário, de `notices` para `findings`, porque a tabela oficial passou a trazer o número. Ficam como aviso a compra governamental, a nota de homologação e o que a NT dispensa.
- **NT 2025.002 v1.62** no lugar da v1.61 nas mensagens, na base legal e nos links.
- `packages/dados`: alíquotas da CBS do **IT 2026.002 v2.00**. A linha de 2027 passa de `rateBps: null` a `1040`, e `CbsRateEntry` ganha `legalBasis` e `sourceUpdatedAt`, colunas novas da planilha. Muda o `sourceId` da tabela.

### Adicionado

- `packages/dados`: tabela do redutor de compras governamentais da CBS (**IT 2026.005 v1.00**), com `GOV_PURCHASE_REDUCTION_ENTRIES` e `findGovPurchaseReduction()`. Traz 39,7% para 2027, igual à Resolução do Senado Federal nº 61/2026, que a regra continua usando. O manifesto passa a ter cinco tabelas, e `OfficialTableName` ganha `"pRedutor"`: trate o valor novo em `switch` exaustivo.

## [0.4.0] — 2026-12-24

### Para quem confere notas

- **NFS-e nacional:** o site e a linha de comando passam a conferir também a nota de serviço do padrão nacional, nos leiautes 1.01 e 1.02. Valem as notas de prestador do regime regular com competência até 31/12/2026.
- **O que é conferido na NFS-e:** falta do destaque desde 01/10/2026, CST e cClassTrib, reduções, alíquotas de 2026, valores de IBS e CBS, totais e base de cálculo. São oito regras, da `CR101` à `CR108`, com o que fazer e a base legal em cada caso.
- **NFS-e que sai como "Não conferida":** Simples Nacional, MEI, competência de 2027 em diante, compra governamental, imóvel, nota avulsa, emitida por decisão judicial, transcrita do sistema da prefeitura ou emitida pelo tomador. O aviso diz o motivo.
- **Falta do destaque na NFS-e, quando há dúvida, gera aviso, não erro:** é o caso de serviço que tem data própria ou pode ir na DeRE, de possível plataforma digital e de prestador sem CNPJ.
- **Base de cálculo da NFS-e:** só é conferida quando a nota traz ISS, PIS e COFINS sem dúvida e não tem dedução, repasse ou reembolso. Nos outros casos, a nota recebe aviso, e o imposto é recalculado sobre a base informada. Diferença de base não entra no impacto em reais, e o resumo avisa.
- **NFS-e em formato de prefeitura e DPS:** não são conferidas. A ferramenta explica o que o arquivo é.
- **Simples Nacional na NF-e:** a nota do optante passa a ser conferida pelo regime que ela declara. Em notas a partir de 01/03/2027, é erro faltar o grupo do Simples (`gTribSN`) quando o CST exige tributação. A empresa com opção ainda pendente recebe aviso, não erro.
- **Totais do Simples na NF-e:** em notas emitidas desde 14/12/2026, o total de IBS e CBS do Simples é comparado com a soma dos itens. Em nota anterior, ele fica não conferido.
- **Avisos do Simples na NF-e:** em notas a partir de 01/03/2027, geram aviso o grupo a mais, a falta do código de atividade (`cAtivSN`), a CBS cheia no excesso de sublimite e o cClassTrib que a tabela oficial marca como incompatível com o Simples. Combustíveis ficam fora desse último, porque a tabela e a Nota Técnica divergem.
- **O percentual do Simples não é conferido:** ele depende da receita dos últimos 12 meses, que a nota não traz. Por isso, a nota com `gTribSN` nunca sai como "OK": fica "Não conferida" ou, se houver erro em outro ponto, "Com divergências".
- **MEI com IBS e CBS na NF-e agora é aviso:** antes era erro. O MEI está dispensado de destacar, e só uma nota técnica pede para não informar, sem rejeição prevista. Nota de ajuste com IBS e CBS continua erro.
- **Base legal com link nos avisos da NFS-e:** a lei, o ato conjunto, o leiaute ou o comunicado que explica o aviso abre direto na página oficial. O aviso de competência de 2027 em diante não tem link, porque é um limite desta versão, e não uma regra.
- **Fontes da NFS-e acompanhadas toda semana:** um robô confere as páginas oficiais da NFS-e nacional e avisa o projeto quando sai versão nova ou muda uma data. Nenhuma regra muda sozinha: cada atualização é revisada antes.
- **Link do site:** a imagem e os textos que aparecem ao compartilhar passam a citar NF-e e NFS-e.

### Mudanças incompatíveis

Para quem usa os pacotes no próprio código ou lê os relatórios em outro sistema.

- **`AuditNotice.group` na NF-e** ganha `"cAtivSN"` e `"tpRegimeIBSCBS"`, nos avisos do Simples Nacional, e a NF-e passa a usar também `"vBC"` e `"cClassTrib"`. Trate os valores novos em `switch` exaustivo.
- **`AuditNotice.group` na NFS-e** ganha `versao`, `opSimpNac`, `dCompet`, `tpEmis`, `cStat`, `tpEmit`, `finNFSe`, `tpEnteGov`, `cTribNac`, `cClassTrib`, `vBC` e `indZFMALC`. Também precisam entrar no `switch`.
- **`RuleCode`** ganha `"CR101"` a `"CR108"`, e **`CoreErrorCode`**, `"XML_NOT_NFSE"`.
- **NF-e de MEI com `IBSCBS`, de erro para aviso**: o achado da `CR001` vira aviso `NOT_CHECKED`, e a nota passa de "Com divergências" para "Não conferida". O código de saída da CLI pode mudar.
- **Total `gTribSN` sem o grupo nos itens**: o aviso vira erro da `CR006` em notas emitidas desde 14/12/2026 (rejeição 1276).
- **`gTribSN` fora do esquema**: sem um campo obrigatório ou com valor inválido, o arquivo passa a erro de leitura, como já ocorre com `gIBSCBS`.
- **`ParsedIbsCbsTotals.uncheckedGroups`** deixa de trazer `"gTribSN"`. O total está em `simplesTaxes`.
- **CLI e site**: a NFS-e nacional, antes contada como erro (`XML_NOT_NFE`), passa a ser conferida. O código de saída da CLI para esse arquivo depende do resultado.
- **Relatório CSV**: ganha as colunas `tipo_documento` e `data_competencia`, no fim. As posições das outras não mudam.
- **`BatchInvoiceReport`** ganha os campos obrigatórios `documentType` e `competenceDate`. Só muda algo para quem monta esse objeto no próprio código.
- **Arquivo de outro documento**: muda o texto das mensagens, que agora citam a NFS-e do padrão nacional. Os códigos continuam.

### Adicionado

- **`auditXml()`** em `@audita-reforma/core`: confere NF-e ou NFS-e nacional, conforme a raiz do XML. `auditNfeXml()` continua só com NF-e. Há também `auditNfseXml()`, `parseNfseXml()` e `auditParsedNfse()`, com o erro `XML_NOT_NFSE` para arquivo que não é NFS-e nacional.
- **JSON do relatório**: `document.type` e `document.competenceDate`, com `schemaVersion` ainda 2.
- **Links da base legal da NFS-e**: Anexos I e VIII, NT 007, NT 009 e seu cronograma e comunicados do Comitê Gestor da NFS-e, no portal `www.gov.br/nfse`, além do Ato Conjunto nº 12/2026 e da LC 116/2003. As fontes estão em `docs/fontes-nfse.md`.
- **Link da LC 227/2026** na base legal da NF-e e da NFS-e.
- **Fixtures sintéticas de NFS-e** em `fixtures/nfse-*.xml`.
- **Campos do Simples Nacional na NF-e**: `simplesTaxes` no grupo do item e nos totais, `simplesActivityCode` no item, `movedAt` e `expectedDeliveryAt` no documento, com os tipos `ParsedSimplesTaxes`, `ParsedSimplesTaxSlice` e `ParsedSimplesTotals`.
- **Fixtures sintéticas do Simples Nacional** em `fixtures/nfe-simples-*.xml`. As fontes estão em `docs/fontes-simples.md`.
- **Prévia de compartilhamento do site**: imagem `/og.png` nova e descrições que citam NF-e e NFS-e nacional do regime regular.
- **Robô semanal das fontes da NFS-e**: compara o portal com `docs/fontes-nfse.md` e avisa por issue, com a falha de acesso em issue separada. Detalhes no README de `packages/dados`.

### Alterado

- **NF-e de MEI com `IBSCBS`**: de erro para aviso, desde 30/10/2026, a data em que o erro começava. A Resolução CGSN nº 140/2018 (art. 106, § 1º, V) dispensa o MEI de destacar IBS e CBS desde 01/01/2027, e dispensa não é proibição. A orientação de não informar o grupo está só na NT 2026.005 (item 2.3), sem rejeição. O conteúdo do grupo continua sem conferência. A NF-e de ajuste de MEI segue como erro, só pelo motivo do ajuste (NT 2025.002, regra UB12-05).
- **`gTribSN` nos avisos da NF-e**: sai da lista de grupos genéricos e ganha avisos próprios, conforme o regime declarado e a data.

### Corrigido

- **CBS no excesso de sublimite (`CRT` 2, sem regime regular)**, em notas desde 01/03/2027: a alíquota zero, que é a correta, recebia aviso, e a alíquota cheia passava sem nenhum. Agora é o contrário (NT 2026.005, item 2.3).
- **`gIBSCBS` em nota do Simples sem regime regular (`CRT` 1)**, desde 01/03/2027: a nota saía como conforme. Agora recebe erro pela falta de `gTribSN`, quando o CST exige tributação, e o conteúdo de `gIBSCBS` não é conferido nem entra no impacto em reais.

## [0.3.0] — 2026-12-22

### Para quem confere notas

- **Impacto em reais no resumo do lote:** o topo mostra quanto o IBS e a CBS destacados diferem do recalculado, com o total. Se houver nota não conferida ou divergência que não entra na soma, o resumo avisa que o número pode estar incompleto.
- **Detalhe da nota por tributo:** cada nota mostra um cartão para o IBS e outro para a CBS, com status, base, alíquota, valor destacado e recalculado. Se parte do tributo não foi conferida, o status diz isso.
- **O que fazer em cada caso:** cada divergência traz uma orientação prática de correção, e cada aviso diz o que conferir. Quando a resposta depende de algo fora da nota, o texto pede a confirmação.
- **Base legal com link:** a lei, a Nota Técnica, as tabelas oficiais e a Resolução do Senado citadas em cada divergência ou aviso abrem direto na fonte oficial. Quando não há endereço oficial estável, a citação continua como texto.
- **Resultado da nota em destaque:** o detalhe de cada nota começa dizendo se ela está conforme, com divergência ou não conferida.
- **Arquivo que não é NF-e:** o site e a CLI dizem o que o arquivo é, como NFC-e, CT-e, NFS-e ou cancelamento, e lembram que a conferência é só de NF-e modelo 55.
- **Alíquota errada em nota de 2026 agora é erro:** antes era só aviso. Valem 0,1% de IBS e 0,9% de CBS. Notas de homologação e as que a Nota Técnica dispensa continuam com aviso.
- **Nota com diferimento agora sai como "Não conferida":** as tabelas oficiais e a Nota Técnica não trazem o percentual de diferimento. O valor é recalculado com o percentual da nota, e o aviso pede a conferência dele.
- **Redução da base de cálculo agora gera aviso:** a nota sai como "Não conferida", porque o valor da redução depende da nota de aquisição do bem. O imposto é recalculado com a redução informada na nota.
- **Compra governamental em 2027 e 2028:** a alíquota passa a ser comparada conforme o comprador (União, Estado, Distrito Federal ou Município). Diferença gera aviso.
- **Redutor de compra governamental:** em 2028, a nota passa a avisar que o redutor não foi conferido, porque o percentual do ano ainda não foi publicado. Em 2027, o esperado segue 39,7%, e notas de fornecedor do Simples Nacional ou MEI fora do regime regular não recebem mais esse aviso.
- **CBS de 2027 continua como aviso:** a tabela oficial do Portal da NF-e ainda diz "aguarda legislação" para esse ano. A de 2028 segue sem alíquota publicada.
- **Devolução e nota complementar em 2027:** o aviso de alíquota da CBS não fala mais em rejeição, porque a regra da SEFAZ não se aplica a essas notas.
- **Link do site:** mostra uma imagem de prévia quando compartilhado no WhatsApp e em outros aplicativos.

### Mudanças incompatíveis

Para quem usa os pacotes no próprio código ou lê os relatórios em outro sistema.

- **Regra nova `CR007`**: `RuleCode` ganha `"CR007"`, e nota de 2026 com alíquota nominal divergente passa de `nao_conferido` a `divergencias`. Na CLI, o código de saída desse lote passa de `0` a `1`. O achado não traz valor em reais nem entra nas somas de diferença.
- **Aviso novo `pDif`**: `AuditNotice.group` ganha `"pDif"`, e nota com diferimento e contas corretas passa de `ok` a `nao_conferido`. O código de saída da CLI não muda. Trate o valor novo em `switch` exaustivo.
- **Aviso novo `gRedBC`**: `AuditNotice.group` ganha `"gRedBC"`, e nota com redução da base e contas corretas passa de `ok` a `nao_conferido`. O código de saída da CLI não muda. Trate o valor novo em `switch` exaustivo.
- **`AuditFinding` e `AuditNotice`** ganham o campo obrigatório `action`. Só muda algo para quem monta esses objetos no próprio código. Três orientações que estavam em `message` passam para ele: nota de ajuste ou de MEI com `IBSCBS`, alíquota de compra governamental e alíquota em nota que a NT dispensa da regra.
- **Relatório CSV**: ganha a coluna `o_que_fazer`, a última. As posições das outras não mudam.
- **Arquivo que não é NF-e modelo 55**: no formato texto da CLI, a linha `Erro [XML_NOT_NFE]: …` ou `Erro [XML_UNSUPPORTED_MODEL]: …` dá lugar a `Não conferido: …`, sem o código. No CSV e no JSON, muda o texto da mensagem, e os códigos continuam. O arquivo segue contado como erro, com código de saída `1`.
- **`ParsedIbsCbsDetails`** ganha o campo obrigatório `hasBaseReduction`, que distingue `gRedBC` vazio de ausente. Só muda algo para quem monta esse objeto no próprio código.
- **`@audita-reforma/cli`, formato texto**: as linhas `Diferença IBS (itens)` e `Diferença CBS (itens)` dão lugar ao bloco `Impacto das divergências`, no começo do resumo. CSV, JSON e códigos de saída não mudam.
- **`AuditResult` e `BatchInvoiceReport`** ganham o campo obrigatório `taxes`. Só muda algo para quem monta esses objetos no próprio código, por exemplo em testes. CSV, JSON e CLI não mudam.
- **`@audita-reforma/dados`**: o manifesto tem uma quarta tabela, e `OfficialTableName` ganha `"pCBS"`. Trate os valores novos em `switch` exaustivo.

### Adicionado

- **O que fazer** em cada achado e aviso: o núcleo gera o texto em `action`, e site, CLI, CSV (`o_que_fazer`) e JSON (`action`, com `schemaVersion` ainda 2) usam o mesmo. `ACTION_GUIDANCE` traz a orientação geral, mostrada uma vez por nota no site e uma vez no relatório de texto.
- **Links da base legal** no site, na fundamentação das divergências, nas mensagens dos avisos e na página de regras. `splitLegalCitations()`, em `@audita-reforma/core`, separa um texto em trechos e põe a URL nas citações com endereço conferido no Planalto, no Portal da NF-e ou no Senado (`OFFICIAL_SOURCE_HOSTS`). O texto, a CLI, o CSV e o JSON não mudam.
- **Reconhecimento de outros documentos** em `@audita-reforma/core`: NFC-e, CT-e, CT-e OS, MDF-e, NFCom, BP-e, GTV-e, NF3e, NFAg, NFGas, NF-e ABI e DC-e pelo modelo que o XML informa, e NFS-e, evento, inutilização, resumo e lote de envio pela estrutura. `isOtherDocumentError()` diz se o erro é desse tipo.
- **Impacto das divergências** (`describeBatchImpact` em `@audita-reforma/core`): IBS, CBS e total, líquido e absoluto, com as frases que o site e a CLI mostram no topo do resumo.
- **Resumo por tributo** em `@audita-reforma/core`: `taxes` traz, para o IBS e para a CBS, a situação e os valores somados dos itens. `AuditNotice` ganha `tax`, opcional, quando o aviso é de um tributo só. `getFindingScope()` e `getNoticeScope()` dizem que tributo cada achado ou aviso atinge.
- **Tabela oficial de alíquotas da CBS (IT 2026.002 v1.00)** em `@audita-reforma/dados`, com proveniência e hashes: `CBS_RATE_ENTRIES` e `findCbsRate()`. Ela traz 0,9% para 2026 e "aguarda legislação" para 2027, que entra sem número.
- **CR007** (`evaluateCr007` e `buildCr007LegalBasis`): alíquotas nominais comparadas com a LC 214/2025 e com a tabela oficial. `ParsedNfeDocumentMeta` ganha `environmentType` (`tpAmb`).
- **Compra governamental de 2027 e 2028**: alíquota por ente comprador, conforme os arts. 372 e 473 da LC 214/2025 e as regras UB18-20, UB37-20 e UB56-20 da NT 2025.002. Consórcio público e Comitê Gestor do IBS seguem não conferidos, porque a lei e a NT divergem.
- **Aviso de versão nova no robô semanal**: o Portal publica cada versão em outro endereço, que o robô não conhecia. Agora ele lê a listagem de arquivos vigentes e mantém uma única issue com o que falta importar, para todas as tabelas.
- **Tamanho e SHA-256 no aviso do robô**: a issue de versão nova traz os dois para cada arquivo, e links de IBS/CBS fora do domínio oficial aparecem nela e no PR do robô, sem serem abertos.
- **Prévia de compartilhamento do site**: imagem em `/og.png` (1200x630) e as meta tags `og:image` e `twitter:image`, com teste sobre o site gerado.

### Corrigido

- **Alíquota da CBS a partir de 2027**: o aviso citava a regra UB56-10 da NT 2025.002 e dizia que a SEFAZ poderia rejeitar devoluções, notas complementares e alguns créditos e débitos. A regra do período é a UB56-20, que dispensa esses casos.
- **Percentual de diferimento** ([#56](https://github.com/geriobrito/audita-reforma/issues/56)): o `pDif` era aceito como a nota declarava, e a nota saía como `ok`. Agora cada item com diferimento recebe um aviso `NOT_CHECKED`.
- **Redução da base de cálculo** ([#60](https://github.com/geriobrito/audita-reforma/issues/60)): o `gRedBC` era aceito como a nota declarava, e a nota saía como `ok`. Agora cada item com o grupo recebe um aviso `NOT_CHECKED`.
- **Redutor de compra governamental** ([#39](https://github.com/geriobrito/audita-reforma/issues/39)): de 2028 em diante faltava o aviso `NOT_CHECKED` de `pRedutor`. Fornecedor do Simples Nacional ou MEI fora do regime regular recebia aviso indevido em 2027 (LC 214/2025, art. 472, parágrafo único, III).
- **Fixtures de compra governamental da União**: traziam a alíquota dividida entre os entes, contra o art. 473 da LC 214/2025.

### Segurança

- **Downloads do robô de tabelas**: redirecionamento para fora do domínio oficial é recusado, o limite de tamanho vale durante o download e um link de outro site com o mesmo identificador não passa mais por arquivo oficial.

## [0.2.0] — 2026-12-22

### Para quem confere notas

- **Reduções, diferimento e devolução:** a redução passa a ser comparada com a tabela oficial, e o diferimento e a devolução passam a ser conferidos. Antes, valia o que a nota declarava.
- **Grupos de imposto:** é apontada a falta de um grupo que o CST e o cClassTrib exigem, e também o grupo que não deveria estar na nota.
- **Simples Nacional, MEI e notas de ajuste:** a falta de IBS e CBS deixa de ser erro quando a nota não precisa trazê-los (no Simples, até 28/02/2027). Notas de MEI e de ajuste que trazem esses campos passam a ser apontadas.
- **Janeiro e fevereiro de 2027:** a alíquota não é comparada, porque o adiamento da cobrança ainda depende do plenário do STF. A nota tributada sai como "Não conferida".
- **CBS de março a dezembro de 2027:** a alíquota é comparada com 10,4%, exceto em compra governamental. Diferença gera aviso, não erro.
- **Mais notas "Não conferida":** acontece quando ainda não há alíquota oficial para comparar.
- **Somas do lote:** nota repetida entra uma vez só, e o resumo mostra a diferença líquida e a absoluta.
- **Planilha CSV:** a fundamentação virou um código, com a legenda no fim do arquivo. Quem importa a planilha em outro sistema precisa ajustar.
- **Site:** visual novo, melhor no celular, com esta página de novidades, e a impressão agora inclui os detalhes abertos.

### Mudanças incompatíveis

Para quem usa os pacotes no próprio código ou lê os relatórios em outro sistema.

- **Relatório JSON**: passa a `schemaVersion: 2`. Cada achado traz `legalBasisId` no lugar de `legalBasis` e `legalBasisSummary`, e o texto fica uma única vez em `legalBases`. Busque a fundamentação em `legalBases[legalBasisId]`.
- **Relatório CSV**: a coluna `fundamentacao` traz o código, e a legenda vem no fim, em linhas com `tipo_registro` igual a `fundamentacao`. Há a coluna nova `repetida_de`, no fim, e os tipos de registro `nota_repetida` e `detalhes_omitidos`. Todo campo de texto vem entre aspas. Filtre as linhas por `tipo_registro` antes de somar ou contar.
- **`@audita-reforma/core`, regras**: `evaluateCr001`, `evaluateCr004` e `evaluateCr005` recebem `(item, document)`. Passe os dados do documento (`nfe.document`); nas duas últimas, eles substituem o redutor de compra governamental. `evaluateCr001` e `evaluateCr004` devolvem `{ findings, notices }` em vez da lista de achados, como a `evaluateCr005` já fazia.
- **`@audita-reforma/core`, avisos**: `AuditNotice.group` aceita também `"IBSCBS"`, `"gIBSCBS"`, `"gDevTrib"`, `"gEstornoCred"`, `"gTribCompraGov"`, `"naoReconhecido"`, `"dhEmi"`, `"pIBSUF"`, `"pIBSMun"`, `"pCBS"` e `"pRedutor"`. Trate os valores novos em `switch` exaustivo.
- **`@audita-reforma/core`, documento**: `accessKey`, `number`, `series` e `issuer.taxId` são `null` quando fora do formato oficial, e `issuedAt` é `null` quando `dhEmi` traz data que não existe no calendário.
- **`@audita-reforma/core`, relatório**: `BatchLimits`, `BatchInvoiceReport`, `BatchSummary` e `BatchAuditReport` têm campos novos obrigatórios; as somas do lote contam cada chave de acesso uma única vez; `escapeCsvCell` sempre põe aspas.
- **`@audita-reforma/core`, fundamentação**: `buildCr004LegalBasis` e `buildCr005LegalBasis` recebem os dados do achado e, sem argumento, devolvem tudo o que a regra pode citar.
- **`@audita-reforma/dados`**: `DataManifest` tem o campo novo obrigatório `legalActs`. Só afeta quem monta o manifesto à mão.

### Corrigido

- **`CR001`, falta do grupo de IBS/CBS**: deixa de ser erro quando o grupo não é exigido, conforme a finalidade, o regime e a data de emissão ([#31](https://github.com/geriobrito/audita-reforma/issues/31)):
  - a falta não é apontada em NF-e de ajuste (`finNFe=3`), de MEI (`CRT=4`), de optante pelo Simples Nacional emitida até 28/02/2027 e em qualquer NF-e emitida até 31/12/2025;
  - aviso `NOT_CHECKED` quando a exigência é incerta: regime normal entre 01/01 e 02/08/2026, nota complementar, devolução, retorno por recusa, item com `cProdANP`, entrada do exterior em 2026 e nota sem `CRT`, `finNFe` ou `dhEmi` válidos;
  - sem erro, com aviso, nas exceções da rejeição 1022 (falta de `gIBSCBS`).
- **`CR004` e `CR005`** deixam de aceitar como corretos a redução, o diferimento e a devolução declarados na nota ([#32](https://github.com/geriobrito/audita-reforma/issues/32)):
  - redução: `pRedAliq` é comparado com o previsto na tabela oficial para o `cClassTrib`, e o imposto é recalculado com a redução oficial; também são apontados `gRed` em `CST` que não admite redução e a falta dele quando o `CST` exige ou em compra governamental;
  - diferimento: são apontados `gDif` em `CST` que não o admite, a falta dele em `CST` que o exige e `vDif` diferente do recalculado em mais de R$ 0,01; o percentual (`pDif`) continua aceito como declarado, porque não consta das tabelas oficiais;
  - devolução: `gDevTrib` é apontado como erro em notas emitidas a partir de 03/08/2026 (IBS) e de 09/12/2026 (CBS), quando a NT 2025.002 passou a proibi-lo; antes disso, ou sem data de emissão válida, gera aviso `NOT_CHECKED`.
- Grupo obrigatório ausente, grupo indevido e grupo desconhecido deixam de passar em silêncio ([#33](https://github.com/geriobrito/audita-reforma/issues/33)):
  - **`CR001`**: os indicadores da tabela oficial decidem quais grupos o `CST` e o `cClassTrib` exigem ou proíbem (`gIBSCBS`, `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gCredPresIBSZFM`, `gTribRegular` e `gEstornoCred`); `gTribCompraGov` depende de a nota ser compra governamental. A falta de `gIBSCBSMono` só é erro em notas emitidas a partir de 01/03/2027, e `gEstornoCred` indevido em nota de perda em estoque é aviso até 21/03/2027;
  - **`CR003`**: é apontado o `cClassTrib` que a tabela oficial não permite na NF-e (rejeição 1025);
  - **`CR006`**: `IBSCBSTot` é exigido sempre que algum item tem `IBSCBS`, mesmo sem tributação (rejeição 1119); `gIBS` ou `gCBS` ausentes contam como zero na comparação com a soma dos itens; o estorno de crédito do total é comparado com os itens (rejeições 1176 e 1177);
  - tags fora do esquema oficial em `IBSCBS`, `gIBSCBS`, `gIBSUF`, `gIBSMun`, `gCBS` e `IBSCBSTot` geram aviso `NOT_CHECKED`;
  - data de emissão ausente, ilegível ou inexistente no calendário gera aviso, em vez de desligar a conferência de vigência;
  - alíquota nominal diferente da fixada na LC 214/2025 (arts. 343, 344 e 346) gera aviso.
- Exportação de lote grande, somas e fundamentação legal ([#34](https://github.com/geriobrito/audita-reforma/issues/34)):
  - **exportação**: JSON, CSV e texto são gerados em partes, sem a string única que estourava (`Invalid string length`) e fazia perder o relatório; no site, uma falha na exportação mostra mensagem e mantém o resultado na tela; na CLI, o arquivo de `--saida` só é substituído depois de tudo gravado;
  - **`CR005`**: `vIBS` é conferido contra `vIBSUF + vIBSMun` declarados, menos o crédito presumido dedutível, sem tolerância (rejeição 1150); o erro de uma parcela não se repete mais em `vIBS`;
  - **somas**: `cCredPres` desconhecido não faz mais a diferença de IBS sumir do total; nota com chave de acesso repetida no lote soma uma única vez e é sinalizada;
  - **CSV**: aspas em todo campo textual, para que vírgula ou tabulação não abram célula nova em outras configurações de planilha;
  - **conteúdo do XML**: modelo, `CST`, `cClassTrib`, `cCredPres`, chave, número, série e CNPJ/CPF fora do formato oficial não são mais repetidos no relatório, e o nome do emitente é limitado a 60 caracteres;
  - **fundamentação da `CR004` e da `CR005`**: a multa do art. 341-F, I só é citada em imposto declarado a menor, agora com o § 3º (multa de 50%); a descrição do art. 47, § 2º, I segue o texto da lei; saem os arts. 12, 14 e 15, que tratam do que a regra não confere; entram, conforme o achado, os arts. 343, 344, 346 e 348 (transição), 472 (compra governamental) e 171, 444 e 462 (crédito presumido deduzido). O art. 473 é citado só no aviso de alíquota não conferida.
- **`CR001`, grupo `IBSCBS` indevido**: passa a ser apontado na nota que não deve levá-lo ([#36](https://github.com/geriobrito/audita-reforma/issues/36)):
  - erro em NF-e de ajuste (`finNFe=3`) emitida a partir de 04/12/2026 e de MEI (`CRT=4`) emitida a partir de 30/10/2026, datas em que cada proibição foi publicada (NT 2025.002, regra UB12-05, e NT 2026.005, item 2.3);
  - aviso `NOT_CHECKED` antes dessas datas, sem data de emissão válida e, para o MEI, em devolução ou retorno por recusa, em que o grupo espelha a nota de fornecimento, ou quando a finalidade não está clara;
  - a mensagem diz que a nota contraria a legislação e informa a situação da rejeição: a 1307 (ajuste) ainda não está ativa em produção, e para o MEI não há rejeição específica;
  - é um único achado por item: o conteúdo do grupo e `IBSCBSTot` não são conferidos, porque os dois devem sair da nota.
- **Notas de janeiro e fevereiro de 2027** seguem o acordo nas ADIs 8.053 e 8.071, homologado em 21/12/2026, que adia a cobrança para 01/03/2027 e ainda depende de referendo do plenário do STF ([#43](https://github.com/geriobrito/audita-reforma/issues/43)):
  - a alíquota de IBS e CBS não é comparada, porque a do bimestre aguarda ato da Receita Federal e do CGIBS. A nota tributada recebe um único aviso, com texto provisório;
  - importação sem `IBSCBS` e monofásica sem `gIBSCBSMono` geram aviso, e não erro. A partir de 01/03/2027, são erro;
  - a fundamentação não cita a multa do art. 341-F nem as regras de transição de 2027 da LC 214/2025 (arts. 344, 347 e 472).
- Relatório exportado pelo site informa a versão certa do site (antes, sempre `0.1.0`).

### Alterado

- **Site com novo acabamento visual**, sem mudança nas regras, nos limites nem nos arquivos exportados:
  - barra de vidro fosco, abertura azul-marinho, botões em pílula e cartões arredondados; no celular, o menu vira uma barra de abas no rodapé da tela;
  - depois da conferência, a abertura encolhe, a área de envio vira a faixa "Conferir outro lote" e o resumo aparece logo no topo, com a proporção entre os resultados;
  - a chave de acesso fica sob o nome do arquivo, cada divergência tem o próprio bloco com esperado, encontrado, diferença e fundamentação, e, em telas estreitas, cada nota vira um cartão, sem rolagem lateral;
  - a impressão inclui os detalhes abertos, com a fundamentação legal;
  - o código `NOT_CHECKED` deixa de se repetir em cada linha e em cada aviso; a explicação dele continua no detalhe da nota e nas perguntas frequentes;
  - há versões sem animação e sem transparência para quem configura o sistema assim.
- As mensagens da `CR001` distinguem o que seria rejeitado hoje pela SEFAZ (rejeição 1022) do que contraria a legislação, mas ainda não é rejeitado em produção (rejeição 1115). A fundamentação passa a citar os Atos Conjuntos RFB/CGIBS nº 4 e nº 7/2026 e, para notas de 2026, o prazo de 60 dias do art. 348, § 3º, da LC 214/2025.
- **Algumas notas tributadas passam a sair como "Não conferida"**, e não "OK", mesmo sem divergência, porque não há alíquota oficial a comparar: as de janeiro e fevereiro de 2027, as de compra governamental a partir de 2027 e todas a partir de 2028. É um aviso por nota.
- **Notas de ajuste ou de MEI com `IBSCBS` deixam de sair como "OK"**: passam a "Com divergências" ou, nos casos de aviso, a "Não conferida".
- **Limite de 200.000 ocorrências (achados e avisos) detalhadas por lote.** O excedente continua nas somas e nos contadores, e a omissão é avisada em todos os formatos e no site.
- **`@audita-reforma/cli` e site**: o resumo mostra a diferença líquida e a absoluta, e quantas notas são repetidas. No formato texto, o rótulo `Soma diferenças` passa a `Diferença`.
- **`@audita-reforma/cli`**: o formato texto passa a mostrar a mensagem de cada divergência, já presente no CSV, no JSON e no site.

### Adicionado

- **Página Novidades no site**: mostra a seção "Para quem confere notas" de cada versão deste arquivo, lida na geração do site. Abre sem perder o lote que está na tela.
- **Alíquota da CBS de 2027** ([#43](https://github.com/geriobrito/audita-reforma/issues/43)): em notas emitidas de 01/03 a 31/12/2027, `pCBS` é comparado com 10,4%, que é a alíquota de referência de 10,5% (Resolução do Senado Federal nº 61/2026) menos 0,1 ponto percentual (LC 214/2025, art. 347). Em compra governamental, `pRedutor` é comparado com 39,7%. A diferença gera aviso, e não erro.
- **`@audita-reforma/dados`**: `findCbsReference` devolve a alíquota de referência e o redutor da CBS por data, e o manifesto traz em `legalActs` os atos transcritos do Diário Oficial, com publicação, endereço oficial e SHA-256.
- **`@audita-reforma/core`**: leitura de `finNFe`, `tpNFDebito`, `tpNFCredito`, `CRT`, `tpRegimeIBSCBS`, `CFOP` e `cProdANP`, com rejeição de tags duplicadas.
- **`@audita-reforma/core`**: `generateReportCsv` e `generateReportJson` geram o relatório em partes; `createBatchCollector` acumula o lote já com o limite de ocorrências; `createLegalBasisRegistry` dá código às fundamentações.
- **`@audita-reforma/core`**: leitura de `gEstornoCred` (no item e em `IBSCBSTot`), `gTribCompraGov`, `gMono` e `gTribSN` de `IBSCBSTot` e das tags fora do esquema oficial.

## [0.1.1] — 2026-12-21

### Para quem confere notas

- **Nada muda na conferência:** esta versão ajusta só a publicação do programa de linha de comando e registra as regras de uso do nome Audita Reforma.

### Alterado

- **`@audita-reforma/cli`**: normalização do caminho de `bin` em `package.json` (`dist/index.js`, sem prefixo `./`), eliminando o aviso de limpeza de `bin` no `npm publish`.

### Adicionado

- **`TRADEMARK.md`**: diretrizes de uso do nome **Audita Reforma**, domínio e identidade visual separadas da licença MIT do código-fonte.
- **Publicação OIDC**: workflow manual `.github/workflows/publish.yml` com Trusted Publishing (OIDC) e provenance automática no npm via environment `npm-release`, sem token de longa duração.

## [0.1.0] — 2026-12-21

Primeira release pública dos pacotes `@audita-reforma/dados`, `@audita-reforma/core` e `@audita-reforma/cli`, junto com o site de conferência 100% local no navegador (`@audita-reforma/web`), cobrindo **NF-e (modelo 55)**.

### Para quem confere notas

- **Primeira versão:** confere IBS e CBS de NF-e (modelo 55) com seis regras, da `CR001` à `CR006`, e cita a fundamentação legal de cada divergência.
- **Tabelas oficiais:** CST, cClassTrib e crédito presumido vêm das planilhas do Portal Nacional da NF-e, com versão e data de coleta.
- **Tudo no seu computador:** nenhum XML é enviado para servidor, nem no site nem no programa de linha de comando.
- **Lotes e relatórios:** até 5.000 arquivos por vez, com resultado em CSV ou JSON. Arquivo `.zip` precisa ser descompactado antes.
- **O que fica de fora aparece como aviso:** os grupos especiais ainda não recalculados são sinalizados e não contam como divergência.

### Adicionado

- **`@audita-reforma/dados`**:
  - Tabelas oficiais versionadas do Portal Nacional da NF-e com proveniência completa (URL oficial, versão, data de coleta, `sourceSha256` e `datasetSha256` canônico):
    - `CST` e `cClassTrib` — **IT 2025.002 v1.71** (18 CSTs e 173 classificações tributárias).
    - `cCredPres` — **IT 2025.002 v1.70** (13 códigos de crédito presumido).
  - Representação exata de percentuais em pontos-base inteiros (`bps`, sem ponto flutuante) e verificação de vigência em intervalo fechado `[start, end]` (`isValidAtDate`).
  - Importador reproduzível sem dependências externas e automação semanal via GitHub Actions para detecção de mudanças nas planilhas oficiais (proposta por PR, revisão humana obrigatória).

- **`@audita-reforma/core`**:
  - Parser XML 1.0 seguro e linear sem dependências externas, com bloqueio estrito de DTD/XXE/entidades externas e customizadas, limites explícitos em bytes UTF-8 (`5 MiB`), profundidade, nós e atributos, rejeição de tags relevantes duplicadas e suíte de fuzzing determinístico.
  - Extração estruturada de NF-e (modelo 55), incluindo `<emit>` (`issuer` opcional), `ide/gCompraGov/pRedutor`, `det/imposto/IBSCBS`, `gCredPresOper` e `total/IBSCBSTot`.
  - Aritmética exata com centavos inteiros e `BigInt` (zero float) e percentuais na escala inteira de 4 casas (`10^-4`), recalculando sempre `pAliqEfet`.
  - Regras de conferência **`CR001` a `CR006`** com testes próprios e fundamentação legal verificada na **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.61** e tabelas oficiais (com proveniência do XSD `PL_010i v1.03`):
    - `CR001`: ausência do grupo `IBSCBS` (ou `gIBSCBS` quando o CST exige tributação).
    - `CR002`: `CST` inexistente ou fora de vigência na data de emissão (`dhEmi`).
    - `CR003`: `cClassTrib` inexistente, incompatível com o `CST` ou fora de vigência em `dhEmi`.
    - `CR004`: divergência de alíquota efetiva (`pAliqEfet`) ou de `vCBS` acima de R$ 0,01.
    - `CR005`: divergência de alíquota efetiva ou de `vIBSUF`, `vIBSMun` ou `vIBS` acima de R$ 0,01 (com dedução de `vCredPres` quando `indDeduzCredPres = 1`).
    - `CR006`: divergência entre totalizadores presentes em `total/IBSCBSTot` e a soma exata dos itens.
  - Avisos `NOT_CHECKED` separados de divergências para grupos especiais ainda fora do recálculo automático (sem gerar falsos positivos).
  - API pública incluindo os construtores de fundamentação legal (`buildCr001LegalBasis` a `buildCr006LegalBasis`) e a camada compartilhada de relatório em lote e exportação CSV (`;` + BOM UTF-8 + RFC 4180 + proteção contra *CSV Formula Injection*) e JSON.

- **`@audita-reforma/cli`**:
  - Comando `audita-reforma conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>]`, com inferência de formato pela extensão de `--saida`.
  - Varredura recursiva determinística com limites de segurança (`5 MiB` por XML, `5.000` arquivos e `250 MiB` totais), recusa explícita de `.zip` (`ZIP_NOT_SUPPORTED`) e bloqueio de symlinks/junções fora da pasta informada (`SYMLINK_OUTSIDE_ROOT`).
  - Execução resiliente em lote (arquivo ruim gera linha `erro` sem interromper o restante), soma líquida de diferenças IBS/CBS em `BigInt` sem dupla contagem e códigos de saída `0`, `1` e `2`.

- **`@audita-reforma/web`**:
  - Interface web 100% local no navegador (`apps/web`, Vite + React + TypeScript, sem dependências externas de UI), com CSP rígida em produção (`connect-src 'none'`, sem inline scripts/styles e sem recursos externos).
  - Arrastar/soltar arquivos ou pastas, resumo do lote, filtros por status, detalhe expansível por nota, exportação local em CSV/JSON via `Blob`, identidade visual institucional em pt-BR, seções de conteúdo (`Regras`, `Privacidade`, `Sobre`, `FAQ`, `Contato`), favicon SVG local e folha de estilo de impressão.

- **Segurança e Engenharia**:
  - `SECURITY.md`, modelo de ameaças em `docs/seguranca.md`, hook local anti-segredo (`scripts/check-secrets.mjs`), CI em Node 20/22, CodeQL, Dependency Review, OpenSSF Scorecard, Dependabot (minor/patch) e verificação automatizada dos tarballs (`scripts/check-pack.test.mjs`).
