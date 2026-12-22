import { describe, expect, it } from "vitest";
import { auditNfeXml, parseNfeXml } from "../src/index.js";
import type { AuditNotice } from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";

function auditTaxed(inner: string, total = DEFAULT_TOTAL): readonly AuditNotice[] {
  return auditNfeXml(buildNfe({ cst: "000", cClassTrib: "000001", inner, total })).notices;
}

describe("tags fora do esquema oficial", () => {
  it.each([
    ["filho de IBSCBS", `${buildGIbsCbs()}<gNovo/>`, "gNovo"],
    ["filho de gIBSCBS", buildGIbsCbs({ extra: "<gNovo/>" }), "gIBSCBS/gNovo"],
    ["filho de gIBSUF", buildGIbsCbs().replace("</gIBSUF>", "<gNovo/></gIBSUF>"), "gIBSCBS/gIBSUF/gNovo"],
    ["filho de gIBSMun", buildGIbsCbs().replace("</gIBSMun>", "<gNovo/></gIBSMun>"), "gIBSCBS/gIBSMun/gNovo"],
    ["filho de gCBS", buildGIbsCbs().replace("</gCBS>", "<gNovo/></gCBS>"), "gIBSCBS/gCBS/gNovo"],
  ])("%s gera um aviso no item, com o caminho da tag", (_label, inner, tagPath) => {
    const notices = auditTaxed(inner);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ itemNumber: 1, group: "naoReconhecido" });
    expect(notices[0]?.message).toContain(`não prevê: ${tagPath}.`);
  });

  it("tag desconhecida em IBSCBSTot gera aviso no documento", () => {
    const notices = auditTaxed(buildGIbsCbs(), DEFAULT_TOTAL.replace("<gIBS>", "<gNovo/><gIBS>"));
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ itemNumber: null, group: "naoReconhecido" });
    expect(notices[0]?.message).toContain("IBSCBSTot");
  });

  it("não avisa sobre tags previstas no esquema", () => {
    expect(auditTaxed(`<indDoacao>1</indDoacao>${buildGIbsCbs()}`)).toEqual([]);
  });

  it("limita a quantidade, o tamanho e os caracteres dos nomes exibidos", () => {
    const names = ["A".repeat(500), "g\u0627", "t3", "t4", "t5", "t6", "t7"];
    const [notice, ...others] = auditTaxed(
      `${buildGIbsCbs()}${names.map((name) => `<${name}/>`).join("")}<t7/>`,
    );
    expect(others).toEqual([]);
    expect(notice?.message).toContain(`${"A".repeat(60)}…, g?, t3, t4, t5 e mais 2.`);
    expect(notice?.message).not.toContain("t6");
    expect(notice?.message.length).toBeLessThan(400);
  });
});

describe("gEstornoCred e gTribCompraGov", () => {
  const reversal =
    "<gEstornoCred><vIBSEstCred>12.34</vIBSEstCred><vCBSEstCred>56.78</vCBSEstCred></gEstornoCred>";

  it("lê o estorno de crédito do item e do total", () => {
    const parsed = parseNfeXml(
      buildNfe({
        cst: "410",
        cClassTrib: "410030",
        inner: reversal,
        total: `<IBSCBSTot>${reversal}</IBSCBSTot>`,
      }),
    );
    const expected = { ibsCents: 1_234, cbsCents: 5_678 };
    expect(parsed.items[0]?.ibsCbs?.creditReversal).toEqual(expected);
    expect(parsed.totals?.creditReversal).toEqual(expected);
  });

  it("recusa gEstornoCred duplicado", () => {
    expect(() =>
      parseNfeXml(buildNfe({ cst: "410", cClassTrib: "410030", inner: reversal + reversal })),
    ).toThrow("duplicada");
  });

  it("avisa que os dois grupos não foram recalculados", () => {
    const notices = auditTaxed(
      `${buildGIbsCbs({ extra: "<gTribCompraGov/>" })}${reversal}`,
    );
    expect(notices.map((notice) => notice.group)).toEqual(["gEstornoCred", "gTribCompraGov"]);
  });
});
