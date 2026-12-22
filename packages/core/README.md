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

// Consulta direta à fundamentação legal de uma regra
console.log(buildCr001LegalBasis().articles);
```

## Regras implementadas nesta versão (`0.1.0`)

| Regra | O que confere |
| --- | --- |
| `CR001` | Presença do grupo `<IBSCBS>` e de `<gIBSCBS>` quando o CST exige tributação normal, conforme a finalidade (`finNFe`), o regime (`CRT`) e a data de emissão. Na dúvida sobre a exigência, gera aviso `NOT_CHECKED`, não erro. |
| `CR002` | Existência e vigência do `CST` na data de emissão (`dhEmi`) conforme tabela oficial. |
| `CR003` | Existência, compatibilidade com o `CST` e vigência do `cClassTrib` em `dhEmi`. |
| `CR004` | CBS: redução de alíquota (`gRed`, com `pRedAliq` comparado à tabela oficial do `cClassTrib`), diferimento (`gDif`, conforme o `CST`, com recálculo de `vDif`), devolução de tributo (`gDevTrib`, proibida em notas emitidas a partir de 09/12/2026) e recálculo de `pAliqEfet` e `vCBS`, incluindo compra governamental (`gCompraGov/pRedutor`). |
| `CR005` | IBS da UF e do Município: as mesmas conferências da `CR004` (`gDevTrib` proibido a partir de 03/08/2026) e recálculo de `vIBSUF`, `vIBSMun` e `vIBS`, incluindo compra governamental e dedução de crédito presumido quando `indDeduzCredPres = 1`. |
| `CR006` | Totalizadores presentes em `total/IBSCBSTot` comparados à soma exata dos itens. |

Os valores recalculados têm tolerância de R$ 0,01.

Limites da conferência de `CR004` e `CR005`:

- O percentual de diferimento (`pDif`) não consta das tabelas oficiais embarcadas. Ele é aceito como declarado; só a presença do grupo e o valor (`vDif`) são conferidos.
- Quando falta o `gDif` exigido pelo `CST`, a falta é apontada, mas o valor daquele tributo não é recalculado.
- `gDevTrib` em nota emitida antes da proibição, ou sem `dhEmi` válida, gera aviso `NOT_CHECKED`, e o valor declarado é aceito no cálculo.
- Se o `CST` e o `cClassTrib` não formam um par válido (`CR002` e `CR003`), o percentual de redução não é comparado com a tabela.

Fundamentação normativa: **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.61** e tabelas oficiais embarcadas em `@audita-reforma/dados`.

## Escopo e aviso importante

Nesta versão `0.1.0`, o motor cobre exclusivamente **NF-e (modelo 55)**. Ainda não cobre NFC-e (modelo 65), NFS-e, CT-e nem o recálculo automático de grupos especiais (monofásico, tributação regular complementar, transferência/ajuste de crédito, Simples Nacional e ALC/ZFM — que geram avisos `NOT_CHECKED` sem falsos positivos).

O Audita Reforma é uma ferramenta open source de apoio à conferência técnica de documentos fiscais. Ele **não substitui a análise do contador**, não constitui consultoria ou parecer contábil e **não substitui a validação oficial da SEFAZ**.
