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
| `nfe-findings.ts`, `nfse-findings.ts` | Condições que geram erro |
| `nfe-notices.ts`, `nfse-notices.ts` | Condições que geram aviso (`NOT_CHECKED`) |
| `nfse-citations.ts` | Texto da citação que cada aviso da NFS-e leva ao relatório |
| `open-decisions.ts` | Pontos em que o código e a fonte não batem, à espera do mantenedor |
| `windows.ts` | Janelas calculadas a partir de `periods.ts`, como "antes da obrigação" |
| `cause-links.ts` | Ocorrências que o relatório junta em uma causa, com o título dela |
| `create.ts` | `createFinding` e `createNotice`, os únicos construtores |

## Passo a passo

1. **Abra a fonte oficial e confira o texto.** Se a fonte ainda não está em `sources.ts`, registre-a. Sem endereço oficial estável, use `urlGap` e explique o motivo.
2. **Registre a data** em `periods.ts`, com a fonte. O código lê a data pelo nome, com `isInPeriod`.
3. **Escolha a gravidade:**
   - erro só com lei, resolução, ato conjunto ou rejeição que já atua;
   - `warning` quando a nota contraria uma orientação oficial, mas falta base para erro;
   - `unchecked` quando falta dado ou fonte para concluir.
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

`official` e `applied` ficam separados de propósito. Se forem diferentes, ou se um erro não tiver base suficiente, a entrada precisa de uma decisão em `open-decisions.ts`, com a pergunta e o comportamento atual. Registrar a dúvida não muda o relatório: quem decide é o mantenedor, e a mudança vai em outro pull request.

## O que os testes conferem

- Toda entrada tem fonte ou lacuna, e a lista de lacunas só muda de propósito.
- A condição aparece nas datas aplicadas e só nelas, com a véspera e o dia de cada limite.
- Campo, "O que fazer", rejeição e impacto do relatório são os da entrada.
- Nenhum achado ou aviso é criado fora de `create.ts`, e nenhuma data de vigência fica fora de `periods.ts`.
- Toda data e toda rejeição da SEFAZ citada em mensagem está registrada.
- As ligações de `cause-links.ts` são as de `relatedTo`, menos as exceções listadas no teste. Nenhuma ocorrência some nem se repete, e a soma das causas é o impacto da nota.

O teste `behavior-snapshot.test.ts` guarda um retrato do relatório inteiro, e o `causes.test.ts`, o das causas em cada fixture. Se um deles falhar, algo que o usuário vê mudou. Só atualize o retrato quando a mudança for proposital, e explique o motivo no commit.
