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
| `nfe-notices.ts`, `nfse-notices.ts` | Condições que geram `NOT_CHECKED` |
| `nfse-citations.ts` | Texto da citação que cada aviso da NFS-e leva ao relatório |
| `decisions.ts` | Pontos em que o código e a fonte não batem, com a resposta do mantenedor ou a pergunta aberta |
| `windows.ts` | Janelas calculadas a partir de `periods.ts`, como "antes da obrigação" |
| `cause-links.ts` | Ocorrências que o relatório junta em uma causa, com o título dela |
| `create.ts` | `createFinding` e `createNotice`, os únicos construtores, e a lista dos achados que são aviso |

## Passo a passo

1. **Abra a fonte oficial e confira o texto.** Se a fonte ainda não está em `sources.ts`, registre-a. Sem endereço oficial estável, use `urlGap` e explique o motivo.
2. **Registre a data** em `periods.ts`, com a fonte. O código lê a data pelo nome, com `isInPeriod`.
3. **Escolha a gravidade:**
   - erro só com lei, resolução, ato conjunto ou rejeição que já atua;
   - `warning` quando a nota contraria uma orientação oficial, mas falta base para erro;
   - `unchecked` quando falta dado ou fonte para concluir.

   A gravidade é de cada entrada, e não do código da regra: a CR002 tem erro e aviso. Achado que é aviso leva `outcome: "warning"` na entrada, o id em `WARNING_FINDINGS` (`create.ts`) e o motivo na mensagem.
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
| `impact` | `summed` se a diferença entra no impacto em reais do lote |
| `action` | Chave do texto de "O que fazer" |
| `relatedTo` | Outras entradas que a mesma causa pode disparar |

## Quando a fonte e o código não batem

`official` e `applied` ficam separados de propósito. Se forem diferentes, ou se um erro não tiver base suficiente, a entrada precisa de uma decisão em `decisions.ts`, com a pergunta e o comportamento atual. Registrar a dúvida não muda o relatório: quem decide é o mantenedor, e a mudança vai em outro pull request. Depois da resposta, a pergunta continua no arquivo, com o resultado e a data.

## Decisões do mantenedor

A regra geral é: dúvida sobre exigibilidade não vira erro. As decisões são de 25/12/2026.

| # | Assunto | Resultado |
| --- | --- | --- |
| G1 | `IBSCBS` em NF-e de ajuste | **Aviso.** Só a NT 2025.002 (UB12-05) o proíbe, e a rejeição 1307 não está ativa. Volta à pauta quando a produção for confirmada |
| G2 | Total `vBCIBSCBS` | **Aviso.** O campo é facultativo desde a NT 2025.002 v1.60, que retirou a regra W35-10 |
| G3 | Totais `vCredPresCondSus` do IBS e da CBS | **Aviso.** Não há regra de validação, só o leiaute |
| G4 | Nota de 2025, sem data ou anterior à produção da regra | **Aviso** antes de 01/01/2026, ou da produção da regra, se posterior; depois, erro. **Ainda não aplicada:** entra em outro pull request |
| G5 | Falta do destaque na NFS-e | **Erro.** O Ato Conjunto nº 4/2026 cria a obrigação. As fontes só se contradizem sobre a rejeição E0855 |
| G6 | CST e `cClassTrib` | Ausente ou inexistente: **erro**. Fora de vigência: **aviso**, porque a tabela traz as datas, mas não há regra de rejeição |
| G7 | Janeiro e fevereiro de 2027 | **Aberta** até o plenário do STF decidir. Veja o roteiro abaixo |
| G8 | Regras do Anexo I da NFS-e, sem data de produção | **Erro** no que a lei ou a tabela oficial sustenta sem o Anexo I. Só o total da nota (`vTotNF`) vira **aviso** |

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
- Campo, gravidade, "O que fazer", rejeição e impacto do relatório são os da entrada, e a lista de achados que são aviso só muda de propósito.
- Erro da NFS-e tem base na lei, em ato conjunto, na tabela oficial ou no esquema, além do Anexo I.
- Nenhum achado ou aviso é criado fora de `create.ts`, e nenhuma data de vigência fica fora de `periods.ts`.
- Toda data e toda rejeição da SEFAZ citada em mensagem está registrada.
- As ligações de `cause-links.ts` são as de `relatedTo`, menos as exceções listadas no teste. Nenhuma ocorrência some nem se repete, e a soma das causas é o impacto da nota.

O teste `behavior-snapshot.test.ts` guarda um retrato do relatório inteiro, e o `causes.test.ts`, o das causas em cada fixture. Se um deles falhar, algo que o usuário vê mudou. Só atualize o retrato quando a mudança for proposital, e explique o motivo no commit.
