# `@audita-reforma/core`

Motor puro de conferência fiscal do **Audita Reforma** para XMLs de **NF-e (modelo 55)** frente às regras de IBS e CBS da Reforma Tributária (`CR001` a `CR006`).

- **Zero dependência de framework ou rede:** roda em Node.js (`>= 20`) e diretamente no navegador.
- **Parser XML seguro:** linear, sem dependências externas, com bloqueio estrito de DTD, XXE e entidades customizadas e limites explícitos em bytes UTF-8, profundidade, nós e atributos.
- **Dinheiro sem ponto flutuante:** cálculos em centavos inteiros e `BigInt`, com alíquotas e reduções em escala inteira de 4 casas (`10^-4`).
- **Site (100% no navegador):** https://auditareforma.com.br/
- **Repositório:** https://github.com/geriobrito/audita-reforma

## Instalação

```bash
npm install @audita-reforma/core
```

Requer Node.js `>= 20` (ESM).

## Exemplo mínimo de uso

```ts
import {
  auditNfeXml,
  buildBatchReport,
  buildCr001LegalBasis,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  generateReportJson,
} from "@audita-reforma/core";

const xml = `<!-- XML de NF-e modelo 55 -->`;
const result = auditNfeXml(xml);

console.log(result.summary.isValid);
console.log(result.findings); // Achados CR001–CR006 com fundamentação legal
console.log(result.notices);  // Avisos NOT_CHECKED separados de divergências

// Relatório em lote e exportação CSV (padrão Excel pt-BR com ';' e BOM UTF-8)
const invoiceReport = createInvoiceReportFromAudit("nota.xml", "nota.xml", result);
const batchReport = buildBatchReport([invoiceReport]);
const csv = formatReportAsCsv(batchReport, { includeBom: true });

// Lote grande: gere em partes, porque o relatório inteiro pode não caber em uma string
for (const part of generateReportJson(batchReport)) {
  process.stdout.write(part);
}

// Consulta direta à fundamentação legal de uma regra
console.log(buildCr001LegalBasis().articles);
```

## Regras implementadas nesta versão (`0.1.0`)

| Regra | O que confere |
| --- | --- |
| `CR001` | Presença do grupo `<IBSCBS>` e dos grupos que o `CST` e o `cClassTrib` exigem ou proíbem na tabela oficial (`gIBSCBS`, `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gCredPresIBSZFM`, `gTribRegular` e `gEstornoCred`), além de `gTribCompraGov` em compra governamental. Considera a finalidade (`finNFe`), o regime (`CRT`) e a data de emissão. Na dúvida sobre a exigência, gera aviso `NOT_CHECKED`, não erro. Também aponta `<IBSCBS>` informado em NF-e de ajuste (`finNFe=3`, a partir de 04/12/2026) ou de MEI (`CRT=4`, a partir de 30/10/2026). |
| `CR002` | Existência e vigência do `CST` na data de emissão (`dhEmi`) conforme tabela oficial. |
| `CR003` | Existência, compatibilidade com o `CST`, permissão de uso na NF-e (modelo 55) e vigência do `cClassTrib` em `dhEmi`. |
| `CR004` | CBS: redução de alíquota (`gRed`, com `pRedAliq` comparado à tabela oficial do `cClassTrib`), diferimento (`gDif`, conforme o `CST`, com recálculo de `vDif`), devolução de tributo (`gDevTrib`, proibida em notas emitidas a partir de 09/12/2026) e recálculo de `pAliqEfet` e `vCBS`, incluindo compra governamental (`gCompraGov/pRedutor`). |
| `CR005` | IBS da UF e do Município: as mesmas conferências da `CR004` (`gDevTrib` proibido a partir de 03/08/2026) e recálculo de `vIBSUF` e `vIBSMun`, incluindo compra governamental. `vIBS` é conferido contra `vIBSUF + vIBSMun` declarados no item, menos `vCredPres` quando `indDeduzCredPres = 1` (rejeição 1150). |
| `CR006` | Presença de `total/IBSCBSTot` quando algum item tem `IBSCBS` e totalizadores, inclusive o estorno de crédito, comparados à soma exata dos itens. Total ausente conta como zero; só `vBCIBSCBS` é opcional. |

Os valores recalculados têm tolerância de R$ 0,01. O `vIBS` do item e os totais da `CR006` são somas de valores declarados e são comparados sem tolerância.

Quando o próprio `<IBSCBS>` é indevido (NF-e de ajuste ou de MEI), a `CR001` gera um único achado por item. As regras `CR002` a `CR006` e os avisos abaixo não são aplicados à nota, porque a correção é retirar o grupo e os totais. Na devolução e no retorno por recusa emitidos por MEI, o grupo pode ser devido: a nota recebe um aviso, e as outras conferências continuam.

Avisos `NOT_CHECKED` que não dependem de uma regra:

- **Grupo presente, mas não recalculado:** `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gTribSN`, `gCredPresIBSZFM`, `gTribRegular`, `gEstornoCred`, `gTribCompraGov`, `gALCZFMCBS` e `indTransicao408`.
- **Tag desconhecida (`naoReconhecido`):** tag que o esquema oficial não prevê em `IBSCBS`, `gIBSCBS`, `gIBSUF`, `gIBSMun`, `gCBS` ou `IBSCBSTot`.
- **Data de emissão (`dhEmi`):** ausente, ilegível ou inexistente no calendário. Sem ela, a vigência de `CST` e `cClassTrib` não é conferida.
- **Alíquota nominal (`pIBSUF`, `pIBSMun`, `pCBS`):** diferente da fixada na LC 214/2025 (0,1% de IBS e 0,9% de CBS em 2026; 0,05% de IBS estadual e 0,05% de IBS municipal em 2027 e 2028), ou diferente de zero nos códigos de tributação regular.

A alíquota da CBS a partir de 2027 e a do IBS a partir de 2029 ainda não estão em `@audita-reforma/dados`, e o IBS de compra governamental a partir de 2027 não é comparado. Nesses casos, a nota recebe um único aviso: **toda nota tributada emitida a partir de 2027 fica, no mínimo, como não conferida**.

Limites da conferência de `CR004` e `CR005`:

- O percentual de diferimento (`pDif`) não consta das tabelas oficiais embarcadas. Ele é aceito como declarado; só a presença do grupo e o valor (`vDif`) são conferidos.
- Quando falta o `gDif` exigido pelo `CST`, a falta é apontada, mas o valor daquele tributo não é recalculado.
- `gDevTrib` em nota emitida antes da proibição, ou sem `dhEmi` válida, gera aviso `NOT_CHECKED`, e o valor declarado é aceito no cálculo.
- Se o `cCredPres` não existe na tabela oficial, não há como saber se `vCredPres` deve ser deduzido de `vIBS`: a nota recebe aviso, e `vIBS` só é apontado se não fechar nem com a dedução nem sem ela.
- A base de cálculo (`vBC`) é aceita como declarada, e em compra governamental a destinação da alíquota ao ente comprador (LC 214/2025, art. 473) não é conferida.
- Se o `CST` e o `cClassTrib` não formam um par válido (`CR002` e `CR003`), o percentual de redução não é comparado com a tabela.

Cada achado cita só os artigos que sustentam aquela conferência. A multa do art. 341-F, por exemplo, só aparece quando o imposto foi declarado a menor. Chamados sem argumento, `buildCr004LegalBasis()` e `buildCr005LegalBasis()` devolvem tudo o que a regra pode citar.

O relatório em lote detalha até 200.000 ocorrências (`DEFAULT_BATCH_LIMITS.maxOccurrences`), somando achados e avisos; o excedente entra nas somas e nos contadores, e a omissão é informada em `omittedOccurrences`. Para conferir lotes grandes sem guardar todos os detalhes na memória, acumule as notas com `createBatchCollector()`.

Fundamentação normativa: **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.61** e tabelas oficiais embarcadas em `@audita-reforma/dados`.

## Escopo e aviso importante

Nesta versão `0.1.0`, o motor cobre exclusivamente **NF-e (modelo 55)**. Ainda não cobre NFC-e (modelo 65), NFS-e, CT-e nem o recálculo automático de grupos especiais (monofásico, tributação regular complementar, transferência/ajuste de crédito, Simples Nacional e ALC/ZFM — que geram avisos `NOT_CHECKED` sem falsos positivos).

O Audita Reforma é uma ferramenta open source de apoio à conferência técnica de documentos fiscais. Ele **não substitui a análise do contador**, não constitui consultoria ou parecer contábil e **não substitui a validação oficial da SEFAZ**.
