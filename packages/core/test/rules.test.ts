import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NFE_SCHEMA_PROVENANCE, auditNfeXml } from "../src/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

function loadFixture(filename: string): string {
  return fs.readFileSync(path.join(FIXTURES_DIR, filename), "utf8");
}

describe("@audita-reforma/core — regras CR001 a CR007 com fixtures sintéticas", () => {
  it("aprova NF-e sintética válida sem achados (e NF-e não tributada CST 410)", () => {
    const valid = auditNfeXml(loadFixture("nfe-valida.xml"));
    expect(valid.summary.isValid).toBe(true);
    expect(valid.findings).toEqual([]);
    expect(valid.notices).toEqual([]);
    expect(valid.summary.totalItems).toBe(2);

    const exempt = auditNfeXml(loadFixture("nfe-nao-tributada-valida.xml"));
    expect(exempt.summary.isValid).toBe(true);
    expect(exempt.findings).toEqual([]);
  });

  it("CR001 — detecta ausência do grupo IBSCBS (e gIBSCBS ausente quando CST exige tributação)", () => {
    const result = auditNfeXml(loadFixture("nfe-cr001-sem-ibscbs.xml"));

    expect(result.summary.isValid).toBe(false);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.ruleCode).toBe("CR001");
    expect(result.findings[0]?.itemNumber).toBe(1);
    expect(result.findings[0]?.legalBasis.technicalNote).toContain("NT 2025.002 v1.62");
    expect(result.findings[0]?.legalBasis.articles.join(" ")).not.toContain("art. 62");

    // CST 000 exige tributação: ausência de gIBSCBS também dispara CR001
    const missingGIbsCbs = loadFixture("nfe-nao-tributada-valida.xml")
      .replace("<CST>410</CST>", "<CST>000</CST>")
      .replace("<cClassTrib>410002</cClassTrib>", "<cClassTrib>000001</cClassTrib>");
    const res2 = auditNfeXml(missingGIbsCbs);
    expect(res2.findings.some((f) => f.ruleCode === "CR001" && f.field === "IBSCBS.gIBSCBS")).toBe(true);
  });

  it("CR002 — detecta CST inexistente na tabela oficial com proveniência do manifesto", () => {
    const result = auditNfeXml(loadFixture("nfe-cr002-cst-invalido.xml"));
    const cr002 = result.findings.filter((f) => f.ruleCode === "CR002");

    expect(cr002).toHaveLength(1);
    expect(cr002[0]?.found).toBe("999");
    expect(cr002[0]?.legalBasis.officialTable?.sourceId).toBe("nfe-it-2025-002-v1.80-cst");
    expect(cr002[0]?.legalBasis.schemaProvenance).toEqual(NFE_SCHEMA_PROVENANCE);
  });

  it("CR003 — detecta cClassTrib incompatível ou inexistente e respeita vigência pela data de emissão (dhEmi)", () => {
    const result = auditNfeXml(loadFixture("nfe-cr003-cclasstrib-incompativel.xml"));
    const cr003 = result.findings.filter((f) => f.ruleCode === "CR003");

    expect(cr003).toHaveLength(2);
    expect(cr003[0]?.itemNumber).toBe(1);
    expect(cr003[0]?.expected).toContain("CST 200");
    expect(cr003[0]?.legalBasis.articles.some((a) => a.includes("Art. 131"))).toBe(true);
    expect(cr003[1]?.itemNumber).toBe(2);
    expect(cr003[1]?.found).toBe("999999");

    // Vigência por dhEmi: código 220001 (CST 220) vigente em 2026-01-01 e encerrado em 2026-01-02.
    // O código também não é permitido na NF-e (rejeição 1025), o que não depende da data.
    const isValidityFinding = (f: { ruleCode: string; message: string }) =>
      f.ruleCode === "CR003" && f.message.includes("fora de vigência");
    const baseXml = loadFixture("nfe-valida.xml")
      .replace("<CST>000</CST>", "<CST>220</CST>")
      .replace("<cClassTrib>000001</cClassTrib>", "<cClassTrib>220001</cClassTrib>");

    const inPeriod = auditNfeXml(
      baseXml.replace("2026-12-15T10:30:00-04:00", "2026-01-01T10:30:00-04:00"),
    );
    expect(inPeriod.findings.filter(isValidityFinding)).toEqual([]);

    const expired = auditNfeXml(
      baseXml.replace("2026-12-15T10:30:00-04:00", "2026-06-15T10:30:00-04:00"),
    );
    // Vencido é aviso; não ser permitido na NF-e continua erro.
    expect(expired.findings.filter(isValidityFinding)).toMatchObject([
      { severity: "warning", message: expect.stringContaining("É aviso, e não erro") },
    ]);
    expect(
      expired.findings.filter((f) => f.ruleCode === "CR003" && !isValidityFinding(f)),
    ).toMatchObject([{ severity: "error" }]);

    // Nota anterior à vigência da tabela, com código que é válido desde 01/01/2026.
    const early = auditNfeXml(
      loadFixture("nfe-valida.xml").replace("2026-12-15T10:30:00-04:00", "2025-12-31T10:30:00-04:00"),
    );
    expect(early.findings.filter(isValidityFinding)).toMatchObject([
      { itemNumber: 1, severity: "warning" },
      { itemNumber: 2, severity: "warning" },
    ]);
    expect(early.summary).toMatchObject({ errorCount: 0, isValid: true });
  });

  it("CR004 — detecta CBS divergente (> 1 centavo), tolera 1 centavo e recalcula pAliqEfet mesmo com erro no XML", () => {
    const result = auditNfeXml(loadFixture("nfe-cr004-cbs-divergente.xml"));
    const cr004 = result.findings.filter((f) => f.ruleCode === "CR004");

    expect(cr004).toHaveLength(1);
    expect(cr004[0]?.itemNumber).toBe(1);
    expect(cr004[0]?.expectedCents).toBe(90);
    expect(cr004[0]?.foundCents).toBe(150);
    expect(cr004[0]?.differenceCents).toBe(60);

    // Se pAliqEfet no XML estiver errada (ex.: 0.5400% em vez de 0.3600%) e vCBS seguir o erro (1.08),
    // o núcleo recalcula a alíquota efetiva e dispara CR004 tanto em pAliqEfet quanto em vCBS.
    const wrongEffective = loadFixture("nfe-valida.xml")
      .replace("<pAliqEfet>0.3600</pAliqEfet>", "<pAliqEfet>0.5400</pAliqEfet>")
      .replace("<vCBS>0.72</vCBS>", "<vCBS>1.08</vCBS>")
      .replace("<vCBS>1.62</vCBS>", "<vCBS>1.98</vCBS>");
    const resWrongEfet = auditNfeXml(wrongEffective);
    const cr004Fields = resWrongEfet.findings
      .filter((f) => f.ruleCode === "CR004")
      .map((f) => f.field);
    expect(cr004Fields).toEqual([
      "IBSCBS.gIBSCBS.gCBS.gRed.pAliqEfet",
      "IBSCBS.gIBSCBS.gCBS.vCBS",
    ]);
  });

  it("CR005 — detecta IBS divergente e suporta compra governamental (gCompraGov) e crédito presumido dedutível", () => {
    const result = auditNfeXml(loadFixture("nfe-cr005-ibs-divergente.xml"));
    const cr005 = result.findings.filter((f) => f.ruleCode === "CR005");

    // vIBS acompanha as parcelas declaradas: o erro é só de vIBSUF.
    expect(cr005.map((f) => f.field)).toEqual(["IBSCBS.gIBSCBS.gIBSUF.vIBSUF"]);
    expect(cr005[0]?.expectedCents).toBe(10);
    expect(cr005[0]?.foundCents).toBe(40);

    // Compra governamental com pRedutor = 25%: nominal 2% * (1 - 60%) * (1 - 25%) = 0.6000%
    // Base 200,00 -> CBS esperada = 1,20; IBS UF nominal 1% -> 0.3000% -> 0,60; IBS Mun 0.5% -> 0.1500% -> 0,30; vIBS = 0,90
    const govXml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51270100000000000191550010000000201000000020" versao="4.00">
    <ide>
      <mod>55</mod>
      <dhEmi>2027-03-01T10:00:00-04:00</dhEmi>
      <gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>25.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>
    </ide>
    <det nItem="1">
      <imposto>
        <IBSCBS>
          <CST>200</CST><cClassTrib>200030</cClassTrib>
          <gIBSCBS>
            <vBC>200.00</vBC>
            <gIBSUF><pIBSUF>1.0000</pIBSUF><gRed><pRedAliq>60.0000</pRedAliq><pAliqEfet>0.3000</pAliqEfet></gRed><vIBSUF>0.60</vIBSUF></gIBSUF>
            <gIBSMun><pIBSMun>0.5000</pIBSMun><gRed><pRedAliq>60.0000</pRedAliq><pAliqEfet>0.1500</pAliqEfet></gRed><vIBSMun>0.30</vIBSMun></gIBSMun>
            <vIBS>0.90</vIBS>
            <gCBS><pCBS>2.0000</pCBS><gRed><pRedAliq>60.0000</pRedAliq><pAliqEfet>0.6000</pAliqEfet></gRed><vCBS>1.20</vCBS></gCBS>
            <gTribCompraGov/>
          </gIBSCBS>
        </IBSCBS>
      </imposto>
    </det>
    <total>
      <IBSCBSTot>
        <gIBS>
          <gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>0.60</vIBSUF></gIBSUF>
          <gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.30</vIBSMun></gIBSMun>
          <vIBS>0.90</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus>
        </gIBS>
        <gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>1.20</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS>
      </IBSCBSTot>
    </total>
  </infNFe>
</NFe>`;
    const govRes = auditNfeXml(govXml);
    expect(govRes.findings).toEqual([]); // Note também: vBCIBSCBS omitido é aceito desde a v1.60!

    // Crédito presumido com indDeduzCredPres = 1 (código "04" na tabela oficial): vIBS = vIBSUF + vIBSMun - vCredPres
    const credPresXml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51270100000000000191550010000000211000000021" versao="4.00">
    <ide><mod>55</mod><dhEmi>2027-03-01T10:00:00-04:00</dhEmi></ide>
    <det nItem="1">
      <imposto>
        <IBSCBS>
          <CST>000</CST><cClassTrib>000001</cClassTrib>
          <gIBSCBS>
            <vBC>100.00</vBC>
            <gIBSUF><pIBSUF>1.0000</pIBSUF><vIBSUF>1.00</vIBSUF></gIBSUF>
            <gIBSMun><pIBSMun>0.5000</pIBSMun><vIBSMun>0.50</vIBSMun></gIBSMun>
            <vIBS>1.20</vIBS>
            <gCBS><pCBS>10.4000</pCBS><vCBS>10.40</vCBS></gCBS>
          </gIBSCBS>
          <gCredPresOper>
            <vBCCredPres>100.00</vBCCredPres>
            <cCredPres>04</cCredPres>
            <gIBSCredPres><pCredPres>0.3000</pCredPres><vCredPres>0.30</vCredPres></gIBSCredPres>
          </gCredPresOper>
        </IBSCBS>
      </imposto>
    </det>
    <total>
      <IBSCBSTot>
        <vBCIBSCBS>100.00</vBCIBSCBS>
        <gIBS>
          <gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>1.00</vIBSUF></gIBSUF>
          <gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.50</vIBSMun></gIBSMun>
          <vIBS>1.20</vIBS><vCredPres>0.30</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus>
        </gIBS>
        <gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>10.40</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS>
      </IBSCBSTot>
    </total>
  </infNFe>
</NFe>`;
    expect(auditNfeXml(credPresXml).findings).toEqual([]);
  });

  it("CR006 — detecta divergência nos totalizadores (vBCIBSCBS, vIBS, vCBS, vDif, vDevTrib, vCredPres)", () => {
    const result = auditNfeXml(loadFixture("nfe-cr006-total-divergente.xml"));
    const cr006 = result.findings.filter((f) => f.ruleCode === "CR006");

    expect(cr006.map((f) => f.field)).toEqual([
      "IBSCBSTot.vBCIBSCBS",
      "IBSCBSTot.gIBS.vIBS",
      "IBSCBSTot.gCBS.vCBS",
    ]);

    // Divergência em vDif / vDevTrib / vCredPres nos totais também é capturada
    const totDifWrong = loadFixture("nfe-valida.xml")
      .replace("<vDif>0.00</vDif>", "<vDif>5.00</vDif>")
      .replace("<vCredPres>0.00</vCredPres>", "<vCredPres>1.00</vCredPres>");
    const resTot = auditNfeXml(totDifWrong);
    expect(resTot.findings.map((f) => f.field)).toContain("IBSCBSTot.gIBS.gIBSUF.vDif");
    expect(resTot.findings.map((f) => f.field)).toContain("IBSCBSTot.gIBS.vCredPres");
  });

  it("emite aviso NOT_CHECKED em grupos especiais (monofásico/gTribRegular) sem gerar falso positivo", () => {
    const monoXml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51270100000000000191550010000000221000000022" versao="4.00">
    <ide><mod>55</mod><dhEmi>2027-03-01T10:00:00-04:00</dhEmi></ide>
    <det nItem="1">
      <imposto>
        <IBSCBS>
          <CST>620</CST><cClassTrib>620001</cClassTrib>
          <gIBSCBSMono><vTotIBSMonoItem>10.00</vTotIBSMonoItem></gIBSCBSMono>
        </IBSCBS>
      </imposto>
    </det>
    <total><IBSCBSTot/></total>
  </infNFe>
</NFe>`;
    const res = auditNfeXml(monoXml);
    expect(res.findings).toEqual([]);
    expect(res.summary.isValid).toBe(true);
    expect(res.notices).toHaveLength(1);
    expect(res.notices[0]?.code).toBe("NOT_CHECKED");
    expect(res.notices[0]?.group).toBe("gIBSCBSMono");
  });
});
