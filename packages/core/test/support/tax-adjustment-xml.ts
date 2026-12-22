import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditNfeXml } from "../../src/index.js";
import type { AuditFinding, AuditNotice } from "../../src/index.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../fixtures",
);

export function loadFixture(filename: string): string {
  return fs.readFileSync(path.join(FIXTURES_DIR, filename), "utf8");
}

export interface SliceXml {
  readonly rate: string;
  readonly value: string;
  /** Grupos gDif, gDevTrib, gRed etc., na ordem do esquema. */
  readonly groups?: string;
}

export interface ItemXml {
  readonly cst: string;
  readonly cClassTrib: string;
  readonly base?: string;
  readonly uf: SliceXml;
  readonly mun?: SliceXml;
  readonly ibs: string;
  readonly cbs: SliceXml;
  /** Percentual de gCompraGov/pRedutor; omitido = sem compra governamental. */
  readonly govReduction?: string;
  /** null remove dhEmi. */
  readonly issuedAt?: string | null;
}

export function red(rate: string, effective: string): string {
  return `<gRed><pRedAliq>${rate}</pRedAliq><pAliqEfet>${effective}</pAliqEfet></gRed>`;
}

export function dif(rate: string, value: string): string {
  return `<gDif><pDif>${rate}</pDif><vDif>${value}</vDif></gDif>`;
}

export function dev(value: string): string {
  return `<gDevTrib><vDevTrib>${value}</vDevTrib></gDevTrib>`;
}

export interface AdjustmentAudit {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  readonly fields: readonly string[];
}

/** Audita um item sintético e devolve só os achados da CR004 e da CR005. */
export function auditItem(item: ItemXml): AdjustmentAudit {
  const mun = item.mun ?? { rate: "0.0000", value: "0.00" };
  const issuedAt = item.issuedAt === undefined ? "2026-12-15" : item.issuedAt;
  const xml = `<NFe><infNFe Id="NFe1"><ide><mod>55</mod>${
    issuedAt === null ? "" : `<dhEmi>${issuedAt}T10:00:00-04:00</dhEmi>`
  }<finNFe>1</finNFe>${
    item.govReduction === undefined
      ? ""
      : `<gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>${item.govReduction}</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>`
  }</ide><emit><CRT>3</CRT></emit><det nItem="1"><imposto><IBSCBS>
<CST>${item.cst}</CST><cClassTrib>${item.cClassTrib}</cClassTrib><gIBSCBS><vBC>${item.base ?? "1000.00"}</vBC>
<gIBSUF><pIBSUF>${item.uf.rate}</pIBSUF>${item.uf.groups ?? ""}<vIBSUF>${item.uf.value}</vIBSUF></gIBSUF>
<gIBSMun><pIBSMun>${mun.rate}</pIBSMun>${mun.groups ?? ""}<vIBSMun>${mun.value}</vIBSMun></gIBSMun>
<vIBS>${item.ibs}</vIBS>
<gCBS><pCBS>${item.cbs.rate}</pCBS>${item.cbs.groups ?? ""}<vCBS>${item.cbs.value}</vCBS></gCBS>
</gIBSCBS></IBSCBS></imposto></det><total/></infNFe></NFe>`;
  const result = auditNfeXml(xml);
  const findings = result.findings.filter(
    (finding) => finding.ruleCode === "CR004" || finding.ruleCode === "CR005",
  );
  return {
    findings,
    notices: result.notices,
    fields: findings.map((finding) => finding.field.replace("IBSCBS.gIBSCBS.", "")),
  };
}
