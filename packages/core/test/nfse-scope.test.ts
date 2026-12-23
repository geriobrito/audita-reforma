import { describe, expect, it } from "vitest";
import { auditNfeXml, auditNfseXml, auditXml } from "../src/index.js";
import { buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const groupsOf = (options: NfseOptions) => auditNfseXml(buildNfse(options)).notices.map(({ group }) => group);

describe("NFS-e fora da conferência", () => {
  it.each<[string, NfseOptions, string]>([
    ["Simples Nacional", { simplesOption: "3" }, "opSimpNac"],
    ["MEI pelo regime", { simplesOption: "2" }, "opSimpNac"],
    ["MEI pela situação", { statusCode: "107" }, "opSimpNac"],
    ["regime ausente", { simplesOption: null }, "opSimpNac"],
    ["regime desconhecido", { simplesOption: "4" }, "opSimpNac"],
    ["competência ausente", { competence: null }, "dCompet"],
    ["competência inexistente", { competence: "2026-11-31" }, "dCompet"],
    ["competência de 2025", { competence: "2025-12-31" }, "dCompet"],
    ["competência de 2027", { competence: "2027-01-01" }, "dCompet"],
    ["transcrita de prefeitura", { emissionType: "2" }, "tpEmis"],
    ["decisão judicial", { statusCode: "102" }, "cStat"],
    ["avulsa", { statusCode: "103" }, "cStat"],
    ["situação desconhecida", { statusCode: "999" }, "cStat"],
    ["emitida pelo tomador", { issuerRole: "2" }, "tpEmit"],
    ["emitida pelo intermediário", { issuerRole: "3" }, "tpEmit"],
    ["nota de crédito", { purpose: "1" }, "finNFSe"],
    ["nota de débito", { purpose: "2" }, "finNFSe"],
    ["finalidade ausente", { purpose: null }, "finNFSe"],
    ["finalidade ausente no 1.01", { layout: "1.01", purpose: null }, "finNFSe"],
    [
      "compra governamental declarada",
      { extra: { declared: "<tpOper>1</tpOper><tpEnteGov>1</tpEnteGov>" } },
      "tpEnteGov",
    ],
    ["redutor governamental", { extra: { calculated: "<pRedutor>10.00</pRedutor>" } }, "tpEnteGov"],
    ["imóvel", { serviceCode: "990301" }, "cTribNac"],
    ["condomínio", { serviceCode: "990501" }, "cTribNac"],
    ["plano funerário", { cst: "011", cClassTrib: "011001" }, "cClassTrib"],
    ["plano de animais", { cst: "011", cClassTrib: "011005" }, "cClassTrib"],
    ["locação com alíquota própria", { cst: "221", cClassTrib: "221001" }, "cClassTrib"],
    ["leiaute desconhecido", { version: "1.00" }, "versao"],
  ])("%s: só aviso, sem achado", (_label, options, group) => {
    // Alíquota e valor errados de propósito: fora do escopo, nada vira erro.
    const result = auditNfseXml(buildNfse({ cbs: { rate: "5.00", value: "1.00" }, ...options }));
    expect(result.findings).toEqual([]);
    expect(result.notices.map((notice) => notice.group)).toEqual([group]);
    expect(result.notices[0]?.message).toMatch(/^NFS-e não conferida: .+\.$/);
    expect(result.summary).toMatchObject({ totalItems: 1, checkedItems: 0, errorCount: 0 });
    expect(result.taxes.map(({ status }) => status)).toEqual(["nao_conferido", "nao_conferido"]);
  });

  it("junta os motivos quando há mais de um", () => {
    expect(groupsOf({ simplesOption: "3", competence: "2027-01-04", emissionType: "2" })).toEqual([
      "opSimpNac",
      "dCompet",
      "tpEmis",
    ]);
  });

  it("no leiaute 1.01, a falta do grupo IBSCBS não é falta de finalidade", () => {
    expect(
      groupsOf({ layout: "1.01", declared: false, calculated: false, competence: "2026-05-10" }),
    ).not.toContain("finNFSe");
  });

  it("não repete código fora do formato oficial na mensagem", () => {
    const hostile = "&lt;img src=x&gt;";
    const { notices } = auditNfseXml(
      buildNfse({ simplesOption: hostile, statusCode: hostile, purpose: hostile }),
    );
    expect(notices).toHaveLength(3);
    expect(JSON.stringify(notices)).not.toContain("img");
  });
});

describe("escolha do documento pela raiz", () => {
  it("confere a NFS-e nacional e identifica o documento", () => {
    const { document } = auditXml(buildNfse());
    expect(document).toMatchObject({ documentType: "NFS-e", competenceDate: "2026-12-15" });
  });

  it("mantém auditNfeXml só para NF-e", () => {
    expect(() => auditNfeXml(buildNfse())).toThrow("NFS-e");
  });

  it.each(["<NFSe/>", "<CompNfse><Nfse><InfNfse/></Nfse></CompNfse>", "<DPS/>", "<cteProc/>"])(
    "recusa %s",
    (xml) => {
      expect(() => auditXml(xml)).toThrow(expect.objectContaining({ code: "XML_NOT_NFE" }));
    },
  );
});
