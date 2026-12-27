# `@audita-reforma/core`

Motor puro de conferência fiscal do **Audita Reforma** para XMLs de **NF-e (modelo 55)**, regras `CR001` a `CR007`, e de **NFS-e do padrão nacional**, regras `CR101` a `CR109`, frente ao IBS e à CBS da Reforma Tributária.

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
  auditXml,
  buildBatchReport,
  buildCr001LegalBasis,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  generateReportJson,
} from "@audita-reforma/core";

const xml = `<!-- XML de NF-e modelo 55 ou de NFS-e nacional -->`;
const result = auditXml(xml);

console.log(result.summary.isValid);
console.log(result.findings); // Achados com fundamentação legal
console.log(result.notices);  // Avisos e partes não conferidas (NOT_CHECKED), à parte das divergências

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

`auditXml` escolhe a conferência pela raiz do XML. `auditNfeXml` e `auditNfseXml` aceitam só um dos documentos.

## Contexto confirmado

Algumas notas saem como não conferidas porque o XML não traz um dado, como o regime do emitente. `auditXml` aceita respostas do usuário para essas dúvidas. As perguntas e os textos estão em `CONTEXT_QUESTIONS`.

```ts
import { auditXml, listContextQuestions } from "@audita-reforma/core";

const base = auditXml(xml);
console.log(listContextQuestions(base)); // perguntas que cabem nesta nota

const result = auditXml(xml, {
  noteId: "nota.xml", // qualquer texto que identifique a nota no lote
  confirmations: [
    {
      question: "issuerRegime",
      answer: "regular",
      scope: { issuerTaxId: "00000000000191", year: 2026, firstMonth: 10, lastMonth: 12 },
    },
    { question: "pisCofins", answer: "asDeclared", scope: { noteIds: ["nota.xml"] } },
  ],
});
console.log(result.confirmations); // efeito de cada resposta: "applied", "conflict" ou "no_effect"
```

- **O XML prevalece:** resposta que contradiz a nota vira aviso, que não soma no impacto em reais.
- **Nenhuma resposta retira um erro.** Ela só atua sobre o que sairia como não conferido.
- **`"unknown"` (Não sei)** vale o mesmo que não responder.
- **O achado que dependeu de uma resposta** diz isso na mensagem e em `confirmedBy`.
- **Relatórios:** no JSON, a nota ganha `confirmations`, com a pergunta, a resposta, o alcance (`reach`), a origem (`source`, sempre `"user"`) e o efeito, e o achado ou aviso ganha `confirmedBy`. No CSV, entram no fim as colunas `contexto_confirmado` e `efeito_contexto`.
- **Sem confirmação, o resultado é o de sempre.** Nenhum desses campos e colunas aparece.

## Simulação de IBS e CBS

`calculateIbsCbs` simula os tributos de uma operação sem XML, com as alíquotas, as datas e as tabelas que o auditor já usa. O valor entra e sai em centavos inteiros.

```ts
import { calculateIbsCbs } from "@audita-reforma/core";

const result = calculateIbsCbs({
  date: "2026-12-15",
  regime: "regular", // ou "simples", "simplesExcess", "simplesRegular" e "mei"
  classTribCode: "000001",
  operationCents: 100_000, // R$ 1.000,00
  excludedCents: 14_250, // ICMS, ISS, PIS, Cofins, IPI e desconto incondicional
});

if (result.status === "calculated") {
  console.log(result.cbs.valueCents, result.ibsCents); // 772 86
}
```

| `status` | Significado |
| --- | --- |
| `calculated` | Base, alíquotas, redução e valores. Com `isEstimate`, é estimativa: caso de janeiro e fevereiro de 2027. Mostre os textos de `notices` junto do valor. |
| `untaxed` | Isenção, imunidade ou não incidência |
| `notCalculated` | Sem valor, com o motivo: Simples Nacional, MEI, regime específico, ano sem alíquota oficial e outros |
| `invalid` | Entrada a corrigir, com o campo |

- **Arredondamento:** o empate de meio centavo vai para o algarismo par, como na calculadora da Receita Federal. O auditor arredonda para cima e aceita R$ 0,01 de diferença.
- **Limites:** é uma simulação de um item. Não verifica se o código serve ao produto ou serviço e não calcula Imposto Seletivo, crédito nem valor a recolher.
- **Fontes e decisões:** [docs/fontes-calculadora.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/fontes-calculadora.md).

## Regras da NF-e

| Regra | O que confere |
| --- | --- |
| `CR001` | Presença do grupo `<IBSCBS>` e dos grupos que o `CST` e o `cClassTrib` exigem ou proíbem na tabela oficial (`gIBSCBS`, `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gCredPresIBSZFM`, `gTribRegular` e `gEstornoCred`), além de `gTribCompraGov` em compra governamental. Considera a finalidade (`finNFe`), o regime (`CRT`) e a data de emissão. Na dúvida sobre a exigência, sai como não conferido (`NOT_CHECKED`), não erro: é o caso da importação e da tributação monofásica sem o grupo em notas emitidas até 28/02/2027, e da nota de emitente com CPF. Também aponta, como aviso, `<IBSCBS>` informado em NF-e de ajuste (`finNFe=3`, a partir de 04/12/2026) e, como erro, a falta de `gTribSN` na nota do Simples Nacional; veja [Simples Nacional e MEI](#simples-nacional-e-mei). |
| `CR002` | Existência e vigência do `CST` na data de emissão (`dhEmi`) conforme tabela oficial. Fora de vigência é aviso. |
| `CR003` | Existência, compatibilidade com o `CST`, permissão de uso na NF-e (modelo 55) e vigência do `cClassTrib` em `dhEmi`. Fora de vigência é aviso. |
| `CR004` | CBS: redução de alíquota (`gRed`, com `pRedAliq` comparado à tabela oficial do `cClassTrib`), diferimento (`gDif`, conforme o `CST`, com recálculo de `vDif`), devolução de tributo (`gDevTrib`, proibida em notas emitidas a partir de 09/12/2026) e recálculo de `pAliqEfet` e `vCBS`, incluindo compra governamental (`gCompraGov/pRedutor`). |
| `CR005` | IBS da UF e do Município: as mesmas conferências da `CR004` (`gDevTrib` proibido a partir de 03/08/2026) e recálculo de `vIBSUF` e `vIBSMun`, incluindo compra governamental. `vIBS` é conferido contra `vIBSUF + vIBSMun` declarados no item, menos `vCredPres` quando `indDeduzCredPres = 1` (rejeição 1150). |
| `CR006` | Presença de `total/IBSCBSTot` quando algum item tem `IBSCBS` e totalizadores, inclusive o estorno de crédito, comparados à soma exata dos itens. Total ausente conta como zero; só `vBCIBSCBS` é opcional. A diferença em `vBCIBSCBS` e em `vCredPresCondSus` é aviso, porque a NT não tem regra que os compare com os itens. Desde 14/12/2026, inclui o total do Simples Nacional (`gTribSN`, rejeições 1275, 1276, 1277 e 1284). |
| `CR007` | Alíquotas nominais (`pIBSUF`, `pIBSMun` e `pCBS`) comparadas com a lei e com a tabela oficial de alíquotas da CBS. É erro nas notas de 2026 e, na CBS, também de 01/03 a 31/12/2027. Nas demais, é aviso ou não conferido; veja a tabela abaixo. |

Os valores recalculados têm tolerância de R$ 0,01. O `vIBS` do item e os totais da `CR006` são somas de valores declarados e são comparados sem tolerância.

**Emitente pessoa física (`CR001`):** a falta de `<IBSCBS>` em nota de emitente com CPF, como o produtor rural pessoa física, sai como não conferido:

- **Até 31/12/2026**, porque a obrigação da pessoa física só começa em 01/01/2027 (Decreto nº 12.955/2026, art. 115, § 3º, para a CBS; Resolução CGIBS nº 6/2026, art. 617, IV, para o IBS).
- **Desde 01/01/2027**, porque o emitente pode ser nanoempreendedor, dispensado de emitir documento fiscal se não optou pelo regime regular (Ato Conjunto RFB/CGIBS nº 6/2026; Decreto nº 13.140/2026). A NF-e não mostra essa condição.

Com CNPJ, a falta continua erro. Nas notas de 03/08 a 31/12/2026, a mensagem ressalva que a pessoa física inscrita no CNPJ ainda não estava obrigada. O grupo que veio na nota é conferido normalmente, com CPF ou CNPJ.

Quando o próprio `<IBSCBS>` não deveria estar na nota, a `CR001` gera um único aviso por item: achado com `severity: "warning"` na NF-e de ajuste e `NOT_CHECKED` na de MEI. As regras `CR002` a `CR007` e os avisos abaixo não são aplicados à nota. Na devolução e no retorno por recusa emitidos por MEI, o grupo pode ser devido: isso sai como não conferido, e as outras conferências continuam.

O que não é achado sai em `notices`, com o código `NOT_CHECKED` e a natureza em `kind`:

- **Aviso (`"warning"`):** algo na nota contraria uma orientação oficial ou não combina com outro dado dela, sem base para erro.
- **Não conferido (`"unchecked"`):** falta de dado ou de fonte. Não diz nada contra a nota.

Ocorrências `NOT_CHECKED` que não dependem de uma regra (só a do redutor de 2027 é aviso):

- **Grupo presente, mas não recalculado:** `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gCredPresIBSZFM`, `gTribRegular`, `gEstornoCred`, `gTribCompraGov`, `gALCZFMCBS` e `indTransicao408`. O `gTribSN` tem avisos próprios, na seção [Simples Nacional e MEI](#simples-nacional-e-mei).
- **Tag desconhecida (`naoReconhecido`):** tag que o esquema oficial não prevê em `IBSCBS`, `gIBSCBS`, `gIBSUF`, `gIBSMun`, `gCBS` ou `IBSCBSTot`.
- **Data de emissão (`dhEmi`):** ausente, ilegível ou inexistente no calendário. Sem ela, a vigência de `CST` e `cClassTrib` não é conferida.
- **Redutor de compra governamental (`pRedutor`):** diferente de 39,7% em notas emitidas de 01/03 a 31/12/2027 (Resolução do Senado Federal nº 61/2026, art. 2º). É aviso porque a compra pode estar nas exceções do art. 472, parágrafo único, da LC 214/2025: compra presencial com dispensa de licitação ou alíquota nacionalmente uniforme. A terceira exceção, do Simples Nacional e do MEI, é reconhecida pelo `CRT`: fornecedor fora do regime regular fica sem a comparação. De 2028 em diante, o redutor sai como não conferido, porque é fixado ano a ano e ainda não há percentual publicado; o de 2027 não é reutilizado.
- **Percentual de diferimento (`pDif`):** informado em `CST` que exige diferimento (510 e 515). As tabelas oficiais e a NT não trazem o percentual, e 100% não é presumido, porque o art. 138, § 3º, da LC 214/2025 limita o diferimento a uma parcela dos insumos. O cálculo usa o percentual da nota, e a ocorrência o mostra, uma por item.
- **Redução da base (`gRedBC`):** grupo presente, mesmo vazio. A NT 2025.002 v1.62 só o admite na venda ou revenda de bens de capital usados, e o valor depende do valor líquido e do ano de aquisição do bem (LC 214/2025, arts. 406 e 407), que estão em outra nota. O cálculo usa a redução da nota, e a ocorrência a mostra, uma por item. As rejeições 1308 a 1312 ainda não são apontadas.
- **`gRed` em compra governamental:** a NT 2025.002 v1.62 o exige mesmo em `CST` sem redução, com `pRedAliq` zero (regras UB26-20 e UB27-10, e equivalentes do Município e da CBS), e isso não gera achado. Em `CST` com redução, `pRedAliq` segue o percentual da tabela oficial, e zero é divergência.

### Simples Nacional e MEI

A conferência usa o regime que a nota declara (`CRT` e `tpRegimeIBSCBS`) e não consulta o cadastro do Simples Nacional. As fontes estão em [docs/fontes-simples.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/fontes-simples.md).

| Situação | Resultado | Desde |
| --- | --- | --- |
| Falta de `gTribSN` com `CRT` 1 ou 2, sem regime regular, e `CST` que exige tributação (`CR001`) | **erro** | 01/03/2027 |
| Total `gTribSN` ausente, indevido ou diferente da soma dos itens (`CR006`) | **erro** | 14/12/2026 |
| Falta de `gTribSN` do optante pendente (`CRT` 3 com `tpRegimeIBSCBS` 2 ou 3), ou com `CST` desconhecido ou que não exige tributação | não conferido | 01/03/2027 |
| Grupo a mais, IBS a mais ou a menos em `gTribSN`, ou `tpRegimeIBSCBS` que não combina com o `CRT` | aviso | 01/03/2027 |
| `pCBS` diferente de zero com `CRT` 2, sem regime regular (`CR007`) | aviso | 01/03/2027 |
| `cAtivSN` ausente, fora da lista oficial ou informado no regime normal | aviso | 01/03/2027 |
| `cClassTrib` incompatível com o Simples (`tpRBSN` 9 na tabela oficial) | aviso | 01/03/2027 (em janeiro e fevereiro de 2027, não conferido) |
| Base de cálculo e opção do híbrido (`CRT` 1 ou 2 com `tpRegimeIBSCBS` 1) | não conferido | 01/01/2027 |
| Falta de `IBSCBS` na nota do híbrido (`CR001`): o adiamento do Simples não o cita. O Comunicado Conjunto RFB/CGIBS de 23/12/2026 indica o destaque, mas não cria obrigação, e nenhum ato esclarece o efeito do acordo do STF | não conferido; **erro** desde 01/03/2027 | 01/01/2027 |
| `IBSCBS` em nota de MEI (`CRT` 4) | aviso | 30/10/2026 |

- **Percentuais e valores de `gTribSN`** não são recalculados: dependem da receita dos últimos 12 meses, que a nota não traz. Em toda nota com o grupo, saem como não conferido.
- **Datas em conflito:** se a emissão e a saída (`dhSaiEnt`) ou a previsão de entrega (`dPrevEntrega`) ficam em lados diferentes de 01/03/2027, o resultado é não conferido, e não erro. A obrigação conta pelo fato gerador, que o XML não prova.
- **Devolução, retorno por recusa e nota complementar** ficam fora dos erros de combinação. O total só é comparado quando `gTribSN` está nos itens e no total.
- **Monofásicos 620001 a 620005** ficam fora da conferência de `tpRBSN`: a tabela os marca como incompatíveis, e a NT 2026.005 prevê o `CST` 620 no Simples. Saem como não conferido, com a explicação do conflito.
- **`gIBSCBS` em nota do Simples sem regime regular (`CRT` 1)**, desde 01/03/2027: o conteúdo não é conferido nem entra nas diferenças de valor.

### Alíquota nominal (`CR007`)

| Emissão | IBS (UF + Município) | CBS | Divergência |
| --- | --- | --- | --- |
| 2025 | 0,1% + 0% (NT 2025.002) | 0,9% (NT 2025.002) | aviso |
| 2026 | 0,1% + 0% (LC 214/2025, art. 343) | 0,9% (art. 346 e tabela do IT 2026.002) | **erro**, ou aviso se for a alíquota de 2027 |
| 01/01 a 28/02/2027 | não conferida | não conferida | não conferido, uma vez por nota |
| 01/03 a 31/12/2027 | 0,05% + 0,05% (art. 344) | 10,4%: referência de 10,5% da Resolução do Senado Federal nº 61/2026 menos 0,1 ponto percentual (art. 347), confirmados na tabela do IT 2026.002 v2.00 | aviso no IBS e **erro** na CBS |
| 2028 | 0,05% + 0,05% (art. 344) | não conferida: aguarda resolução do Senado | aviso no IBS; CBS não conferida |
| 2029 em diante | não conferida | não conferida | não conferido, uma vez por nota |

Na CBS, a divergência é erro nos anos em que a tabela oficial (IT 2026.002) traz a alíquota em número: 2026 e, desde a v2.00, de 24/12/2026, também 2027.

**Alíquota de 2027 em nota de 2026.** A lei fixa 0,1% de IBS e 0,9% de CBS para 2026, mas a NT 2025.002 v1.62, de 24/12/2026, manda aceitar em produção, até 28/02/2027, tanto as alíquotas de 2026 quanto as de 2027: IBS estadual de 0,1% ou 0,05%, IBS municipal de 0% ou 0,05% e CBS de 0,9% ou 10,4%. Por isso, cada uma dessas alíquotas de 2027 gera aviso, e não erro. Uma alíquota que não é de nenhum dos dois anos continua erro.

A aceitação está na Observação 1 do cronograma, na exceção 4 das regras UB18-10 e UB37-10 e na exceção 7 da UB56-20. A UB56-10, própria da CBS de 2025 e 2026, não foi reescrita e ainda pede 0,9%. O aviso da CBS diz isso.

Mesmo nos casos de erro, a alíquota diferente é aviso quando a tabela oficial traz o `cClassTrib` como "Sem alíquota" e, na CBS de 2027, em nota de homologação (`tpAmb` = 2). Sai como não conferida na nota de homologação de 2026 e quando a NT dispensa a finalidade ou o regime dessa conferência (regras UB18-10, UB37-10, UB56-10 e UB56-20). Nos códigos de tributação regular, a alíquota do item deve ser zero, e a de 2027 não é aceita.

**Compra governamental, de 01/03/2027 a 31/12/2028** (arts. 372 e 473; NT, regras UB18-20, UB37-20 e UB56-20):

| Comprador (`tpEnteGov`) | `pIBSUF` | `pIBSMun` | `pCBS` em 2027 |
| --- | --- | --- | --- |
| 1 — União | 0% | 0% | 10,5% |
| 2 — Estado e 3 — Distrito Federal | 0,1% | 0% | 10,4% |
| 4 — Município | 0% | 0,1% | 10,4% |

A divergência é aviso, porque a nota não informa se a compra foi presencial e com dispensa de licitação (art. 473, § 2º). Em compra de consórcio público (5) e do Comitê Gestor do IBS (6), a lei e a NT indicam alíquotas diferentes, e nada é comparado.

Sem alíquota oficial para comparar, a nota recebe uma única ocorrência de não conferido.

### Notas de 01/01 a 28/02/2027 (texto provisório)

O calendário de 2027 está em discussão no STF (ADIs 8.053 e 8.071). O acordo homologado em 21/12/2026 adia a cobrança para 01/03/2027, mas ainda depende de referendo do plenário. A NT 2025.002 v1.62 manda aceitar até 28/02/2027 tanto as alíquotas de 2026 quanto as de 2027.

O Comunicado Conjunto RFB/CGIBS de 23/12/2026 orienta destacar, desde 01/01/2027, 10,4% de CBS e 0,1% de IBS, aplicando eventuais redutores. Também diz que o cronograma está mantido, inclusive para o que começa em 01/01/2027. O comunicado orienta, mas não cria obrigação, e a alíquota ainda aguarda ato da Receita Federal e do CGIBS. Por isso, nesse bimestre:

- nenhuma alíquota nominal é comparada, e a nota tributada recebe uma única ocorrência de não conferido, com essa explicação;
- importação sem `IBSCBS` e monofásica sem `gIBSCBSMono` saem como não conferido, e não erro. A partir de 01/03/2027, são erro;
- as demais conferências continuam, sem citar a multa do art. 341-F nem as regras de transição de 2027.

O período e os textos ficam em `src/rules/postponement.ts`, para que a decisão do plenário seja refletida em um só lugar.

Limites da conferência de `CR004` e `CR005`:

- No diferimento, a presença do grupo e o valor (`vDif`) são conferidos. O percentual (`pDif`) não é: o cálculo usa o da nota, e o percentual sai como não conferido.
- A redução da base (`gRedBC`) não é conferida: o cálculo usa a da nota.
- Quando falta o `gDif` exigido pelo `CST`, a falta é apontada, mas o valor daquele tributo não é recalculado.
- `gDevTrib` em nota emitida antes da proibição, ou sem `dhEmi` válida, sai como não conferido, e o valor declarado é aceito no cálculo.
- Se o `cCredPres` não existe na tabela oficial, não há como saber se `vCredPres` deve ser deduzido de `vIBS`: a dedução sai como não conferida, e `vIBS` só é apontado se não fechar nem com a dedução nem sem ela.
- A base de cálculo (`vBC`) é aceita como declarada, e em compra governamental a destinação da alíquota ao ente comprador (LC 214/2025, art. 473) é conferida só na alíquota (`CR007`); o conteúdo de `gTribCompraGov` não é.
- Se o `CST` e o `cClassTrib` não formam um par válido (`CR002` e `CR003`), o percentual de redução não é comparado com a tabela.

Cada achado cita só os artigos que sustentam aquela conferência. A multa do art. 341-F, por exemplo, só aparece quando o imposto foi declarado a menor. Chamados sem argumento, `buildCr004LegalBasis()` e `buildCr005LegalBasis()` devolvem tudo o que a regra pode citar.

## Regras da NFS-e nacional

| Regra | O que confere |
| --- | --- |
| `CR101` | Presença do grupo `IBSCBS`, com base, alíquotas e valores quando o `CST` tem tributação, em nota com competência a partir de 01/10/2026 e serviço da lista da LC 116/2003 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, III, "d"). |
| `CR102` | Existência e vigência do `CST` na data de competência (`dCompet`). Fora de vigência é aviso. |
| `CR103` | Existência, compatibilidade com o `CST`, permissão de uso na NFS-e e vigência do `cClassTrib` em `dCompet`. Fora de vigência é aviso. |
| `CR104` | CBS: percentual de redução comparado à tabela oficial, alíquota efetiva e `vCBS`. |
| `CR105` | IBS estadual e municipal: as mesmas conferências da `CR104`, com `vIBSUF` e `vIBSMun`. |
| `CR106` | `vIBSTot` = `vIBSUF` + `vIBSMun`, e `vTotNF` = `vLiq`, porque em 2026 o IBS e a CBS ainda não são somados ao total. A diferença em `vTotNF` é aviso, porque só o Anexo I a prevê. |
| `CR107` | Alíquotas nominais de 2026: 0,1% de IBS estadual, 0% de IBS municipal e 0,9% de CBS. Com `cClassTrib` de regime específico, como serviços financeiros e planos de saúde, a diferença é aviso: a lei aplica as mesmas alíquotas (LC 214/2025, art. 348, III, "b"), mas a tabela oficial não traz a do código. Em nota de homologação, sai como não conferida. |
| `CR108` | Base de 2026: valor do serviço, menos desconto incondicional, ISS, PIS e COFINS (LC 214/2025, art. 12, § 2º). |
| `CR109` | NBS (`cNBS`) prevista na lei para dois `cClassTrib`: as do Anexo III da LC 214/2025 no `200029` (saúde, art. 130) e a `1.2205.12.00` no `200041` (educação desportiva, art. 141, I). É sempre aviso (`severity: "warning"`): os códigos não combinam, mas a nota não mostra qual está errado. |

Os valores de IBS e CBS, inclusive `vIBSTot`, têm tolerância de R$ 0,01. A base e o `vTotNF` são comparados sem tolerância. O imposto é recalculado sobre a base informada: o efeito de uma base errada não entra nas somas de diferença, e `describeBatchImpact()` avisa.

**Escopo:** leiautes 1.01 e 1.02, prestador do regime regular (`opSimpNac` = 1) e competência de 01/01 a 31/12/2026. Fora dele, a nota sai só como não conferida, com o motivo: Simples Nacional, MEI, outra competência, nota transcrita de prefeitura, avulsa ou emitida por decisão judicial, emitida pelo tomador ou intermediário, de débito ou crédito, de compra governamental, de imóvel ou condomínio, com `cClassTrib` em que as tabelas oficiais divergem (`011001` e `011005`) e versão de leiaute desconhecida.

**Falta do grupo não conferida, e não erro (`CR101`):** competência anterior a 01/10/2026; homologação; `cTribNac` inválido; subitens 1.03, 1.05, 1.09 e 16.01 e operações fora da lista, que têm data própria; serviços que podem ser registrados na DeRE (item 15 e subitens 4.22, 4.23, 5.09, 19.01 e 25.03); nota com intermediário ou de intermediação (item 10), que pode ser de plataforma digital; e emitente sem CNPJ, que pode ser nanoempreendedor (LC 214/2025, art. 26, IV).

**Base não conferida (`vBC`):** há dedução, repasse, reembolso ou outro ajuste; falta o ISS; ou o PIS e a COFINS estão ausentes, retidos ou ambíguos. Descontos e tributos maiores que o valor do serviço são aviso.

**NBS não conferida (`cNBS`):** nos `cClassTrib` `200028`, `200038`, `200039`, `200043` e `200044`, a lei não informa a NBS de parte dos serviços. NBS fora da lista não prova nada, e a nota recebe `NOT_CHECKED`. O mesmo vale para o `200029` com a NBS `1.2201.11.00` (creche) ou `1.2303.00.00` (vulnerabilidade social): o Anexo III da lei não as traz, mas o Anexo VIII da NFS-e, preliminar e sem força de regra, liga as duas a esse código. Nota sem `cNBS`, ou com ela fora dos nove dígitos do esquema, não recebe apontamento da `CR109`. Nos demais `cClassTrib`, a NBS não é comparada. O motivo está em [docs/fontes-correlacao-nfse.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/fontes-correlacao-nfse.md).

**Valores não conferidos:** diferimento, tributação regular (`gTribRegular`), crédito presumido, operação com a Zona Franca de Manaus (`indZFMALC`) e códigos de transferência, ajuste ou estorno de crédito.

As fontes, com data e hash, e as dúvidas em aberto estão em [docs/fontes-nfse.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/fontes-nfse.md).

## Relatório, impacto e resumo por tributo

O relatório em lote detalha até 200.000 ocorrências (`DEFAULT_BATCH_LIMITS.maxOccurrences`), somando achados e avisos; o excedente entra nas somas e nos contadores, e a omissão é informada em `omittedOccurrences`. Para conferir lotes grandes sem guardar todos os detalhes na memória, acumule as notas com `createBatchCollector()`.

`describeBatchImpact(report)` resume o impacto em reais do lote: linhas de IBS, CBS e total (líquida e absoluta, já formatadas), a frase que explica o número e o que ficou fora da soma (`caveats`). O site e a CLI usam os mesmos textos. A soma cobre só o valor do IBS e da CBS (`CR004` e `CR005` na NF-e; `CR104`, `CR105` e o `vIBSTot` da `CR106` na NFS-e), recalculado com a base e a alíquota informadas na nota, e só os achados com `severity: "error"`. `sumItemTaxDifferences(findings)` faz essa soma para uma nota; com `"warning"` no segundo parâmetro, soma à parte as diferenças que são só aviso.

O achado pode ser erro ou aviso (`severity`), conforme a condição, e não o código da regra. É aviso (`"warning"`) quando a fonte oficial não basta para erro: `IBSCBS` em NF-e de ajuste (`CR001`), código fora de vigência (`CR002`, `CR003`, `CR102` e `CR103`), totais `vBCIBSCBS` e `vCredPresCondSus` (`CR006`), `vTotNF` (`CR106`) e toda a `CR109`. Na NF-e, também depende da data de emissão: os achados da `CR001` à `CR006` que valem para qualquer data são erro só desde 01/01/2026, quando os campos passam a ter valor jurídico para os novos tributos (NT 2025.002), ou desde 02/02/2026, nas regras de ajuste de competência, estorno de crédito e crédito presumido da Zona Franca de Manaus. Antes disso, ou em nota sem data válida, são aviso, com o motivo na mensagem. O aviso não conta como divergência nem entra na soma do impacto: a nota que só tem avisos sai como `nao_conferido`, e `warningsCount` diz quantos achados da nota são aviso.

Em `notices`, `kind` diz se a ocorrência é aviso (`"warning"`) ou não conferido (`"unchecked"`). O campo é opcional em `AuditNotice`, e ausente vale `"unchecked"`: leia com `getNoticeKind(notice)`. No JSON, ele sempre vem preenchido. `warningNoticesCount`, em cada nota do relatório, diz quantos dos `noticesCount` são aviso. A situação da nota e as contagens do lote não separam os dois: sem divergência, ambos deixam a nota como `nao_conferido`.

Cada achado e cada aviso traz em `action` o que fazer. No achado, é a correção, e o código, o percentual ou o valor indicado vem da tabela oficial, da lei ou do recálculo. No aviso, é só o que conferir. Quando a resposta depende de algo fora da nota, o texto pede a confirmação. Mostre `ACTION_GUIDANCE` junto das ações: ela diz que o texto parte só dos dados da nota e não substitui a análise do contador.

Quando uma fonte oficial prevê rejeição para o problema, o achado a traz em `rejection`: `code`, `rule`, `source`, `status` e `productionSince`. Ela não afirma que a nota foi ou será rejeitada. `describeRejection(rejection)` dá o texto usado no site e na CLI. O campo `status` diz:

| `status` | Quando |
| --- | --- |
| `active` | a regra já estava em produção na emissão da nota |
| `inactive` | a regra só entra em produção depois da emissão, ou ainda não tem data certa |
| `undated` | não há data de produção localizada, como na NFS-e, ou a nota não tem data de emissão válida |
| `conflicting` | as fontes oficiais se contradizem, como na `E0855` da NFS-e e na 1307 a partir de 26/04/2027 |

O valor do imposto do item (`vIBSUF`, `vIBSMun` e `vCBS`) só traz a rejeição 1041, 1052 ou 1069 se também falhar na conta da NT, que usa a alíquota efetiva, o diferimento e a devolução informados na nota.

`groupByCause(invoiceReport)` agrupa os achados da nota por causa, com os avisos ligados a eles (`causes`), e devolve à parte os demais avisos (`otherNotices`). Só se juntam ocorrências do mesmo item com relação registrada, e cada uma aparece uma única vez: a soma do `impact` das causas é o impacto da nota. Use os objetos que a auditoria devolveu. Achado copiado ou lido de um JSON perde a ligação e fica em causa própria; no JSON do relatório, as causas já vêm prontas em `causes`. `describeCauseImpact` e `describeFindingComparison` dão os textos usados no site e na CLI, e `getExpectedKind(finding)` diz se `expected` é um valor (`value`) ou só o que a regra aceita (`criterion`, em CST, cClassTrib e NBS).

`splitLegalCitations(texto)` separa uma fundamentação ou mensagem em trechos e põe em `link` a URL da fonte oficial de cada citação: artigos e anexos da LC 214/2025, NT 2025.002, NT 2026.005, Informes Técnicos do manifesto, Atos Conjuntos nº 4, nº 7, nº 12 e nº 27/2026, Resolução do Senado nº 61/2026, LC 116/2003, LC 227/2026 e, na NFS-e, Anexos I e VIII, NT 007, NT 009 e seu cronograma, e comunicados do Comitê Gestor. As URLs vêm de uma lista conferida, nunca do XML, e só apontam para os domínios de `OFFICIAL_SOURCE_HOSTS`. Artigo sem âncora no Planalto ou versão fora da lista fica sem `link`. Ao citar uma versão nova da NT, atualize a lista em `src/legal-sources.ts`: até lá, a citação aparece como texto. Todo aviso da NFS-e declara a fonte ou o motivo de não ter link em `src/rules/nfse/notices.ts`.

`auditXml(xml).taxes` traz um resumo do IBS e outro da CBS, com a base, as alíquotas, o valor destacado e o recalculado, somados dos itens na NF-e. A NFS-e, que não tem itens, conta como um só. O campo `status` de cada um diz:

| `status` | Quando |
| --- | --- |
| `conforme` | nenhum achado nem aviso atinge o tributo |
| `divergencia` | há erro, e o tributo foi todo conferido |
| `divergencia_parcial` | há erro, e parte do tributo não foi conferida |
| `aviso` | tudo foi conferido, não há erro, mas há achado ou `NOT_CHECKED` que é aviso |
| `nao_conferido_parcial` | não há erro, e parte do tributo não foi conferida |
| `nao_conferido` | não há erro, e nenhum item foi recalculado |

Achado ou aviso sem tributo próprio, como código inválido ou grupo ausente, atinge os dois. `getFindingScope(finding)` e `getNoticeScope(notice)` dizem que tributo cada um atinge e se ele é da nota inteira. `recalculatedCents` é `null` quando algum item não foi recalculado.

Fundamentação normativa: **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.62** (NF-e), Anexo I dos leiautes 1.01 e 1.02 (NFS-e) e tabelas oficiais embarcadas em `@audita-reforma/dados`.

## Escopo e aviso importante

Nesta versão, o motor cobre **NF-e (modelo 55)** e **NFS-e do padrão nacional**, esta no escopo descrito acima. Ainda não cobre NFC-e (modelo 65), NFS-e em formato próprio de prefeitura, CT-e nem o recálculo automático de grupos especiais (monofásico, tributação regular complementar, transferência/ajuste de crédito, Simples Nacional e ALC/ZFM — que saem como não conferido, sem falsos positivos). Se o XML for de outro documento, `auditXml` lança um `CoreError` cuja mensagem diz qual é, e `isOtherDocumentError(error.code)` devolve `true`.

O Audita Reforma é uma ferramenta open source de apoio à conferência técnica de documentos fiscais. Ele **não substitui a análise do contador**, não constitui consultoria ou parecer contábil e **não substitui a validação oficial da SEFAZ**.
