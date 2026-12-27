import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ACTION_GUIDANCE, auditNfeXml, auditXml } from "../src/index.js";
import type { AuditNotice } from "../src/index.js";
import { FINDING_ACTIONS } from "../src/rules/actions.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { GIbsCbsOptions, NfeOptions } from "./nfe-builder.js";
import { auditItem, dev, dif, red } from "./support/tax-adjustment-xml.js";
import type { ItemXml } from "./support/tax-adjustment-xml.js";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const loadFixture = (name: string) =>
  fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8");

/** Nota de um item; por padrão, CST 000 com gIBSCBS e alíquotas de 2026. */
function nfe(options: Partial<NfeOptions> = {}, details: GIbsCbsOptions = {}): string {
  return buildNfe({ cst: "000", cClassTrib: "000001", inner: buildGIbsCbs(details), ...options });
}
const at = (date: string) => `${date}T12:00:00-03:00`;
const withoutIbsCbs = (options: Partial<NfeOptions> = {}, prod = "<CFOP>5102</CFOP>") =>
  nfe(options)
    .replace(/<IBSCBS>.*<\/IBSCBS>/, "")
    .replace("<CFOP>5102</CFOP>", prod);

/** Ações dos achados de um campo, escrito como no relatório, sem o prefixo do item. */
function findingActions(xml: string, field: string): readonly string[] {
  return auditNfeXml(xml)
    .findings.filter((finding) => finding.field.replace(/^IBSCBS\.(gIBSCBS\.)?(?=.)/, "") === field)
    .map(({ action }) => action);
}

function noticeActions(xml: string, group: AuditNotice["group"]): readonly string[] {
  return auditNfeXml(xml)
    .notices.filter((notice) => notice.group === group)
    .map(({ action }) => action);
}

const GOV = (entity: string, reducer: string) =>
  `<finNFe>1</finNFe><gCompraGov><tpEnteGov>${entity}</tpEnteGov><pRedutor>${reducer}</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>`;

describe("o que fazer — grupos (CR001)", () => {
  const MISSING =
    "Inclua o grupo IBS/CBS (IBSCBS) no item, com o CST e o cClassTrib da operação, e os totais da nota (IBSCBSTot).";

  it.each([
    ["2026-12-01", MISSING],
    [
      "2026-11-30",
      `${MISSING} Antes, confirme se o emitente é contribuinte do ICMS: se não for, a obrigação só começa em 01/12/2026.`,
    ],
  ])("IBSCBS ausente em nota de %s", (date, action) => {
    expect(findingActions(withoutIbsCbs({ issuedAt: at(date) }), "IBSCBS")).toEqual([action]);
  });

  it.each([
    [
      "2026-11-30",
      `${MISSING} Antes, confirme se o emitente é contribuinte do ICMS: se não for, a obrigação só começa em 01/12/2026. Confirme também se o emitente é pessoa física: se for, a obrigação só começa em 01/01/2027.`,
    ],
    [
      "2026-12-31",
      `${MISSING} Antes, confirme se o emitente é pessoa física: se for, a obrigação só começa em 01/01/2027.`,
    ],
    ["2027-01-01", MISSING],
  ])("IBSCBS ausente em nota de %s, com CNPJ", (date, action) => {
    const emit = "<CNPJ>00000000000191</CNPJ><CRT>3</CRT>";
    expect(findingActions(withoutIbsCbs({ issuedAt: at(date), emit }), "IBSCBS")).toEqual([action]);
  });

  it("IBSCBS indevido em nota de ajuste", () => {
    expect(findingActions(nfe({ ide: "<finNFe>3</finNFe>" }), "IBSCBS")).toEqual([
      "Confirme a finalidade da nota. Se for mesmo de ajuste, avalie retirar o grupo IBSCBS de todos os itens e também os totais (IBSCBSTot), como prevê a NT 2025.002. Se os totais ficarem sem nenhum item com IBSCBS, a nota pode ser rejeitada (rejeição 1118).",
    ]);
  });

  it.each([
    [
      "exigido pelo CST",
      nfe({ cst: "620", cClassTrib: "620001", inner: "", issuedAt: at("2027-03-15") }),
      "gIBSCBSMono",
      "Confirme o CST do item. Se o CST 620 estiver certo, inclua o grupo gIBSCBSMono (tributação monofásica), exigido pela tabela oficial. Se não, corrija o CST e o cClassTrib.",
    ],
    [
      "não admitido pelo CST",
      loadFixture("nfe-cr001-nao-tributada-com-gibscbs"),
      "gIBSCBS",
      "Confirme o CST do item. Se o CST 410 estiver certo, retire o grupo gIBSCBS (tributação de IBS/CBS), que a tabela oficial não admite para ele. Se não, corrija o CST e o cClassTrib.",
    ],
    [
      "exigido pelo cClassTrib",
      loadFixture("nfe-cr001-tributacao-regular-sem-grupo"),
      "gTribRegular",
      "Confirme o cClassTrib do item. Se o cClassTrib 550001 estiver certo, inclua o grupo gTribRegular (tributação regular), exigido pela tabela oficial. Se não, corrija o cClassTrib.",
    ],
    [
      "não admitido pelo cClassTrib",
      nfe({}, { extra: "<gTribRegular/>" }),
      "gTribRegular",
      "Confirme o cClassTrib do item. Se o cClassTrib 000001 estiver certo, retire o grupo gTribRegular (tributação regular), que a tabela oficial não admite para ele. Se não, corrija o cClassTrib.",
    ],
    [
      "de compra governamental, ausente",
      nfe({ ide: GOV("2", "0.0000") }),
      "gTribCompraGov",
      "Confirme se é compra governamental. Se for, inclua o grupo gTribCompraGov no item. Se não, retire o grupo gCompraGov do cabeçalho da nota.",
    ],
    [
      "de compra governamental, indevido",
      nfe({}, { extra: "<gTribCompraGov/>" }),
      "gTribCompraGov",
      "Confirme se é compra governamental. Se for, inclua o grupo gCompraGov no cabeçalho da nota. Se não, retire o grupo gTribCompraGov do item.",
    ],
  ])("grupo %s", (_label, xml, field, action) => {
    expect(findingActions(xml, field)).toEqual([action]);
  });
});

describe("o que fazer — códigos (CR002 e CR003)", () => {
  const CST = "Informe um CST da tabela oficial (IT 2025.002 v1.80) que corresponda à operação.";
  const CLASS =
    "Informe um cClassTrib da tabela oficial (IT 2025.002 v1.80) que corresponda à operação.";

  it.each([
    ["CST inexistente", "999", "999999", "CST", CST],
    [
      "CST inexistente, com cClassTrib válido",
      "999",
      "000001",
      "CST",
      `${CST} Para o cClassTrib 000001 da nota, a tabela indica o CST 000.`,
    ],
    ["cClassTrib inexistente", "000", "999999", "cClassTrib", CLASS],
    [
      "cClassTrib inexistente, com um só possível",
      "510",
      "999999",
      "cClassTrib",
      `${CLASS} Para o CST 510, o único admitido na NF-e é o 510001.`,
    ],
    [
      "cClassTrib inexistente, com três possíveis",
      "811",
      "999999",
      "cClassTrib",
      `${CLASS} Para o CST 811, os admitidos na NF-e são 811001, 811002 e 811003.`,
    ],
    [
      "cClassTrib de outro CST, com um só possível",
      "510",
      "200030",
      "cClassTrib",
      "Confirme qual código corresponde à operação. Se for o cClassTrib 200030, corrija o CST para 200, conforme a tabela oficial. Se for o CST 510, troque o cClassTrib: o único admitido na NF-e é o 510001.",
    ],
    [
      "cClassTrib de outro CST, com muitos possíveis",
      "000",
      "200030",
      "cClassTrib",
      "Confirme qual código corresponde à operação. Se for o cClassTrib 200030, corrija o CST para 200, conforme a tabela oficial. Se for o CST 000, troque o cClassTrib por um desse CST.",
    ],
    [
      "cClassTrib de outro CST, que não existe",
      "999",
      "000001",
      "cClassTrib",
      "Confirme se o cClassTrib 000001 corresponde à operação. Se corresponder, corrija o CST para 000, conforme a tabela oficial.",
    ],
  ])("%s", (_label, cst, cClassTrib, field, action) => {
    expect(findingActions(nfe({ cst, cClassTrib }), field)).toEqual([action]);
  });

  it("código ausente", () => {
    expect(findingActions(nfe().replace("<CST>000</CST>", ""), "CST")).toEqual([
      `${CST} Para o cClassTrib 000001 da nota, a tabela indica o CST 000.`,
    ]);
    expect(
      findingActions(nfe().replace("<cClassTrib>000001</cClassTrib>", ""), "cClassTrib"),
    ).toEqual([CLASS]);
  });

  it("cClassTrib não permitido na NF-e", () => {
    expect(findingActions(loadFixture("nfe-cr003-modelo-nao-permitido"), "cClassTrib")).toEqual([
      "Confirme a operação e o modelo do documento. Se a NF-e for o documento certo, troque o cClassTrib por um que a tabela oficial admita nela.",
    ]);
  });

  it("código fora de vigência", () => {
    const action = (name: string) =>
      `Confirme a data de emissão. Se estiver certa, troque o ${name} por um vigente em 15/12/2026, conforme a tabela oficial.`;
    expect(findingActions(nfe({ cst: "220", cClassTrib: "220001" }), "cClassTrib")).toContain(
      action("cClassTrib"),
    );
    // Nenhum CST da tabela atual tem fim de vigência.
    expect(FINDING_ACTIONS.outOfValidity("CST", "2026-12-15")).toBe(action("CST"));
  });
});

describe("o que fazer — redução, diferimento e valor (CR004 e CR005)", () => {
  const item = (overrides: Partial<ItemXml>): ItemXml => ({
    cst: "000",
    cClassTrib: "000001",
    uf: { rate: "0.1000", value: "1.00" },
    ibs: "1.00",
    cbs: { rate: "0.9000", value: "9.00" },
    ...overrides,
  });
  const actionsOf = (overrides: Partial<ItemXml>, field: string) =>
    auditItem(item(overrides))
      .findings.filter((finding) => finding.field === `IBSCBS.gIBSCBS.${field}`)
      .map(({ action }) => action);
  const cbs = (groups: string, value = "9.00") => ({ rate: "0.9000", groups, value });
  const REDUCED = { cst: "200", cClassTrib: "200030" };
  const DEFERRED = { cst: "510", cClassTrib: "510001" };
  const VALUE = (value: string) =>
    `Confira a base e a alíquota do item. Se estiverem certas, corrija o valor da CBS (vCBS) para ${value}.`;

  it.each<[string, Partial<ItemXml>, string, string]>([
    [
      "gRed ausente",
      REDUCED,
      "gCBS.gRed",
      "Confirme o CST e o cClassTrib. Se estiverem certos, inclua o grupo gRed da CBS com redução de 60,0000%, prevista na tabela oficial para o cClassTrib 200030.",
    ],
    [
      "gRed ausente, sem cClassTrib válido",
      { cst: "200", cClassTrib: "999999" },
      "gIBSUF.gRed",
      "Confirme o CST e o cClassTrib. Se o CST estiver certo, inclua o grupo gRed do IBS UF com a redução que a tabela oficial prevê para o cClassTrib.",
    ],
    [
      "gRed ausente em compra governamental",
      { govReduction: "0.0000" },
      "gCBS.gRed",
      "Confirme se é compra governamental. Se for, inclua o grupo gRed da CBS com pRedAliq de 0,0000% e a alíquota efetiva já com o redutor. Se não, retire o grupo gCompraGov do cabeçalho da nota.",
    ],
    [
      "gRed indevido",
      { cbs: cbs(red("60.0000", "0.3600"), "3.60") },
      "gCBS.gRed",
      "Confirme o CST do item. Se o CST 000 estiver certo, retire o grupo gRed da CBS. Se a operação tiver redução, corrija o CST e o cClassTrib.",
    ],
    [
      "pRedAliq divergente",
      { ...REDUCED, cbs: cbs(red("30.0000", "0.6300"), "6.30") },
      "gCBS.gRed.pRedAliq",
      "Confirme o cClassTrib. Se o 200030 estiver certo, corrija a redução da CBS (pRedAliq) para 60,0000%, conforme a tabela oficial.",
    ],
    [
      "pAliqEfet divergente",
      { ...REDUCED, cbs: cbs(red("60.0000", "0.4000"), "3.60") },
      "gCBS.gRed.pAliqEfet",
      "Confira a alíquota e a redução. Se estiverem certas, corrija a alíquota efetiva da CBS (pAliqEfet) para 0,3600%.",
    ],
    [
      "pAliqEfet divergente em compra governamental",
      { govReduction: "50.0000", cbs: cbs(red("0.0000", "0.9000")) },
      "gCBS.gRed.pAliqEfet",
      "Confira a alíquota, a redução e o redutor de compra governamental. Se estiverem certos, corrija a alíquota efetiva da CBS (pAliqEfet) para 0,4500%.",
    ],
    [
      "gDif ausente",
      DEFERRED,
      "gCBS.gDif",
      "Confirme o CST do item. Se o CST 510 estiver certo, inclua o grupo gDif da CBS com o percentual de diferimento da operação, que as tabelas oficiais não trazem. Se não, corrija o CST e o cClassTrib.",
    ],
    [
      "gDif indevido",
      { cbs: cbs(dif("100.0000", "9.00"), "0.00") },
      "gCBS.gDif",
      "Confirme o CST do item. Se o CST 000 estiver certo, retire o grupo gDif da CBS. Se houver diferimento, corrija o CST e o cClassTrib.",
    ],
    [
      "vDif divergente",
      { ...DEFERRED, cbs: cbs(dif("100.0000", "8.00"), "1.00") },
      "gCBS.gDif.vDif",
      "Confira a base, a alíquota e o percentual de diferimento. Se estiverem certos, corrija o valor do diferimento da CBS (vDif) para R$ 9,00.",
    ],
    [
      "gDevTrib proibido",
      { cbs: cbs(dev("1.00"), "8.00") },
      "gCBS.gDevTrib",
      "Retire o grupo gDevTrib da CBS, proibido na NF-e desde 09/12/2026 (NT 2025.002), e refaça o valor do imposto.",
    ],
    ["valor divergente", { cbs: cbs("", "9.50") }, "gCBS.vCBS", VALUE("R$ 9,00")],
    [
      "valor divergente do IBS",
      { uf: { rate: "0.1000", value: "2.00" }, ibs: "2.00" },
      "gIBSUF.vIBSUF",
      "Confira a base e a alíquota do item. Se estiverem certas, corrija o valor do IBS UF (vIBSUF) para R$ 1,00.",
    ],
    [
      "valor divergente, com diferimento",
      { ...DEFERRED, cbs: cbs(dif("50.0000", "4.50"), "9.00") },
      "gCBS.vCBS",
      "Confira a base, a alíquota e o diferimento do item. Se estiverem certos, corrija o valor da CBS (vCBS) para R$ 4,50.",
    ],
    [
      "valor divergente, com redutor de compra governamental",
      { govReduction: "50.0000", cbs: cbs(red("0.0000", "0.4500"), "9.00") },
      "gCBS.vCBS",
      "Confira a base, a alíquota e o redutor de compra governamental do item. Se estiverem certos, corrija o valor da CBS (vCBS) para R$ 4,50.",
    ],
    [
      "total do IBS do item",
      { ibs: "1.50" },
      "vIBS",
      "Corrija o total do IBS do item (vIBS) para R$ 1,00, soma das parcelas da UF e do Município. Se alguma parcela mudar, refaça a soma.",
    ],
  ])("%s", (_label, overrides, field, action) => {
    expect(actionsOf(overrides, field)).toEqual([action]);
  });

  it("valor divergente, com redução da base", () => {
    const xml = nfe({}, { cbsValue: "9.00" }).replace(
      "<vBC>1000.00</vBC>",
      "<vBC>1000.00</vBC><gRedBC><vRedBCCBS>500.00</vRedBCCBS></gRedBC>",
    );
    expect(findingActions(xml, "gCBS.vCBS")).toEqual([
      "Confira a base, a redução da base e a alíquota do item. Se estiverem certas, corrija o valor da CBS (vCBS) para R$ 4,50.",
    ]);
  });

  it("total do IBS do item, com crédito presumido deduzido", () => {
    const credit =
      "<gCredPresOper><vBCCredPres>1000.00</vBCCredPres><cCredPres>04</cCredPres><gIBSCredPres><pCredPres>0.0100</pCredPres><vCredPres>0.10</vCredPres></gIBSCredPres></gCredPresOper>";
    const xml = nfe({ inner: buildGIbsCbs({ ibsValue: "1.00" }) + credit });
    expect(findingActions(xml, "vIBS")).toEqual([
      "Corrija o total do IBS do item (vIBS) para R$ 0,90, soma das parcelas da UF e do Município, menos o crédito presumido. Se alguma parcela mudar, refaça a soma.",
    ]);
  });
});

describe("o que fazer — totais e alíquota (CR006 e CR007)", () => {
  it("totais ausentes, divergentes e não informados", () => {
    const actions = (name: string, field: string) => findingActions(loadFixture(name), field);
    expect(actions("nfe-cr006-nao-tributada-sem-total", "IBSCBSTot")).toEqual([
      "Inclua os totais de IBS e CBS (IBSCBSTot), com a soma dos itens.",
    ]);
    expect(actions("nfe-cr006-total-divergente", "IBSCBSTot.gCBS.vCBS")).toEqual([
      "Corrija o total da CBS (vCBS) para R$ 1,80, soma dos itens. Se algum item mudar, refaça a soma.",
    ]);
    expect(actions("nfe-cr006-total-vazio", "IBSCBSTot.gCBS.vCBS")).toEqual([
      "Inclua o total da CBS (vCBS), de R$ 9,00, soma dos itens. Se algum item mudar, refaça a soma.",
    ]);
  });

  it("alíquota de 2026 errada, com a fonte", () => {
    expect(findingActions(nfe({}, { cbsRate: "1.0000" }), "gCBS.pCBS")).toEqual([
      "Confirme o cClassTrib. Se estiver certo, corrija a alíquota da CBS (pCBS) para 0,9000% (LC 214/2025, art. 346) e refaça o valor do imposto.",
    ]);
    const regular = nfe({ cst: "550", cClassTrib: "550001" }, { extra: "<gTribRegular/>" });
    expect(findingActions(regular, "gCBS.pCBS")).toEqual([
      "Confirme o cClassTrib. Se estiver certo, corrija a alíquota da CBS (pCBS) para 0,0000%, porque o cClassTrib exige tributação regular, e refaça o valor do imposto.",
    ]);
  });
});

describe("o que fazer — avisos de grupo ausente ou de proibição incerta", () => {
  const STF = " Acompanhe a decisão do STF sobre a data da obrigação.";
  const CONSIDER_GROUP =
    "avalie informar o grupo nas próximas notas, como indica a orientação da Receita Federal e do CGIBS.";
  const NO_CFOP = "Confira o CFOP do item e se a operação é importação.";
  const IMPORT = "Confirme se a operação é importação de bens materiais.";
  const SUPPLY =
    "Compare com o item da nota de fornecimento referenciada: o grupo deve espelhar o dela.";
  const ORIGIN = "Compare o item com a nota de origem e confira se ela trazia esse grupo.";
  const BAN =
    "Confirme a data de emissão, a finalidade da nota e o regime do emitente, e se o grupo era admitido nessa data.";
  const MONO =
    "Confira se o item é combustível da tributação monofásica e se a nota é anterior ao início da obrigação.";
  const monophasic = (options: Partial<NfeOptions>) =>
    nfe({ cst: "620", cClassTrib: "620001", inner: "", ...options });

  it.each<[string, string, AuditNotice["group"], string]>([
    [
      "um dado inválido",
      withoutIbsCbs({ emit: "" }),
      "IBSCBS",
      "Confira este dado no XML: CRT. Depois, verifique se o grupo é exigido.",
    ],
    [
      "dois dados inválidos",
      withoutIbsCbs({ emit: "", issuedAt: null }),
      "IBSCBS",
      "Confira estes dados no XML: dhEmi, CRT. Depois, verifique se o grupo é exigido.",
    ],
    [
      "fontes divergentes",
      withoutIbsCbs({ issuedAt: at("2026-08-02") }),
      "IBSCBS",
      "Confira o Ato Conjunto RFB/CGIBS nº 4/2026 e a NT 2025.002 e defina o critério para as notas desse período.",
    ],
    [
      "devolução",
      withoutIbsCbs({ ide: "<finNFe>4</finNFe>" }),
      "IBSCBS",
      "Confira a data de emissão da nota referenciada e se ela trazia o grupo IBS/CBS.",
    ],
    [
      "retorno por recusa",
      withoutIbsCbs({ ide: "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>" }),
      "IBSCBS",
      SUPPLY,
    ],
    [
      "código da ANP",
      loadFixture("nfe-cr001-combustivel-sem-ibscbs"),
      "IBSCBS",
      "Confira se o combustível está na tabela oficial de tributação monofásica.",
    ],
    ["CFOP inválido", withoutIbsCbs({}, ""), "IBSCBS", NO_CFOP],
    [
      "CFOP inválido no bimestre adiado",
      withoutIbsCbs({ issuedAt: at("2027-01-15") }, ""),
      "IBSCBS",
      NO_CFOP + STF,
    ],
    ["importação em 2026", withoutIbsCbs({}, "<CFOP>3102</CFOP>"), "IBSCBS", IMPORT],
    [
      "importação no bimestre adiado",
      withoutIbsCbs({ issuedAt: at("2027-01-15") }, "<CFOP>3102</CFOP>"),
      "IBSCBS",
      `${IMPORT} Se for, ${CONSIDER_GROUP}${STF}`,
    ],
    [
      "Simples com regime regular no bimestre adiado",
      withoutIbsCbs({
        issuedAt: at("2027-01-15"),
        emit: "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>",
      }),
      "IBSCBS",
      `Confirme no Portal do Simples Nacional se o emitente optou pelo regime regular de IBS e CBS. Se optou, ${CONSIDER_GROUP}${STF}`,
    ],
    [
      "gIBSCBS em devolução",
      nfe({ inner: "", ide: "<finNFe>4</finNFe>" }),
      "gIBSCBS",
      ORIGIN,
    ],
    [
      "gIBSCBS no Simples Nacional",
      nfe({ inner: "", emit: "<CRT>1</CRT>", issuedAt: at("2027-02-28") }),
      "gIBSCBS",
      "Confirme com o emitente o regime de IBS/CBS e se o grupo do Simples (gTribSN) é devido.",
    ],
    [
      "gIBSCBS em 2025",
      nfe({ inner: "", issuedAt: at("2025-12-15") }),
      "gIBSCBS",
      "Confira se o CST corresponde à operação. Em 2025, o preenchimento era facultativo.",
    ],
    ["gIBSCBSMono em devolução", monophasic({ ide: "<finNFe>4</finNFe>" }), "gIBSCBSMono", ORIGIN],
    ["gIBSCBSMono em 2026", monophasic({}), "gIBSCBSMono", MONO],
    [
      "gIBSCBSMono no bimestre adiado",
      monophasic({ issuedAt: at("2027-01-15") }),
      "gIBSCBSMono",
      `Confira se o item é combustível da tributação monofásica. Se for, ${CONSIDER_GROUP}${STF}`,
    ],
    [
      "IBSCBS em nota de ajuste antiga",
      nfe({ ide: "<finNFe>3</finNFe>", issuedAt: at("2026-12-03") }),
      "IBSCBS",
      BAN,
    ],
    ["IBSCBS em nota de MEI antiga", nfe({ emit: "<CRT>4</CRT>", issuedAt: at("2026-10-29") }), "IBSCBS", BAN],
    [
      "IBSCBS em devolução de MEI",
      nfe({ emit: "<CRT>4</CRT>", ide: "<finNFe>4</finNFe>" }),
      "IBSCBS",
      SUPPLY,
    ],
  ])("%s", (_label, xml, group, action) => {
    expect(noticeActions(xml, group)).toEqual([action]);
  });

  it("gEstornoCred em nota de débito por perda em estoque", () => {
    const reversal =
      "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>1.00</vCBSEstCred></gEstornoCred>";
    const xml = nfe({
      ide: "<finNFe>6</finNFe><tpNFDebito>07</tpNFDebito>",
      inner: buildGIbsCbs() + reversal,
    });
    expect(noticeActions(xml, "gEstornoCred")).toContain(
      "Confirme se a nota é de débito por perda em estoque e se o cClassTrib corresponde à operação.",
    );
  });
});

describe("o que fazer — avisos de valor, alíquota e dado não conferido", () => {
  const RATES_2027 = { ibsUfRate: "0.0500", ibsMunRate: "0.0500", cbsRate: "10.4000" };
  const UNPUBLISHED = "Confira a nota de novo quando o percentual oficial de 2028 for publicado.";
  const withBaseReduction = (group: string) =>
    nfe().replace("<vBC>1000.00</vBC>", `<vBC>1000.00</vBC>${group}`);

  it.each<[string, string, AuditNotice["group"], string]>([
    [
      "grupo especial",
      nfe({ cst: "620", cClassTrib: "620001", inner: "<gIBSCBSMono/>" }),
      "gIBSCBSMono",
      "Confira manualmente os valores de tributação monofásica (gIBSCBSMono).",
    ],
    [
      "total de grupo especial sem item",
      nfe({ total: "<IBSCBSTot><gMono/></IBSCBSTot>" }),
      "gIBSCBSMono",
      "Confira se algum item deveria trazer tributação monofásica (gIBSCBSMono) ou se o total foi informado por engano.",
    ],
    [
      "tag não prevista",
      nfe({}, { extra: "<xNova/>" }),
      "naoReconhecido",
      "Confira com o responsável pelo sistema emissor o nome e a posição dessas tags no XML.",
    ],
    [
      "data de emissão",
      nfe({ issuedAt: null }),
      "dhEmi",
      "Confira a data de emissão no XML autorizado e, com ela, a vigência do CST e do cClassTrib.",
    ],
    [
      "crédito presumido fora da tabela",
      nfe({
        inner: `${buildGIbsCbs()}<gCredPresOper><vBCCredPres>1.00</vBCCredPres><cCredPres>99</cCredPres></gCredPresOper>`,
      }),
      "cCredPres",
      "Confira o código do crédito presumido na tabela oficial e se vCredPres deve ser deduzido do vIBS.",
    ],
    [
      "gDevTrib antes da proibição",
      nfe({ issuedAt: at("2026-12-08") }).replace("<vCBS>", `${dev("0.00")}<vCBS>`),
      "gDevTrib",
      "Confirme com o emitente a origem e o valor da devolução de tributo.",
    ],
    [
      "gRedBC",
      withBaseReduction("<gRedBC><vRedBCCBS>1.00</vRedBCCBS></gRedBC>"),
      "gRedBC",
      "Confirme se é venda ou revenda de bem de capital usado e compare a redução com os dados da nota de aquisição.",
    ],
    [
      "gRedBC sem valor",
      withBaseReduction("<gRedBC/>"),
      "gRedBC",
      "Confirme se é venda ou revenda de bem de capital usado e se há redução a informar.",
    ],
    [
      "pDif com cClassTrib de outro CST",
      nfe({ cst: "510", cClassTrib: "515001" }).replace("<vCBS>", `${dif("0.0000", "0.00")}<vCBS>`),
      "pDif",
      "Confirme com o emitente o percentual de diferimento e a regra que o define.",
    ],
    [
      "alíquota diferente da prevista",
      nfe({ issuedAt: at("2027-06-15") }, { ...RATES_2027, ibsUfRate: "0.1000" }),
      "pIBSUF",
      "Confira por que a alíquota do IBS UF não é 0,0500%, a prevista na legislação.",
    ],
    [
      "alíquota diferente da que a NT prevê",
      nfe(
        { cst: "550", cClassTrib: "550001", issuedAt: at("2027-06-15") },
        { ...RATES_2027, extra: "<gTribRegular/>" },
      ),
      "pCBS",
      "Confira por que a alíquota da CBS não é 0,0000%, a prevista na NT 2025.002.",
    ],
    [
      "compra governamental",
      nfe({ ide: GOV("2", "39.7000"), issuedAt: at("2027-06-15") }, { ...RATES_2027, cbsRate: "9.0000" }),
      "pCBS",
      "Confirme se a compra foi presencial e com dispensa de licitação. Se não foi, confira por que a alíquota da CBS não é 10,4000%.",
    ],
    [
      "finalidade dispensada",
      nfe({ ide: "<finNFe>4</finNFe>", issuedAt: at("2027-06-15") }, { ...RATES_2027, cbsRate: "9.0000" }),
      "pCBS",
      "Compare a alíquota com a da nota de origem ou com o regime do emitente.",
    ],
    [
      "homologação em 2026",
      nfe({ ide: "<tpAmb>2</tpAmb><finNFe>1</finNFe>" }, { cbsRate: "10.4000" }),
      "pCBS",
      "Confira se o teste usou de propósito a alíquota de 2027. Em produção, a prevista para 2026 é 0,9000%.",
    ],
    [
      "alíquota de 2027 em nota de 2026",
      nfe({}, { cbsRate: "10.4000" }),
      "pCBS",
      "Confira se o emitente usou de propósito a alíquota de 2027. A prevista para a data desta nota é 0,9000%.",
    ],
    [
      "bimestre adiado",
      nfe({ issuedAt: at("2027-01-15") }),
      "pCBS",
      "Compare a alíquota da nota com a orientação da Receita Federal e do CGIBS, considerando as reduções e as regras próprias da operação. Acompanhe a decisão do STF e o ato que ainda falta. Depois, confira a nota de novo.",
    ],
    ["alíquota não publicada", nfe({ issuedAt: at("2028-06-15") }, RATES_2027), "pCBS", UNPUBLISHED],
    [
      "redutor não publicado",
      nfe({ ide: GOV("2", "39.7000"), issuedAt: at("2028-06-15") }),
      "pRedutor",
      UNPUBLISHED,
    ],
    [
      "consórcio público",
      nfe({ ide: GOV("5", "39.7000"), issuedAt: at("2027-06-15") }),
      "pCBS",
      "Confirme com o comprador a alíquota aplicada: a lei e a NT divergem nesse caso.",
    ],
    [
      "ente comprador inválido",
      nfe({ ide: GOV("9", "39.7000"), issuedAt: at("2027-06-15") }),
      "pCBS",
      "Confirme qual é o ente comprador (tpEnteGov) e confira a alíquota prevista para ele.",
    ],
    [
      "redutor diferente do fixado",
      nfe({ ide: GOV("2", "25.0000"), issuedAt: at("2027-06-15") }),
      "pRedutor",
      "Confirme se a compra foi presencial com dispensa de licitação, se tem alíquota nacionalmente uniforme, se o fornecedor é do Simples Nacional ou MEI (LC 214/2025, art. 472, parágrafo único) ou se a nota repete o redutor da nota de origem.",
    ],
  ])("%s", (_label, xml, group, action) => {
    expect(noticeActions(xml, group)).toEqual([action]);
  });
});

describe("o que fazer — limites do texto", () => {
  const results = fs
    .readdirSync(FIXTURES_DIR)
    .filter((name) => /\.xml$/.test(name))
    .map((name) => auditXml(loadFixture(name.replace(/\.xml$/, ""))));
  const findings = results.flatMap((result) => result.findings.map(({ action }) => action));
  const notices = results.flatMap((result) => result.notices.map(({ action }) => action));

  it("todo achado e todo aviso das fixtures tem ação em frase completa", () => {
    expect(findings.length).toBeGreaterThan(50);
    expect(notices.length).toBeGreaterThan(20);
    for (const action of [...findings, ...notices]) {
      expect(action).toMatch(/^[A-Z].*\.$/);
      expect(action).not.toMatch(/undefined|null|NaN| {2}|\.\./);
    }
  });

  it("aviso só pede conferência, nunca correção", () => {
    for (const action of notices) {
      expect(action).toMatch(/^(Confira|Confirme|Compare|Acompanhe)\b/);
      expect(action).not.toMatch(/\b(corrija|inclua|retire|troque|informe|refaça)\b/i);
    }
  });

  it("nenhuma ação promete economia, crédito a recuperar ou garantia", () => {
    for (const action of [...findings, ...notices, ACTION_GUIDANCE]) {
      expect(action).not.toMatch(/economi|recuper|garant|restitu|em conformidade/i);
    }
  });

  it("não repete na ação texto livre do XML", () => {
    const xml = nfe({ cst: "0;=1", cClassTrib: "<![CDATA[<b>x</b>]]>" });
    for (const { action } of auditNfeXml(xml).findings) {
      expect(action).not.toMatch(/=1|<b>/);
    }
  });
});
