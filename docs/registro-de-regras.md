# Como incluir uma regra de conferência

Toda conferência do Audita Reforma tem uma entrada no registro, em [packages/core/src/rules/registry/](../packages/core/src/rules/registry/). A entrada diz de onde vem a regra, desde quando ela vale e o que ela compara. O registro é interno: não aparece no relatório nem na API pública do pacote.

Uma entrada descreve **uma condição**, e não um código. A CR002, por exemplo, tem três: CST ausente, inexistente e fora de vigência.

## Onde fica cada coisa

| Arquivo | Conteúdo |
| --- | --- |
| `sources.ts` | Fontes oficiais: título, versão, endereço, hash e dia da consulta |
| `periods.ts` | Todas as datas de vigência, com a fonte de cada uma |
| `nt-rules.ts` | Regras de validação da NF-e, com a rejeição e a entrada em produção |
| `rejections.ts` | Rejeição prevista que o achado leva ao relatório, com a situação dela na data da nota |
| `nfe-findings.ts`, `nfse-findings.ts` | Achados: condições que geram erro ou aviso, com campo, esperado e encontrado |
| `nfe-notices.ts`, `nfse-notices.ts` | Condições que geram `NOT_CHECKED`: aviso ou não conferido, conforme `outcome` |
| `nfse-citations.ts` | Texto da citação que cada aviso da NFS-e leva ao relatório |
| `decisions.ts` | Pontos em que o código e a fonte não batem, com a resposta do mantenedor ou a pergunta aberta |
| `windows.ts` | Janelas calculadas a partir de `periods.ts`, como "antes da obrigação" |
| `cause-links.ts` | Ocorrências que o relatório junta em uma causa, com o título dela |
| `questions.ts` | Perguntas do [contexto confirmado](contexto-confirmado.md): fontes, avisos de conflito e o que cada resposta pode resolver, com as datas. O texto fica em `src/context/questions.ts` |
| `create.ts` | `createFinding` e `createNotice`, os únicos construtores, as listas dos achados e das ocorrências `NOT_CHECKED` que são aviso e o motivo do aviso em nota anterior à vigência |

## Passo a passo

1. **Abra a fonte oficial e confira o texto.** Se a fonte ainda não está em `sources.ts`, registre-a. Sem endereço oficial estável, use `urlGap` e explique o motivo.
2. **Registre a data** em `periods.ts`, com a fonte. O código lê a data pelo nome, com `isInPeriod`.
3. **Escolha a gravidade:**
   - erro só com lei, resolução, ato conjunto ou rejeição que já atua;
   - `warning` quando a nota contraria uma orientação oficial, mas falta base para erro;
   - `unchecked` quando falta dado ou fonte para concluir.

   A gravidade é de cada entrada, e não do código da regra: a CR002 tem erro e aviso. Achado que é aviso leva `outcome: "warning"` na entrada, o id em `WARNING_FINDINGS` (`create.ts`) e o motivo na mensagem.

   No `NOT_CHECKED`, a natureza também é de cada entrada. `warning` leva o id em `WARNING_NOTICES` (`create.ts`) e sai no relatório como aviso; `unchecked`, como não conferido. Use `warning` só quando a ocorrência aponta algo na nota.

   Na NF-e, a data também conta: o que aparece em qualquer data só é erro desde 01/01/2026, ou desde a produção da regra, se for posterior. Registre o período em `errorSince`. Antes dele, ou em nota sem data, `createFinding` devolve aviso e acrescenta o motivo à mensagem, por isso exige a data de emissão em `issuedAt`.
4. **Crie a entrada** no arquivo do documento. O id começa pelo código da regra: `CR002.unknown`.
5. **Gere o achado ou o aviso** com `createFinding` ou `createNotice` e o id da entrada. Se a fonte prevê rejeição, passe-a em `rejection`, com `sefazRejection` ou `annexRejection`, e não a repita na mensagem. Na NFS-e, o aviso sai por `createNfseNotice`.
6. **Escreva o cenário** em [packages/core/test/registry/](../packages/core/test/registry/): um XML sintético que produza a condição na data pedida. Sem cenário, o projeto não compila.
7. **Ligue à causa**, se a mesma falha também gera outra ocorrência no mesmo item: preencha `relatedTo` na entrada e inclua o par em `cause-links.ts`, com um título que descreva o fato, sem dizer qual dado está errado. Aparecerem juntas não basta: uma precisa decorrer da outra.
8. **Rode** `npm run build`, `npm run typecheck`, `npm run lint` e `npm test`.

## Campos da entrada

| Campo | O que registrar |
| --- | --- |
| `sources` | Fonte e trecho, ou uma lacuna com o motivo. Use `general` para o dever geral de emitir o documento correto: sozinho, ele não sustenta erro |
| `validity.decidedBy` | A data da nota que decide: `dhEmi`, `dCompet` ou as datas do Simples |
| `validity.official` | Desde quando a fonte sustenta a condição, ou por que não se sabe |
| `validity.applied` | Quando o código aponta a condição hoje |
| `requiredContext` | Tags sem as quais não dá para afirmar nada |
| `fields` | Campos em que a ocorrência aparece no relatório |
| `calculation` | Fórmula e tolerância; `null` se não há conta |
| `errorSince` | Período em que a condição é erro. Fora dele, ou sem data, é aviso. Vazio: a gravidade não depende da data |
| `impact` | `summed` se a diferença entra no impacto em reais do lote. Só o erro soma |
| `action` | Chave do texto de "O que fazer" |
| `relatedTo` | Outras entradas que a mesma causa pode disparar |

## Quando a fonte e o código não batem

`official` e `applied` ficam separados de propósito. Se forem diferentes, ou se um erro não tiver base suficiente, a entrada precisa de uma decisão em `decisions.ts`, com a pergunta e o comportamento atual. Registrar a dúvida não muda o relatório: quem decide é o mantenedor, e a mudança vai em outro pull request. Depois da resposta, a pergunta continua no arquivo, com o resultado e a data.

## Decisões do mantenedor

A regra geral é: dúvida sobre exigibilidade não vira erro. As decisões são de 25/12/2026. Em 26/12/2026, a G4 passou a valer também para a falta do CST ou do `cClassTrib`. As E3 a E5, sobre pessoa física, são de 27/12/2026.

| # | Assunto | Resultado |
| --- | --- | --- |
| G1 | `IBSCBS` em NF-e de ajuste | **Aviso.** Só a NT 2025.002 (UB12-05) o proíbe, e a rejeição 1307 não está ativa. Volta à pauta quando a produção for confirmada |
| G2 | Total `vBCIBSCBS` | **Aviso.** O campo é facultativo desde a NT 2025.002 v1.60, que retirou a regra W35-10 |
| G3 | Totais `vCredPresCondSus` do IBS e da CBS | **Aviso.** Não há regra de validação, só o leiaute |
| G4 | Nota de 2025, sem data ou anterior à produção da regra | **Aviso** antes de 01/01/2026, ou da produção da regra, se posterior; depois, **erro**. O aviso não soma no impacto em reais. Veja os detalhes abaixo |
| G5 | Falta do destaque na NFS-e | **Erro.** O Ato Conjunto nº 4/2026 cria a obrigação. As fontes só se contradizem sobre a rejeição E0855 |
| G6 | CST e `cClassTrib` | Ausente ou inexistente: **erro**, nas datas da G4 quando a nota é NF-e. Fora de vigência: **aviso**, porque a tabela traz as datas, mas não há regra de rejeição |
| G7 | Janeiro e fevereiro de 2027 | **Aberta** até o plenário do STF decidir. Veja o roteiro abaixo |
| G8 | Regras do Anexo I da NFS-e, sem data de produção | **Erro** no que a lei ou a tabela oficial sustenta sem o Anexo I. Só o total da nota (`vTotNF`) vira **aviso** |
| E3 | Falta do `IBSCBS` em NF-e com CPF, até 31/12/2026 | **Não conferido.** A obrigação da pessoa física só começa em 01/01/2027. Veja os detalhes abaixo |
| E4 | A mesma falta, desde 01/01/2027 | **Não conferido**, até existir a pergunta que confirme se o emitente é nanoempreendedor, que é dispensado |
| E5 | Falta do `IBSCBS` em nota de 2026 com CNPJ | **Erro**, com a ressalva de que a pessoa física inscrita no CNPJ ainda não estava obrigada |

Em 27/12/2026, o mantenedor decidiu também que a alíquota diferente em `cClassTrib` sem alíquota padrão é **aviso** na NF-e e na NFS-e. Na NF-e, a NT 2025.002 exige a alíquota do ano em qualquer código (UB18-10, UB37-10 e UB56-10), fora as exceções da própria regra, como a tributação regular. Na NFS-e, a LC 214/2025, art. 348, III, "b", aplica as alíquotas de 2026 aos regimes específicos. Continuam como não conferido, na NFS-e, a nota fora de produção e o código de alíquota fixa (arts. 485 a 487), que tem regra própria.

### G4: notas antes da vigência

O cronograma da NT 2025.002 v1.62 diz que, em 2025, o preenchimento dos campos de IBS e CBS é facultativo e "sem valor jurídico para os novos tributos", e que eles passam a ter valor jurídico a partir de 01/01/2026. É também a data em que a LC 214/2025 passa a produzir efeitos para os dispositivos que sustentam o cálculo (art. 544, VI).

| Início do erro | Condições |
| --- | --- |
| 01/01/2026 | 52: grupos indevidos ou ausentes, códigos ausentes, inexistentes, trocados ou não admitidos na NF-e, cálculo do item e totais |
| 02/02/2026 | 8, com produção nessa data: falta ou excesso de `gAjusteCompet`, `gCredPresIBSZFM` e `gEstornoCred`, e os dois totais do estorno de crédito |

- **Antes do início, ou em nota sem data de emissão válida:** aviso, com o mesmo esperado, encontrado e diferença, e o motivo no fim da mensagem.
- **De 10/11 a 31/12/2025:** a rejeição já atuava em nota que trouxesse o grupo, e o relatório continua a mostrá-la. O achado é aviso mesmo assim, porque a própria NT nega valor jurídico a essas notas.
- **Impacto em reais:** só o erro soma. A diferença do aviso continua visível no achado.
- **Falta do CST ou do `cClassTrib`:** segue a mesma data, 01/01/2026. Não há rejeição própria nem data de produção posterior.
- **Fora da G4:** as condições que já têm data de início própria e as da NFS-e, que só é conferida com competência de 2026.

### E3 a E5: emitente pessoa física

Até a versão 0.6.0, a CR001 não olhava se o emitente tinha CPF, e a falta do `IBSCBS` saía como erro desde 03/08/2026. Era indevido, por exemplo, na nota do produtor rural pessoa física.

| Fonte | O que diz |
| --- | --- |
| [Decreto nº 12.955/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm), art. 115, § 3º, incluído pelo Decreto nº 13.075/2026 | CBS: a obrigação de emitir documento fiscal vale desde 01/01/2027 para a pessoa física contribuinte ou responsável e para o produtor rural pessoa física |
| [Resolução CGIBS nº 6/2026](https://www.cgibs.gov.br/upload/arquivos/202604/30084927-res-cgibs-n-6-30-abr-2026-regulamenta-o-ibs.pdf), art. 617, IV, na redação da [Resolução CGIBS nº 13/2026](https://www.cgibs.gov.br/upload/arquivos/202607/22121010-resolucao-cgibs-n-13-de-22-de-julho-de-2026.pdf) | IBS: a mesma data para as pessoas físicas do art. 105 e para produtor rural, nanoempreendedor e transportador autônomo |
| [Ato Conjunto RFB/CGIBS nº 6/2026](https://www.cgibs.gov.br/upload/arquivos/202608/28193542-ade-rfb-cgibs-n-6-28-8-2026-com-paragrafo-unico-assinado.pdf), arts. 2º e 3º | Dispensa o nanoempreendedor de emitir documento fiscal até 31/12/2028, salvo se optou pelo regime regular |
| [Decreto nº 13.140/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13140.htm), art. 1º | Dispensa igual na União. Para o IBS, só desde 01/01/2029 e com manifestação favorável do CGIBS |

- **Só a falta do `IBSCBS` muda.** O grupo que veio na nota continua conferido por inteiro, com CPF ou CNPJ.
- **Ordem:** a dispensa certa (nota de ajuste, nota anterior a 2026) e o dado ausente ou inválido decidem antes. Depois vem o CPF e, por último, as demais dúvidas, como devolução e importação.
- **Ressalva da E5:** aparece só com CNPJ válido e em nota de 03/08 a 31/12/2026, na mensagem, em "O que fazer" e na base legal.
- **Emitente sem CNPJ nem CPF em formato válido:** nada muda. A falta do grupo segue as regras gerais.
- **NFS-e:** a nota de emitente com CPF já sai como não conferida, por outro motivo, e não entra nesta correção.
- **Leitura da Resolução nº 13:** o inciso IV cita as pessoas físicas pelo art. 105, que trata do cadastro. O adiamento da emissão se apoia no restante do inciso, que cita o art. 115, e no texto expresso do decreto para a CBS. A NF-e leva os dois tributos no mesmo grupo.
- **Ato Conjunto nº 6:** o arquivo do CGIBS está assinado, mas traz "MINUTA" no cabeçalho. A publicação no Diário Oficial não foi conferida.

### Roteiro da G7: referendo do STF

O acordo das ADIs 8.053 e 8.071 foi homologado em 21/12/2026, com eficácia imediata, e o adiamento segue aplicado. Segundo notícias jurídicas, o referendo começou no mesmo dia, teve pedido de destaque e irá ao plenário presencial, sem data. O portal do STF não aceita leitura automática: **confirme a decisão lá antes de mexer em qualquer regra.**

**Se o plenário referendar:**

1. Atualize a versão de `stfAgreement` em `sources.ts` e feche a G7 em `decisions.ts`.
2. Tire dos textos que o acordo "ainda depende de referendo". Eles estão em `postponement.ts`, em `cr001.ts`, na página de perguntas do site e nos READMEs.
3. Nenhuma gravidade, data ou soma muda.

**Se não referendar**, abra um pull request próprio e urgente:

1. Retire de `periods.ts` o período `postponement` e reveja `rates2027`, que hoje começa em 01/03/2027 por causa do acordo.
2. Reveja as janelas de `windows.ts` e as entradas que citam `stfAgreement`. Sem o adiamento, a importação e a tributação monofásica voltam às datas do Ato Conjunto nº 4/2026.
3. Antes de comparar as alíquotas de janeiro e fevereiro, confira o que ainda vale: a NT 2025.002 manda aceitar as dos dois anos até 28/02/2027, e o ato da Receita Federal e do CGIBS estava pendente em 26/12/2026.
4. Reveja os textos do item 2 acima e os retratos, linha a linha.

**Se a decisão for parcial ou mudar as datas**, não escolha um dos caminhos: leve a decisão ao mantenedor.

## O que os testes conferem

- Toda entrada tem fonte ou lacuna, e a lista de lacunas só muda de propósito.
- A condição aparece nas datas aplicadas e só nelas, com a véspera e o dia de cada limite.
- As 60 condições da G4 são aviso ou erro conforme a data, na véspera e no dia de cada início e em nota sem data.
- Campo, gravidade, "O que fazer", rejeição e impacto do relatório são os da entrada, e a lista de achados que são aviso só muda de propósito.
- A natureza de cada `NOT_CHECKED` no relatório é a da entrada, e a lista dos que são aviso só muda de propósito.
- Erro da NFS-e tem base na lei, em ato conjunto, na tabela oficial ou no esquema, além do Anexo I.
- Nenhum achado ou aviso é criado fora de `create.ts`, e nenhuma data de vigência fica fora de `periods.ts`.
- Toda data e toda rejeição da SEFAZ citada em mensagem está registrada.
- As ligações de `cause-links.ts` são as de `relatedTo`, menos as exceções listadas no teste. Nenhuma ocorrência some nem se repete, e a soma das causas é o impacto da nota.

O teste `behavior-snapshot.test.ts` guarda um retrato do relatório inteiro, e o `causes.test.ts`, o das causas em cada fixture. Se um deles falhar, algo que o usuário vê mudou. Só atualize o retrato quando a mudança for proposital, e explique o motivo no commit.
