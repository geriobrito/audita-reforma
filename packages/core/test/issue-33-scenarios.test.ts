import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

/** Uma fixture por cenário da issue #33: achados ("regra campo") e avisos (grupo) esperados. */
const SCENARIOS: ReadonlyArray<{
  readonly fixture: string;
  readonly findings: readonly string[];
  readonly notices: readonly string[];
}> = [
  { fixture: "nfe-grupo-nao-reconhecido", findings: [], notices: ["naoReconhecido"] },
  // Emitida em 15/01/2027: aviso até 28/02/2027, pelo acordo nas ADIs 8.053 e 8.071.
  { fixture: "nfe-cr001-monofasica-sem-grupo", findings: [], notices: ["gIBSCBSMono"] },
  {
    fixture: "nfe-cr001-transferencia-credito-sem-grupo",
    findings: ["CR001 IBSCBS.gTransfCred"],
    notices: [],
  },
  {
    fixture: "nfe-cr001-ajuste-competencia-sem-grupo",
    findings: ["CR001 IBSCBS.gAjusteCompet"],
    notices: [],
  },
  {
    fixture: "nfe-cr001-credito-presumido-zfm-sem-grupo",
    findings: ["CR001 IBSCBS.gCredPresIBSZFM"],
    notices: [],
  },
  {
    fixture: "nfe-cr001-tributacao-regular-sem-grupo",
    findings: ["CR001 IBSCBS.gIBSCBS.gTribRegular"],
    notices: [],
  },
  {
    fixture: "nfe-cr001-nao-tributada-com-gibscbs",
    findings: ["CR001 IBSCBS.gIBSCBS"],
    notices: [],
  },
  { fixture: "nfe-cr003-modelo-nao-permitido", findings: ["CR003 IBSCBS.cClassTrib"], notices: [] },
  { fixture: "nfe-data-emissao-ilegivel", findings: [], notices: ["dhEmi"] },
  { fixture: "nfe-data-emissao-inexistente", findings: [], notices: ["dhEmi"] },
  {
    fixture: "nfe-cr006-total-vazio",
    findings: [
      "CR006 IBSCBSTot.gIBS.gIBSUF.vIBSUF",
      "CR006 IBSCBSTot.gIBS.vIBS",
      "CR006 IBSCBSTot.gCBS.vCBS",
    ],
    notices: [],
  },
  { fixture: "nfe-cr006-nao-tributada-sem-total", findings: ["CR006 IBSCBSTot"], notices: [] },
  {
    fixture: "nfe-cr006-estorno-divergente",
    findings: [
      "CR006 IBSCBSTot.gEstornoCred.vIBSEstCred",
      "CR006 IBSCBSTot.gEstornoCred.vCBSEstCred",
    ],
    notices: ["gEstornoCred"],
  },
  {
    fixture: "nfe-aliquota-nominal-divergente",
    findings: ["CR007 IBSCBS.gIBSCBS.gCBS.pCBS"],
    notices: [],
  },
  {
    // IBS de 2027 em nota de 15/12/2026: aceito até 28/02/2027 (NT 2025.002 v1.62).
    fixture: "nfe-cr007-ibs-divergente",
    findings: [],
    notices: ["pIBSUF", "pIBSMun"],
  },
  {
    fixture: "nfe-cr007-homologacao-aliquotas-2027",
    findings: [],
    notices: ["pIBSUF", "pIBSMun", "pCBS"],
  },
  {
    fixture: "nfe-cr007-compra-estado-2027",
    findings: [],
    notices: ["gTribCompraGov"],
  },
  {
    fixture: "nfe-cr007-compra-municipio-divergente",
    findings: [],
    notices: ["gTribCompraGov", "pIBSUF", "pIBSMun"],
  },
  {
    fixture: "nfe-cr007-compra-consorcio-2027",
    findings: [],
    notices: ["gTribCompraGov", "pCBS"],
  },
  {
    fixture: "nfe-cr007-compra-estado-2028",
    findings: [],
    notices: ["gTribCompraGov", "pRedutor", "pCBS"],
  },
  // NT 2025.002 v1.62: em compra governamental, o gRed é obrigatório mesmo no CST sem redução, com
  // pRedAliq zero (UB26-20 e UB27-10); no CST com redução, vale o percentual da tabela oficial.
  {
    fixture: "nfe-compra-governamental-sem-reducao",
    findings: [],
    notices: ["gTribCompraGov"],
  },
  {
    fixture: "nfe-compra-governamental-com-reducao",
    findings: [],
    notices: ["gTribCompraGov"],
  },
  {
    fixture: "nfe-compra-governamental-reducao-zerada",
    findings: [
      "CR004 IBSCBS.gIBSCBS.gCBS.gRed.pRedAliq",
      "CR004 IBSCBS.gIBSCBS.gCBS.vCBS",
      "CR005 IBSCBS.gIBSCBS.gIBSUF.gRed.pRedAliq",
      "CR005 IBSCBS.gIBSCBS.gIBSUF.vIBSUF",
      "CR005 IBSCBS.gIBSCBS.gIBSMun.gRed.pRedAliq",
    ],
    notices: ["gTribCompraGov"],
  },
];

describe("cenários da issue #33 com fixtures sintéticas", () => {
  it.each(SCENARIOS)("$fixture", ({ fixture, findings, notices }) => {
    const xml = fs.readFileSync(path.join(FIXTURES_DIR, `${fixture}.xml`), "utf8");
    const result = auditNfeXml(xml);
    expect(result.findings.map((item) => `${item.ruleCode} ${item.field}`)).toEqual(findings);
    expect(result.notices.map((item) => item.group)).toEqual(notices);
  });
});
