# `@audita-reforma/core`

Motor puro de conferência fiscal do **Audita Reforma** para XMLs de **NF-e (modelo 55)**, regras `CR001` a `CR007`, e de **NFS-e do padrão nacional**, regras `CR101` a `CR108`, frente ao IBS e à CBS da Reforma Tributária.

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

`auditXml` escolhe a conferência pela raiz do XML. `auditNfeXml` e `auditNfseXml` aceitam só um dos documentos.

## Regras da NF-e

| Regra | O que confere |
| --- | --- |
| `CR001` | Presença do grupo `<IBSCBS>` e dos grupos que o `CST` e o `cClassTrib` exigem ou proíbem na tabela oficial (`gIBSCBS`, `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gCredPresIBSZFM`, `gTribRegular` e `gEstornoCred`), além de `gTribCompraGov` em compra governamental. Considera a finalidade (`finNFe`), o regime (`CRT`) e a data de emissão. Na dúvida sobre a exigência, gera aviso `NOT_CHECKED`, não erro: é o caso da importação e da tributação monofásica sem o grupo em notas emitidas até 28/02/2027. Também aponta `<IBSCBS>` informado em NF-e de ajuste (`finNFe=3`, a partir de 04/12/2026) ou de MEI (`CRT=4`, a partir de 30/10/2026). |
| `CR002` | Existência e vigência do `CST` na data de emissão (`dhEmi`) conforme tabela oficial. |
| `CR003` | Existência, compatibilidade com o `CST`, permissão de uso na NF-e (modelo 55) e vigência do `cClassTrib` em `dhEmi`. |
| `CR004` | CBS: redução de alíquota (`gRed`, com `pRedAliq` comparado à tabela oficial do `cClassTrib`), diferimento (`gDif`, conforme o `CST`, com recálculo de `vDif`), devolução de tributo (`gDevTrib`, proibida em notas emitidas a partir de 09/12/2026) e recálculo de `pAliqEfet` e `vCBS`, incluindo compra governamental (`gCompraGov/pRedutor`). |
| `CR005` | IBS da UF e do Município: as mesmas conferências da `CR004` (`gDevTrib` proibido a partir de 03/08/2026) e recálculo de `vIBSUF` e `vIBSMun`, incluindo compra governamental. `vIBS` é conferido contra `vIBSUF + vIBSMun` declarados no item, menos `vCredPres` quando `indDeduzCredPres = 1` (rejeição 1150). |
| `CR006` | Presença de `total/IBSCBSTot` quando algum item tem `IBSCBS` e totalizadores, inclusive o estorno de crédito, comparados à soma exata dos itens. Total ausente conta como zero; só `vBCIBSCBS` é opcional. |
| `CR007` | Alíquotas nominais (`pIBSUF`, `pIBSMun` e `pCBS`) comparadas com a lei e com a tabela oficial de alíquotas da CBS. É erro nas notas de 2026 e aviso nas demais; veja a tabela abaixo. |

Os valores recalculados têm tolerância de R$ 0,01. O `vIBS` do item e os totais da `CR006` são somas de valores declarados e são comparados sem tolerância.

Quando o próprio `<IBSCBS>` é indevido (NF-e de ajuste ou de MEI), a `CR001` gera um único achado por item. As regras `CR002` a `CR006` e os avisos abaixo não são aplicados à nota, porque a correção é retirar o grupo e os totais. Na devolução e no retorno por recusa emitidos por MEI, o grupo pode ser devido: a nota recebe um aviso, e as outras conferências continuam.

Avisos `NOT_CHECKED` que não dependem de uma regra:

- **Grupo presente, mas não recalculado:** `gIBSCBSMono`, `gTransfCred`, `gAjusteCompet`, `gTribSN`, `gCredPresIBSZFM`, `gTribRegular`, `gEstornoCred`, `gTribCompraGov`, `gALCZFMCBS` e `indTransicao408`.
- **Tag desconhecida (`naoReconhecido`):** tag que o esquema oficial não prevê em `IBSCBS`, `gIBSCBS`, `gIBSUF`, `gIBSMun`, `gCBS` ou `IBSCBSTot`.
- **Data de emissão (`dhEmi`):** ausente, ilegível ou inexistente no calendário. Sem ela, a vigência de `CST` e `cClassTrib` não é conferida.
- **Redutor de compra governamental (`pRedutor`):** diferente de 39,7% em notas emitidas de 01/03 a 31/12/2027 (Resolução do Senado Federal nº 61/2026, art. 2º). É aviso porque a compra pode estar nas exceções do art. 472, parágrafo único, da LC 214/2025: compra presencial com dispensa de licitação ou alíquota nacionalmente uniforme. A terceira exceção, do Simples Nacional e do MEI, é reconhecida pelo `CRT`: fornecedor fora do regime regular fica sem a comparação. De 2028 em diante, o redutor recebe aviso de não conferido, porque é fixado ano a ano e ainda não há percentual publicado; o de 2027 não é reutilizado.
- **Percentual de diferimento (`pDif`):** informado em `CST` que exige diferimento (510 e 515). As tabelas oficiais e a NT não trazem o percentual, e 100% não é presumido, porque o art. 138, § 3º, da LC 214/2025 limita o diferimento a uma parcela dos insumos. O cálculo usa o percentual da nota, e o aviso o mostra, um por item.
- **Redução da base (`gRedBC`):** grupo presente, mesmo vazio. A NT 2025.002 v1.61 só o admite na venda ou revenda de bens de capital usados, e o valor depende do valor líquido e do ano de aquisição do bem (LC 214/2025, arts. 406 e 407), que estão em outra nota. O cálculo usa a redução da nota, e o aviso a mostra, um por item. As rejeições 1308 a 1312 ainda não são apontadas.
- **`gRed` em compra governamental:** a NT 2025.002 v1.61 o exige mesmo em `CST` sem redução, com `pRedAliq` zero (regras UB26-20 e UB27-10, e equivalentes do Município e da CBS), e isso não gera achado. Em `CST` com redução, `pRedAliq` segue o percentual da tabela oficial, e zero é divergência.

### Alíquota nominal (`CR007`)

| Emissão | IBS (UF + Município) | CBS | Divergência |
| --- | --- | --- | --- |
| 2025 | 0,1% + 0% (NT 2025.002) | 0,9% (NT 2025.002) | aviso |
| 2026 | 0,1% + 0% (LC 214/2025, art. 343) | 0,9% (art. 346 e tabela do IT 2026.002) | **erro** |
| 01/01 a 28/02/2027 | não conferida | não conferida | aviso único |
| 01/03 a 31/12/2027 | 0,05% + 0,05% (art. 344) | 10,4%: referência de 10,5% da Resolução do Senado Federal nº 61/2026 menos 0,1 ponto percentual (art. 347) | aviso |
| 2028 | 0,05% + 0,05% (art. 344) | não conferida: aguarda resolução do Senado | aviso |
| 2029 em diante | não conferida | não conferida | aviso único |

A tabela oficial de alíquotas da CBS (IT 2026.002 v1.00) traz 2027 como "aguarda legislação". Quando ela trouxer o número, a divergência da CBS de 2027 passa a ser erro sem mudança na regra.

Mesmo em 2026, a divergência é aviso quando a nota é de homologação (`tpAmb` = 2), quando a NT dispensa a finalidade ou o regime dessa conferência (regras UB18-10, UB37-10 e UB56-10) ou quando a tabela oficial traz o `cClassTrib` como "Sem alíquota". Nos códigos de tributação regular, a alíquota do item deve ser zero.

**Compra governamental, de 01/03/2027 a 31/12/2028** (arts. 372 e 473; NT, regras UB18-20, UB37-20 e UB56-20):

| Comprador (`tpEnteGov`) | `pIBSUF` | `pIBSMun` | `pCBS` em 2027 |
| --- | --- | --- | --- |
| 1 — União | 0% | 0% | 10,5% |
| 2 — Estado e 3 — Distrito Federal | 0,1% | 0% | 10,4% |
| 4 — Município | 0% | 0,1% | 10,4% |

A divergência é aviso, porque a nota não informa se a compra foi presencial e com dispensa de licitação (art. 473, § 2º). Em compra de consórcio público (5) e do Comitê Gestor do IBS (6), a lei e a NT indicam alíquotas diferentes, e nada é comparado.

Sem alíquota oficial para comparar, a nota recebe um único aviso e fica, no mínimo, como não conferida.

### Notas de 01/01 a 28/02/2027 (texto provisório)

O calendário de 2027 está em discussão no STF (ADIs 8.053 e 8.071). O acordo homologado em 21/12/2026 adia a cobrança para 01/03/2027, mas ainda depende de referendo do plenário. A alíquota a destacar em janeiro e fevereiro aguarda ato da Receita Federal e do CGIBS, e a NT 2025.002 v1.61 ainda traz para 2027 alíquotas diferentes das de 2026. Por isso, nesse bimestre:

- nenhuma alíquota nominal é comparada, e a nota tributada recebe um único aviso, com essa explicação;
- importação sem `IBSCBS` e monofásica sem `gIBSCBSMono` geram aviso, e não erro. A partir de 01/03/2027, são erro;
- as demais conferências continuam, sem citar a multa do art. 341-F nem as regras de transição de 2027.

O período e os textos ficam em `src/rules/postponement.ts`, para que a decisão do plenário seja refletida em um só lugar.

Limites da conferência de `CR004` e `CR005`:

- No diferimento, a presença do grupo e o valor (`vDif`) são conferidos. O percentual (`pDif`) não é: o cálculo usa o da nota, e o item recebe aviso `NOT_CHECKED`.
- A redução da base (`gRedBC`) não é conferida: o cálculo usa a da nota, e o item recebe aviso `NOT_CHECKED`.
- Quando falta o `gDif` exigido pelo `CST`, a falta é apontada, mas o valor daquele tributo não é recalculado.
- `gDevTrib` em nota emitida antes da proibição, ou sem `dhEmi` válida, gera aviso `NOT_CHECKED`, e o valor declarado é aceito no cálculo.
- Se o `cCredPres` não existe na tabela oficial, não há como saber se `vCredPres` deve ser deduzido de `vIBS`: a nota recebe aviso, e `vIBS` só é apontado se não fechar nem com a dedução nem sem ela.
- A base de cálculo (`vBC`) é aceita como declarada, e em compra governamental a destinação da alíquota ao ente comprador (LC 214/2025, art. 473) é conferida só na alíquota (`CR007`); o conteúdo de `gTribCompraGov` não é.
- Se o `CST` e o `cClassTrib` não formam um par válido (`CR002` e `CR003`), o percentual de redução não é comparado com a tabela.

Cada achado cita só os artigos que sustentam aquela conferência. A multa do art. 341-F, por exemplo, só aparece quando o imposto foi declarado a menor. Chamados sem argumento, `buildCr004LegalBasis()` e `buildCr005LegalBasis()` devolvem tudo o que a regra pode citar.

## Regras da NFS-e nacional

| Regra | O que confere |
| --- | --- |
| `CR101` | Presença do grupo `IBSCBS`, com base, alíquotas e valores quando o `CST` tem tributação, em nota com competência a partir de 01/10/2026 e serviço da lista da LC 116/2003 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, III, "d"). |
| `CR102` | Existência e vigência do `CST` na data de competência (`dCompet`). |
| `CR103` | Existência, compatibilidade com o `CST`, permissão de uso na NFS-e e vigência do `cClassTrib` em `dCompet`. |
| `CR104` | CBS: percentual de redução comparado à tabela oficial, alíquota efetiva e `vCBS`. |
| `CR105` | IBS estadual e municipal: as mesmas conferências da `CR104`, com `vIBSUF` e `vIBSMun`. |
| `CR106` | `vIBSTot` = `vIBSUF` + `vIBSMun`, e `vTotNF` = `vLiq`, porque em 2026 o IBS e a CBS ainda não são somados ao total. |
| `CR107` | Alíquotas nominais de 2026: 0,1% de IBS estadual, 0% de IBS municipal e 0,9% de CBS. É aviso em nota de homologação ou com `cClassTrib` que não usa a alíquota padrão. |
| `CR108` | Base de 2026: valor do serviço, menos desconto incondicional, ISS, PIS e COFINS (LC 214/2025, art. 12, § 2º). |

Os valores de IBS e CBS, inclusive `vIBSTot`, têm tolerância de R$ 0,01. A base e o `vTotNF` são comparados sem tolerância. O imposto é recalculado sobre a base informada: o efeito de uma base errada não entra nas somas de diferença, e `describeBatchImpact()` avisa.

**Escopo:** leiautes 1.01 e 1.02, prestador do regime regular (`opSimpNac` = 1) e competência de 01/01 a 31/12/2026. Fora dele, a nota recebe só avisos `NOT_CHECKED`, com o motivo: Simples Nacional, MEI, outra competência, nota transcrita de prefeitura, avulsa ou emitida por decisão judicial, emitida pelo tomador ou intermediário, de débito ou crédito, de compra governamental, de imóvel ou condomínio, com `cClassTrib` em que as tabelas oficiais divergem (`011001` e `011005`) e versão de leiaute desconhecida.

**Falta do grupo com aviso, e não erro (`CR101`):** competência anterior a 01/10/2026; homologação; `cTribNac` inválido; subitens 1.03, 1.05, 1.09 e 16.01 e operações fora da lista, que têm data própria; serviços que podem ser registrados na DeRE (item 15 e subitens 4.22, 4.23, 5.09, 19.01 e 25.03); nota com intermediário ou de intermediação (item 10), que pode ser de plataforma digital; e emitente sem CNPJ, que pode ser nanoempreendedor (LC 214/2025, art. 26, IV).

**Base não conferida (`vBC`):** há dedução, repasse, reembolso ou outro ajuste; falta o ISS; ou o PIS e a COFINS estão ausentes, retidos ou ambíguos.

**Valores não conferidos:** diferimento, tributação regular (`gTribRegular`), crédito presumido, operação com a Zona Franca de Manaus (`indZFMALC`) e códigos de transferência, ajuste ou estorno de crédito.

As fontes, com data e hash, e as dúvidas em aberto estão em [docs/fontes-nfse.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/fontes-nfse.md).

## Relatório, impacto e resumo por tributo

O relatório em lote detalha até 200.000 ocorrências (`DEFAULT_BATCH_LIMITS.maxOccurrences`), somando achados e avisos; o excedente entra nas somas e nos contadores, e a omissão é informada em `omittedOccurrences`. Para conferir lotes grandes sem guardar todos os detalhes na memória, acumule as notas com `createBatchCollector()`.

`describeBatchImpact(report)` resume o impacto em reais do lote: linhas de IBS, CBS e total (líquida e absoluta, já formatadas), a frase que explica o número e o que ficou fora da soma (`caveats`). O site e a CLI usam os mesmos textos. A soma cobre só o valor do IBS e da CBS (`CR004` e `CR005` na NF-e; `CR104`, `CR105` e o `vIBSTot` da `CR106` na NFS-e), recalculado com a base e a alíquota informadas na nota.

Cada achado e cada aviso traz em `action` o que fazer. No achado, é a correção, e o código, o percentual ou o valor indicado vem da tabela oficial, da lei ou do recálculo. No aviso, é só o que conferir. Quando a resposta depende de algo fora da nota, o texto pede a confirmação. Mostre `ACTION_GUIDANCE` junto das ações: ela diz que o texto parte só dos dados da nota e não substitui a análise do contador.

`splitLegalCitations(texto)` separa uma fundamentação ou mensagem em trechos e põe em `link` a URL da fonte oficial de cada citação: artigos da LC 214/2025, NT 2025.002, NT 2026.005, Informes Técnicos do manifesto, Atos Conjuntos nº 4 e nº 7/2026, Resolução do Senado nº 61/2026, Anexo I da NFS-e e comunicados do Comitê Gestor da NFS-e. As URLs vêm de uma lista conferida, nunca do XML, e só apontam para os domínios de `OFFICIAL_SOURCE_HOSTS`. Artigo sem âncora no Planalto ou versão fora da lista fica sem `link`. Ao citar uma versão nova da NT, atualize a lista em `src/legal-sources.ts`: até lá, a citação aparece como texto.

`auditXml(xml).taxes` traz um resumo do IBS e outro da CBS, com a base, as alíquotas, o valor destacado e o recalculado, somados dos itens na NF-e. A NFS-e, que não tem itens, conta como um só. O campo `status` de cada um diz:

| `status` | Quando |
| --- | --- |
| `conforme` | nenhum achado nem aviso atinge o tributo |
| `divergencia` | há achado, e o tributo foi todo conferido |
| `divergencia_parcial` | há achado, e parte do tributo não foi conferida |
| `nao_conferido_parcial` | não há achado, e parte do tributo não foi conferida |
| `nao_conferido` | não há achado, e nenhum item foi recalculado |

Achado ou aviso sem tributo próprio, como código inválido ou grupo ausente, atinge os dois. `getFindingScope(finding)` e `getNoticeScope(notice)` dizem que tributo cada um atinge e se ele é da nota inteira. `recalculatedCents` é `null` quando algum item não foi recalculado.

Fundamentação normativa: **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.61** (NF-e), Anexo I dos leiautes 1.01 e 1.02 (NFS-e) e tabelas oficiais embarcadas em `@audita-reforma/dados`.

## Escopo e aviso importante

Nesta versão, o motor cobre **NF-e (modelo 55)** e **NFS-e do padrão nacional**, esta no escopo descrito acima. Ainda não cobre NFC-e (modelo 65), NFS-e em formato próprio de prefeitura, CT-e nem o recálculo automático de grupos especiais (monofásico, tributação regular complementar, transferência/ajuste de crédito, Simples Nacional e ALC/ZFM — que geram avisos `NOT_CHECKED` sem falsos positivos). Se o XML for de outro documento, `auditXml` lança um `CoreError` cuja mensagem diz qual é, e `isOtherDocumentError(error.code)` devolve `true`.

O Audita Reforma é uma ferramenta open source de apoio à conferência técnica de documentos fiscais. Ele **não substitui a análise do contador**, não constitui consultoria ou parecer contábil e **não substitui a validação oficial da SEFAZ**.
