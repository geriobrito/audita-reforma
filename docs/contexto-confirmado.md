# Contexto confirmado pelo usuário: fontes, perguntas e decisões

Situação em 27/12/2026. Este documento define a confirmação de informações que o XML não traz.

| Parte | Situação |
|---|---|
| Correção do erro com CPF (seção 5) | Implementada, ainda sem versão publicada |
| Perguntas, alcance, conflito e trava no núcleo | Implementados, ainda sem versão publicada |
| Campos no JSON e no CSV, e opção `--contexto` na CLI | Implementados, ainda sem versão publicada |
| Painel "Confirmar informações" no site | Implementado, ainda sem versão publicada |

Sem resposta, os relatórios não mudam. No site, a resposta vem do painel (seção 3). Na CLI, do arquivo de `--contexto`.

Complementa [fontes-nfse.md](fontes-nfse.md), [fontes-simples.md](fontes-simples.md) e [registro-de-regras.md](registro-de-regras.md).

Palavras usadas aqui:

- **Confirmação:** resposta do usuário a uma das perguntas da seção 3.
- **Destravar:** passar de "não conferido" a conferido, por causa de uma confirmação.
- **Conflito:** a nota declara uma coisa, e o usuário confirma outra.

## 1. Conclusões

1. **Quatro das cinco perguntas têm fonte para a primeira versão:** Q1 (regime), Q2 (DeRE), Q3 (plataforma digital) e Q5 (PIS e Cofins).
2. **A Q4 (pessoa física contribuinte) não tem fonte para 2026** e ficou fora da primeira versão (E1). A obrigação de emitir documento só produz efeitos para a pessoa física em **01/01/2027**. Confirmar "é contribuinte" em uma nota de 2026 criaria um erro falso (seção 4).
3. **A mesma fonte mostrou um erro indevido na versão 0.6.0, já corrigido:** a CR001 acusava a falta do grupo `IBSCBS` em NF-e emitida com CPF de 03/08 a 31/12/2026 (seção 5).
4. **O efeito é quase todo na NFS-e** do regime regular com competência de 01/10 a 31/12/2026. O Audita ainda não confere NFS-e de 2027.
5. **Confirmação não apaga erro.** Ela só atua sobre o que hoje sai como não conferido.

## 2. Regras gerais

| Ponto | Regra |
|---|---|
| Sem resposta ou "Não sei" | Tudo continua como está |
| Conflito | Vale o XML. Sai um aviso, que não soma no impacto em reais |
| Erro existente | Nenhuma confirmação o retira |
| Várias dúvidas na mesma nota | Todas precisam de resposta. A primeira sem resposta mantém o "não conferido", com o motivo dela |
| Duas respostas diferentes para a mesma pergunta, na mesma nota | Nenhuma vale: a nota fica como se não houvesse resposta |
| Alcance da Q1 | Por emitente (CNPJ ou CPF) e período |
| Alcance de Q2, Q3 e Q5 | Por nota, com opção de desmarcar as que não se aplicam |
| Emitente sem CNPJ ou CPF válido | A Q1 passa a valer por nota |
| Saídas | Campos e colunas novas só existem quando há confirmação. Sem ela, texto, JSON e CSV ficam idênticos aos atuais |
| Privacidade | No site, só na memória da página: nada é gravado, enviado ou posto no endereço. Na CLI, o arquivo é lido só na máquina do usuário |

**Período da Q1:** mês inicial e final, dentro do mesmo ano. O regime muda no tempo: a opção pelo regime regular, por exemplo, é semestral (LC 123, art. 13, §§ 9º a 11). A tela sugere do primeiro ao último mês das notas daquele emitente no lote.

**Datas:** na NF-e vale a emissão (`dhEmi`); na NFS-e, a competência (`dCompet`). A Q1 por emitente não atinge nota sem essa data.

**Efeito de cada resposta na nota:**

| Efeito | Significado |
|---|---|
| Aplicada | Resolveu a dúvida da pergunta. Outra dúvida ainda pode impedir a conferência |
| Conflito | Contradiz a nota, que prevalece |
| Sem efeito | Não mudou a conferência da nota |

**Trava:** as regras só leem a resposta onde a nota sairia como não conferida. Além disso, o núcleo confere cada nota com e sem as respostas. Se algum erro sumisse, valeria o resultado sem elas.

## 3. Perguntas

O texto abaixo é o que aparece na tela. `N` é a quantidade de notas atingidas.

### Q1. Regime do emitente

> **Qual era o regime deste emitente no período?**
>
> - Regime regular (fora do Simples Nacional)
> - Simples Nacional, com IBS e CBS pagos no DAS
> - Simples Nacional, com IBS e CBS no regime regular
> - Simples Nacional, acima do sublimite
> - MEI
> - Não sei

**Quando aparece**

- **Em destaque:** NF-e com `CRT` ausente ou inválido, ou NFS-e com `opSimpNac` ausente ou inválido.
- **Recolhida e opcional:** nos demais casos, só para achar conflito.

**O que destrava**

| Resposta | NF-e sem `CRT` válido | NFS-e sem `opSimpNac` válido |
|---|---|---|
| Regime regular | A falta do grupo segue as regras do `CRT` 3 (CR001) | A nota inteira passa a ser conferida (CR101 a CR109) |
| Simples no DAS | Grupo dispensado até 28/02/2027 e exigido desde 01/03/2027 | Nada |
| Simples com regime regular | Grupo dispensado até 31/12/2026, não conferido em janeiro e fevereiro de 2027 e exigido desde 01/03/2027 | Nada |
| Acima do sublimite | Igual ao Simples no DAS | Nada |
| MEI | Grupo dispensado | Nada |

- **Só com uma lacuna:** na NF-e, a resposta serve quando o `CRT` é o único dado que falta. Se também faltar a data ou a finalidade, a nota continua não conferida.
- **Só a falta do grupo `IBSCBS`:** se o grupo veio na nota, a resposta não muda a conferência dele.
- **`tpRegimeIBSCBS` sem `CRT`:** se o campo não combina com a resposta, a nota continua não conferida.
- **Emitente com CPF:** vale também a seção 4.
- **NFS-e do Simples e do MEI:** a lei não aplica as alíquotas de 2026 ao Simples (LC 214, art. 348, III, "c"). Para o MEI, não há fonte de como destacar IBS e CBS por nota.

**Conflito**

| A nota declara | Resposta em conflito |
|---|---|
| `CRT` 1, sem `tpRegimeIBSCBS` | Regime regular; acima do sublimite; MEI; e, desde 01/01/2027, Simples com regime regular |
| `CRT` 2, sem `tpRegimeIBSCBS` | Regime regular; Simples no DAS; MEI; e, desde 01/01/2027, Simples com regime regular |
| `CRT` 1 ou 2, com `tpRegimeIBSCBS` 1 | Regime regular; Simples no DAS; MEI |
| `CRT` 3, sem `tpRegimeIBSCBS` | Simples, em qualquer das três formas; MEI |
| `CRT` 3, com `tpRegimeIBSCBS` 2, 3 ou 4 | Só MEI: a opção pelo Simples está pendente |
| `CRT` 4 | Qualquer outra |
| `opSimpNac` 1 | Simples, em qualquer das três formas; MEI |
| `opSimpNac` 2 | Qualquer outra |
| `opSimpNac` 3 | Regime regular; MEI. As três formas do Simples não se distinguem na NFS-e em produção |

- **Antes de 01/01/2027**, a opção do Simples pelo regime regular ainda não produz efeito. A falta de `tpRegimeIBSCBS` não é conflito.
- **`CRT` e `tpRegimeIBSCBS` que não combinam entre si** não geram conflito com a resposta: a nota já sai com aviso próprio.
- **NFS-e com `cStat` 107** é de MEI, mesmo sem `opSimpNac` válido, e segue a linha do `opSimpNac` 2.
- **`CRT` 1 ou 2 com `tpRegimeIBSCBS` 1** não conflita com "acima do sublimite", porque as duas condições podem coexistir.

**Fontes:** Ato Conjunto nº 4/2026, art. 1º, I, III e § 1º (redação do Ato nº 27/2026); LC 214, arts. 343, 346 e 348, III, "c"; NT 2026.005 v1.01, itens 2.1 e 2.3; Anexo I da NFS-e (`opSimpNac`).

### Q2. Serviço registrado na DeRE

> **Nestas N notas, o serviço é de regime específico registrado na DeRE?**
>
> A DeRE é a declaração usada para serviços financeiros, planos de saúde, funerários e de saúde animal, e loterias e apostas.
>
> - Não. O serviço não é de nenhum desses regimes
> - É só intermediação de consórcio, seguro, resseguro, previdência complementar, capitalização ou plano de saúde, ou assessoria de investimento ou consultoria de valores mobiliários
> - É atendimento prestado como correspondente registrado no Banco Central
> - Sim, a operação é registrada na DeRE
> - Não sei

Ajuda da segunda e da terceira opção: "Marque só se o emitente não faz outras operações que vão para a DeRE. A administradora de benefícios registra a intermediação na DeRE."

**Quando aparece:** falta o destaque em serviço do item 15 ou dos subitens 4.22, 4.23, 5.09, 19.01 e 25.03 da LC 116. Nos subitens 10.01, 10.02, 10.04 e 10.05, ela vem depois da Q3, se a resposta for que não houve plataforma digital.

**Por que os quatro subitens do item 10:** eles juntam à intermediação comum a de câmbio, seguros, cartões, planos de saúde e previdência (10.01), a de títulos e valores mobiliários (10.02), a de leasing e factoring (10.04) e a de bolsas de mercadorias e futuros (10.05). Esses serviços podem ser de regime específico (Decreto nº 12.955/2026, art. 269). Só a resposta da Q3 criaria erro falso, por exemplo, na nota de um corretor de seguros anterior a 14/12/2026.

| Resposta | Efeito | Desde |
|---|---|---|
| Não é de nenhum desses regimes | Falta do destaque conferida (CR101) | 01/10/2026 |
| Só intermediação, assessoria ou consultoria | Falta do destaque conferida (CR101) | 14/12/2026 |
| Correspondente bancário | Falta do destaque conferida (CR101) | 14/12/2026 |
| Registrada na DeRE | Continua não conferida | – |

- **Por que 14/12/2026:** a lista dos casos em que a NFS-e é obrigatória nesses regimes está no art. 26 do Ato Conjunto nº 12/2026, que vigora desde essa publicação (art. 208). Antes dela, continua não conferido.
- **Quem também faz operação da DeRE** registra tudo nela (art. 26, § 1º). Por isso a ajuda da pergunta.

**Fontes:** Ato Conjunto nº 12/2026, arts. 26, 161, 163 e 208; Decreto nº 12.955/2026, arts. 269 a 271, 330, 340 e 345 a 347; Ato Conjunto nº 4/2026, art. 1º, III, "d"; lista de serviços da LC 116/2003, item 10.

### Q3. Plataforma digital

> **Nestas N notas, houve plataforma digital na operação?**
>
> Plataforma digital é quem intermedeia a venda pela internet, ou por outro meio não presencial, e controla a cobrança, o pagamento, os termos e condições ou a entrega. Não conta quem só fornece acesso à internet, processa o pagamento com autorização do Banco Central, faz publicidade, ou busca e compara fornecedores sem cobrar com base nas vendas.
>
> - Não houve plataforma digital
> - Houve plataforma digital, ou o emitente é a plataforma
> - Não sei

**Quando aparece:** falta o destaque, e o serviço é do item 10 da LC 116 ou a nota informa um intermediário.

| Resposta | Efeito |
|---|---|
| Não houve | Falta do destaque conferida (CR101) desde 01/10/2026. Nos subitens 10.01, 10.02, 10.04 e 10.05, falta ainda a Q2 |
| Houve, ou o emitente é a plataforma | Continua não conferida |

**Por que "houve" não basta para dispensar:** a data de 01/03/2027 vale para os serviços da própria plataforma e para os que ela intermedeia "nas hipóteses previstas nos §§ 12 a 14" do art. 22 da LC 214, como quando ela emite a nota no lugar do fornecedor. O XML não mostra se é esse o caso.

**Fontes:** LC 214, art. 22, §§ 1º, 2º e 12 a 14; Ato Conjunto nº 4/2026, art. 1º, III, "a" (redação do Ato nº 7/2026) e "d".

### Q4. Pessoa física contribuinte

**Fora da primeira versão (decisão E1).** Ela foi aprovada na D1, mas o estudo da seção 4 mostrou que, em 2026, nenhuma resposta torna o destaque exigível. Volta à pauta quando o Audita conferir NFS-e de 2027.

### Q5. PIS e Cofins

> **Nestas N notas, o que vale para o PIS e a Cofins da operação?**
>
> A lei tira da base do IBS e da CBS o PIS e a Cofins devidos na operação, e não os retidos.
>
> - Não há PIS nem Cofins devidos nesta operação
> - Os valores que estão na nota são os devidos, e não os retidos
> - Há PIS ou Cofins devidos, mas o valor certo não está na nota
> - Não sei

**Quando aparece:** a base não foi conferida porque o PIS e a Cofins estão ausentes, retidos ou ambíguos.

| Situação da nota | "Não há" | "São os devidos" |
|---|---|---|
| Grupo `piscofins` ausente | **Confere a base**, sem excluir valor | Continua não conferida |
| CST indefinido (*), sem valores | **Confere a base**, sem excluir valor | Continua não conferida |
| CST indefinido (*), com um só dos valores | Conflito | Continua não conferida |
| CST indefinido (*), com os dois valores | Conflito | **Confere a base** com os valores da nota |
| CST 01, 02 ou 03, com os dois valores, retenção informada ou sem dizer se há | Conflito | **Confere a base** com os valores da nota |
| CST 01, 02 ou 03, sem um dos valores ou sem os dois | Conflito | Continua não conferida |
| CST 04, 06, 07, 08 ou 09, com valores | Conflito | Conflito |

(*) Ausente, 00, 05, de 49 em diante ou inválido: não diz se o PIS e a Cofins são devidos na operação.

- **"Conflito" aqui mantém a base não conferida** e acrescenta o aviso. A nota já se contradiz ou contradiz a resposta.
- **CST 03 sem retenção, com os dois valores:** hoje a base não é conferida, e a nota segue a linha dos CST 01, 02 e 03 com retenção.
- **Valor zero** conta como valor ausente.
- **O que passa a ser conferido** é a base de cálculo (CR108). O ISS sem valor e os ajustes da base continuam sem conferência, com qualquer resposta.

**Fontes:** LC 214, art. 12, § 2º, V; NT 007 da NFS-e (`vPis` e `vCofins` são os valores devidos na operação, e houve notas com os retidos no lugar); Anexo I da NFS-e, regra E1530.

### Textos do resultado

| Onde | Texto |
|---|---|
| Selo | Confirmado por você |
| Achado destravado | Conferido com base na sua confirmação: "(resposta)". |
| Conflito na Q1 | A nota declara (regime da nota), mas você confirmou (resposta) para este emitente. A conferência seguiu a nota. Verifique qual está certo. |
| Conflito na Q5 | A nota informa (dado da nota), mas você confirmou "(resposta)". A base continua não conferida. Verifique qual está certo. |
| CLI | Confirmado pelo usuário |

Se o achado depende de mais de uma resposta, o texto é: Conferido com base nas suas confirmações: "(resposta)"; "(resposta)". Na NFS-e, o aviso de conflito leva também a citação da fonte. O selo é do site.

O relatório nunca diz "verificado" nem "comprovado": a confirmação é de quem usa.

### Painel do site

O painel "Confirmar informações" fica entre o resumo e a lista de notas, e só existe quando há pergunta no lote.

| Ponto | Como funciona |
|---|---|
| Agrupamento | Por emitente, com a quantidade e a lista das notas de cada pergunta |
| Marcação inicial | Nenhuma resposta vem marcada. Na Q2, Q3 e Q5, as notas vêm marcadas e podem ser desmarcadas |
| Período da Q1 | Vem sugerido e pode ser encurtado. Os meses que ficam de fora continuam com a pergunta |
| Quando a resposta vale | Só depois do botão "Aplicar a N notas" |
| Não sei | Não muda nada e não aparece na nota, na impressão nem nos arquivos exportados |
| Desfazer | Uma resposta por vez ou todas. Sem respostas, volta o relatório original, sem nova conferência |
| Q1 com o regime já declarado na nota (D5) | Fica em um bloco opcional, recolhido. Só serve para achar conflito |
| Onde a resposta aparece | Na lista ("confirmado por você"), no detalhe da nota e na impressão, com o selo, e nos arquivos CSV e JSON |

- **Uma resposta pode abrir outra pergunta**, quando a dúvida seguinte só aparece depois da primeira.
- **Só as notas atingidas são lidas de novo.** Se o arquivo mudou ou saiu do lugar depois da conferência, a nota fica com o resultado sem as respostas, e o painel avisa.
- **As respostas somem** ao recarregar a página, limpar o lote ou conferir outros arquivos.

### Relatórios

| Saída | O que entra quando a nota tem resposta |
|---|---|
| Site | Selo "Confirmado por você" no detalhe da nota e na impressão, com a pergunta, a resposta e o efeito |
| CLI | Bloco "Confirmado pelo usuário", com a pergunta, a resposta e o efeito |
| JSON | `confirmations` na nota: pergunta, resposta, alcance, origem `user` e efeito. `confirmedBy` no achado ou aviso que dependeu da resposta. `schemaVersion` continua 2 |
| CSV | Colunas `contexto_confirmado` e `efeito_contexto`, no fim, em todas as linhas da nota |

### Arquivo de contexto da CLI

O formato, os limites e os motivos de recusa estão no [README da CLI](../packages/cli/README.md#contexto-confirmado). Duas regras são mais rígidas que as da seção 2, porque o arquivo é escrito à mão e pode ter engano:

- **Respostas duplicadas** para a mesma pergunta e a mesma nota, ou para o mesmo emitente e mês, fazem a CLI recusar o arquivo, mesmo que sejam iguais.
- **Nota citada que não está no lote** também faz a CLI recusar o arquivo.

## 4. Pessoa física: resultado do estudo (D8)

**A pergunta era:** a dúvida da pessoa física acaba, sem pergunta, desde 14/12/2026?

**Resposta: em 2026 ela acaba, mas no sentido contrário ao que o plano supunha.** O plano partiu do art. 203, II, do Ato Conjunto nº 12/2026, que estende a emissão aos não contribuintes. O mesmo artigo, porém, manda observar as datas e as dispensas de ato específico, e as normas abaixo adiam e dispensam.

| Norma | O que diz | Efeito |
|---|---|---|
| Decreto nº 12.955/2026, art. 115, § 3º, incluído pelo Decreto nº 13.075/2026 | A obrigação de emitir documento produz efeitos desde **01/01/2027** para a pessoa física contribuinte ou responsável e para o produtor rural pessoa física | CBS |
| Decreto nº 12.955/2026, art. 619, II, "f" e "g" | A inscrição e a emissão do nanoempreendedor e do transportador autônomo produzem efeitos desde **01/01/2027** | CBS |
| Resolução CGIBS nº 6/2026, art. 617, IV, na redação da Resolução nº 13/2026 | Para as pessoas físicas do art. 105, e para produtor rural, nanoempreendedor e transportador autônomo (art. 115, VI, "a" a "c"), os efeitos começam em **01/01/2027** | IBS |
| Ato Conjunto nº 6/2026, arts. 2º e 3º | Dispensa o nanoempreendedor de CNPJ e de documento fiscal **até 31/12/2028**, salvo opção pelo regime regular | IBS e CBS |
| Decreto nº 13.140/2026, art. 1º | Mantém a dispensa do nanoempreendedor. Para o IBS, desde 01/01/2029 e com manifestação favorável do CGIBS | IBS e CBS |
| Ato Conjunto nº 8/2026, art. 2º | Dispensa o produtor rural pessoa física e o transportador autônomo não contribuintes **só do CNPJ**, de 01/01/2027 a 31/12/2028 | IBS e CBS |

### Situação por período

| Emitente com CPF | Até 31/12/2026 | Desde 01/01/2027 |
|---|---|---|
| Contribuinte | Não obrigado | Obrigado |
| Produtor rural ou transportador autônomo não contribuinte | Não obrigado | Obrigado, salvo dispensa própria, como a do Ato Conjunto nº 12/2026, art. 13, na NF-e |
| Nanoempreendedor, sem opção pelo regime regular | Não obrigado | Dispensado até 31/12/2028 |

**Consequências:**

- **Em 2026, a pergunta não muda nada:** com CPF, nenhuma resposta torna o destaque exigível.
- **Desde 2027, a pergunta volta a fazer sentido**, porque só o nanoempreendedor está dispensado. Ela fica para quando o Audita conferir NFS-e de 2027.
- **O motivo mostrado hoje está incompleto.** A NFS-e com CPF sai como não conferida porque a pessoa "pode ser nanoempreendedora". O motivo certo, em 2026, é a data.

### Pontos de atenção

- **Resolução nº 13:** o inciso IV cita as pessoas físicas pelo art. 105, que trata do cadastro. A leitura de que o adiamento alcança também a emissão se apoia no restante do inciso, que cita o art. 115, e no texto expresso do Decreto para a CBS. NF-e e NFS-e levam os dois tributos no mesmo grupo.
- **Ato Conjunto nº 4/2026:** é posterior ao Decreto nº 13.075 e não separa a pessoa física. Ele fixa as datas do art. 112 dos regulamentos, e a exceção está nos próprios regulamentos.
- **CNPJ de pessoa física:** os regulamentos preveem a inscrição da pessoa física no CNPJ. Se ela já emitir com CNPJ em 2026, o XML não mostra que é pessoa física.
- **Emitente sem CNPJ nem CPF válido:** continua não conferido. Não dá para saber quem é.

## 5. Erro indevido na versão 0.6.0

**Corrigido na CR001 da NF-e**, conforme as decisões E2 a E5. A correção ainda não foi publicada. Os detalhes estão em [registro-de-regras.md](registro-de-regras.md#e3-a-e5-emitente-pessoa-física).

- **O que acontecia:** a CR001 não olhava se o emitente tinha CPF. NF-e de regime regular sem `IBSCBS`, emitida com CPF de 03/08 a 31/12/2026, saía com divergência e com o texto "Contraria a legislação".
- **Por que era indevido:** a obrigação da pessoa física só produz efeitos em 01/01/2027 (seção 4).
- **Caso típico:** o produtor rural pessoa física, que pode emitir NF-e com CPF.
- **Como foi verificado:** com a fixture sintética `nfe-cr001-sem-ibscbs.xml`, trocando em memória o CNPJ do emitente por um CPF fictício e a data de emissão:

| Emissão | Com CNPJ | Com CPF, na 0.6.0 | Com CPF, corrigido |
|---|---|---|---|
| 02/08/2026 | Não conferido | Não conferido | Não conferido |
| 03/08/2026 | Erro | **Erro indevido** | Não conferido |
| 04/12/2026 | Erro | **Erro indevido** | Não conferido |
| 31/12/2026 | Erro | **Erro indevido** | Não conferido |
| 01/01/2027 | Erro | Erro, sem considerar a dispensa do nanoempreendedor | Não conferido |

- **NFS-e:** não há erro indevido com CPF. Ela já sai como não conferida. O motivo da data (E3) e a ressalva da pessoa física com CNPJ (E5) ainda não foram levados à CR101.

## 6. Decisões do mantenedor

Aprovadas em 27/12/2026.

| # | Decisão |
|---|---|
| D1 | A primeira versão começa com Q1 a Q5. |
| D2 | O XML prevalece, e o conflito vira aviso. |
| D3 | Confirmação nunca apaga erro existente. Só atua sobre não conferido. |
| D4 | Q1 e Q4 valem por emitente e período. Q2, Q3 e Q5, por nota, com opção de desmarcar. |
| D5 | A Q1 é oferecida mesmo quando a nota declara o regime, recolhida e opcional, só para achar conflito. |
| D6 | Campos e colunas novas só aparecem com contexto. Sem contexto, as saídas ficam idênticas às da main. |
| D7 | O art. 26 do Ato Conjunto nº 12/2026 vale na Q2 só desde 14/12/2026. |
| D8 | Estudar, neste documento, se a dúvida da pessoa física acaba sem pergunta desde 14/12/2026. **Feito na seção 4.** |

### Decisões que vieram da D8

Aprovadas em 27/12/2026, como recomendadas.

| # | Decisão | Situação |
|---|---|---|
| E1 | A Q4 sai da primeira versão. Em 2026, a resposta "é contribuinte" criaria erro falso. | Aplicada: o núcleo só tem Q1, Q2, Q3 e Q5 |
| E2 | O erro da seção 5 é corrigido em PR próprio, antes do núcleo do contexto e da próxima versão. | Feito |
| E3 | Com CPF até 31/12/2026, a falta do grupo sai como não conferida, com o motivo da data. | Aplicada na NF-e. Na NFS-e, falta trocar o motivo |
| E4 | NF-e com CPF desde 01/01/2027 sai como não conferida, porque o emitente pode ser nanoempreendedor dispensado, até existir a pergunta. | Aplicada |
| E5 | No erro de 2026 com CNPJ, a mensagem avisa que a pessoa física inscrita no CNPJ ainda não estava obrigada. | Aplicada na NF-e. Falta na NFS-e |

## 7. O que fica fora

| Assunto | Motivo |
|---|---|
| Zona Franca e áreas de livre comércio | A NF-e já traz os campos: falta regra, não contexto. A NFS-e em produção não tem o campo |
| Valores do Simples Nacional | Dependem da receita de 12 meses: é entrada de dados, não confirmação |
| Compra governamental, imóveis, diferimento e crédito presumido | Falta regra no Audita |
| Dedução, repasse, reembolso e redução de base | Dependem de documentos |
| ISS sem valor | Não foi localizada fonte para o ISS fixo |
| Alíquotas de 2027, base do Simples com regime regular e NBS de lista parcial | Falta fonte |
| Digitar valores ou guardar respostas | Primeira versão só com confirmações, sem gravação |

## 8. Fontes e proveniência

Coleta em 27/12/2026. Os arquivos não foram incluídos no repositório.

### Arquivos em PDF

Base: `https://www.cgibs.gov.br/upload/arquivos/`.

| Documento | Publicação | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| Resolução CGIBS nº 6/2026 (regulamento do IBS) | 30/04/2026 | `202604/30084927-res-cgibs-n-6-30-abr-2026-regulamenta-o-ibs.pdf` | 2.896.452 | `9ed7032ef9c25bbee51bdb5e90f60e1ad01a2bf56cb41a28221c3db7f61d419a` |
| Resolução CGIBS nº 13/2026 | 22/07/2026 (arquivo) | `202607/22121010-resolucao-cgibs-n-13-de-22-de-julho-de-2026.pdf` | 481.153 | `527f5b01b2c8effd984c0334ab1c3068d3926f4f77f90d023211758ee67f7222` |
| Ato Conjunto nº 4/2026 | 31/07/2026 | `202607/31091735-20260730-16h30-ato-conjunto-rfb-cgibs-na-c2-ba-4-260731-090909.pdf` | 867.240 | `4a76f0afbf30655716d7488314f736dd17188c0ac7955720eb9ebf17cd771c0e` |
| Ato Conjunto nº 6/2026 | 28/08/2026 | `202608/28193542-ade-rfb-cgibs-n-6-28-8-2026-com-paragrafo-unico-assinado.pdf` | 875.017 | `ecb129d646f2b6170e5174d17dec0902f8901fc7afecd10b70bcb2e289ac652b` |
| Ato Conjunto nº 7/2026 | 13/11/2026 | `202611/13061456-ato-conjunto-7-rfb-cgibs-alteracao-ato-4.pdf` | 360.573 | `6a8c6a2605435333685af3112744eb78b6cd50e3afc10a8005db2699b72484b6` |
| Ato Conjunto nº 8/2026 | 18/11/2026 (arquivo) | `202611/18223257-ato-conjunto-n-8-2026-dispensa-cnpj-pf-2028-e-tac-assinado-1.pdf` | 230.113 | `71f3a95ecc774e23eb571239cd1a7b0e854b1ac24f8a98c24f0ab97d7fbb6f9c` |
| Ato Conjunto nº 12/2026 | 14/12/2026 | `202612/14071000-ato-conjunto-rfb-cgibs-12-09-12-dou-958751507-0-1.pdf` | 1.636.608 | `8592ea31275d4a19d4a4f16a07b7fa21374081c7a800a58c370106f75e433d59` |
| Ato Conjunto nº 27/2026 | 23/12/2026 | `202612/23212123-ato-conjunto-rfb-cgibs-27pdf-261223-212048.pdf` | 369.704 | `5f6c71e0ef0fc5740e5d5e34fc5feb6bdc30a0e47eb2ec138d6fc37e0aac38ea` |

A [NT 007 v1.0 da NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-007-se-cgnfse-v1-0.pdf) tem 377.947 bytes e SHA-256 `24e46b39fcf73d40b8241147b2c0607159893fd5934f16f63f3103343972cf05`.

O arquivo do Ato Conjunto nº 6 está assinado, mas traz a palavra "MINUTA" no cabeçalho. A página de atos conjuntos do CGIBS o apresenta como o Ato Conjunto nº 6, publicado em 28/08/2026. A publicação no Diário Oficial não foi conferida. O Decreto nº 13.140 traz dispensa igual para a CBS.

### Leis e decretos no Planalto

Estas páginas mudam a cada acesso, por um script de segurança. Por isso o hash é do **texto do dispositivo**, e não do arquivo. Ele foi igual em duas coletas.

**Como refazer:** decodificar a página, retirar os blocos `script` e `style`, trocar cada marcação HTML por um espaço, converter as entidades, reduzir espaços seguidos a um só e calcular o SHA-256 em UTF-8. O trecho vai de "Art. N" até antes do artigo de número seguinte, sem espaços nas pontas, com as redações antigas e os títulos que aparecerem no trecho.

[LC 214/2025](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm), consolidada:

| Artigo | Assunto | Caracteres | SHA-256 |
|---|---|---|---|
| 12 | Base de cálculo | 3.613 | `9eba2ea2f39fb7b7215cb79c13d842a3eacbc906770146ed127406101d24ae74` |
| 21 | Contribuinte | 1.358 | `083a683148d87e71d24642d9e126ea4da5f669bf3cac6d7a40c8d4f8ef1dfec5` |
| 22 | Plataforma digital | 8.252 | `515b7ed71ed5215af6f71b8361712649f9720145acf23668b416becb6be810e8` |
| 26 | Não contribuintes | 11.071 | `5d38ed97a4df76df88045c66bf279b04ed57331872b67fdd6264555cca4ee4d8` |
| 60 | Documento fiscal | 1.752 | `6a20f121ed3c02b86505a8a8bfd7910a202da812c35bec0a697e1bcf3f0aceeb` |
| 343 | IBS em 2026 | 615 | `96b167819b780384ed2a3c17e536003c05d72e6a0f45024159c35a20d7348215` |
| 346 | CBS em 2026 | 177 | `01d77ac997887e6b81d0f64d893e33722fd3671c7870e5f58f607afabb6a2cd0` |
| 348 | Regras de 2026 | 2.385 | `ce1ee68fa22e2896d9b2db4c40960f015f301bcd5009b58f99237c7eb32f7d53` |

[Decreto nº 12.955/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm), regulamento da CBS, consolidado:

| Artigo | Assunto | Caracteres | SHA-256 |
|---|---|---|---|
| 25 | Não contribuintes | 10.162 | `9a3aa737079f5fa3b8646d849433c498ce22f0e6cdf186df9e543b9388f4d443` |
| 105 | Cadastro | 3.634 | `75886d5861196e18040aa0472f331db7157bcbef3756bac83d16260121b325a9` |
| 112 | Emissão de documento fiscal | 1.844 | `49e7d75b0f90db8ea153a8c25d9e5b4ed966584c49a676e17edc16689d9aafce` |
| 115 | Quem emite e desde quando | 2.936 | `0da94f697ab1900ef7f6c73e477b0367c891727dd3a14923d026392dd4f9916e` |
| 269 | Serviços financeiros | 3.065 | `ca463a414232e00d883c88e090d04befe536fde70331e505d0be82bd8e86647d` |
| 270 | Fornecedores de serviços financeiros | 4.746 | `8c68c4213659bffb799cec73bddd7ba5aecd87d0f544cd609fd570f026769c19` |
| 271 | Tarifas e comissões bancárias | 1.108 | `edb46f6ec3f4c97c9dcc8f1d5554673f9bc49920e5a9d6dc1650c9db0f3ac1ad` |
| 330 | Planos de saúde | 884 | `31faaa5d59afba73a0025c8bbf13175074fb47e756fddad5cb72d41e0af439d1` |
| 340 | Intermediação de planos de saúde | 818 | `7f85554ea5ac31d20c11fc4ef1d3fde73bc68f00e809cfb729bccd6e95421d22` |
| 345 | Planos funerários | 160 | `75c671fe5eb570ed1aa152181f08b312dd9df09506a98439b16781fbc16960de` |
| 346 | Planos de saúde animal | 440 | `7f3b0b20860f3601fa6917c13882bb8dfa6fb30f359d156db2f5e5567564963d` |
| 347 | Loterias e apostas | 3.066 | `b4c92155b2c6677feebf9036745ce8d27c5beb41878e7b9e5016bac6fbc572d7` |
| 619 | Vigência | 828 | `6e19a550b735507aa8651f6adf33f63b41abfa60ecb8531bd27eeaa546bc9e76` |

Decretos lidos por inteiro. O trecho vai de "DECRETO Nº" até antes de "Este texto não substitui":

| Documento | Publicação | Caracteres | SHA-256 |
|---|---|---|---|
| [Decreto nº 13.075/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13075.htm) | 22/07/2026 | 2.076 | `f38aa29f10ee4926ad4dfe8d9d12c9d4099cabcb6d40d012e74867a356679438` |
| [Decreto nº 13.140/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13140.htm) | 21/10/2026, ed. extra | 2.388 | `e5e031ef643c1f6a2333242b7563ce0f7f7bff4916d863f51fd453458c8d9515` |

### Já registradas no projeto

- **[fontes-nfse.md](fontes-nfse.md#8-fontes-e-proveniência):** Anexo I e esquemas da NFS-e nos leiautes 1.01 e 1.02.
- **[fontes-simples.md](fontes-simples.md#9-fontes-e-proveniência):** LC 123, NT 2026.005 v1.01 e NT 2025.002 v1.62.

### Limites deste levantamento

- A leitura das normas é técnica e não substitui parecer jurídico.
- O subitem 17.01 da LC 116 (assessoria ou consultoria de qualquer natureza) pode trazer consultoria de valores mobiliários, que é de regime específico. Hoje a CR101 acusa a falta do destaque nele desde 01/10/2026, sem pergunta. Mudar isso altera uma regra em uso e depende de decisão própria.
- O texto consolidado da Resolução CGIBS nº 6 não foi localizado. Foram lidos o original e as alterações das Resoluções nº 13 e nº 23.
- O cronograma da NFS-e, modificado em 24/12/2026, mantém a Release 4 "em desenvolvimento", sem data. É ela que traz os campos do Simples.
- A frequência de cada situação em notas reais não foi medida: o projeto só usa notas sintéticas.
