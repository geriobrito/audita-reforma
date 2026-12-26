import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ACTION_GUIDANCE } from "@audita-reforma/core";
import { runCli } from "../src/cli.js";
import { escapeCsvCell, neutralizeCsvFormula } from "../src/formatters/csv.js";
import { formatBigIntCentsBrl } from "../src/formatters/format-helpers.js";
import { writeOutputFile } from "../src/output-file.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");
const FIXTURES_DIR = path.join(REPO_ROOT, "fixtures");
const CLI_DIST_BIN = path.resolve(__dirname, "../dist/index.js");

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function invokeCliInMemory(
  argv: readonly string[],
  options: { cwd?: string; maxFileBytes?: number; maxOccurrences?: number } = {},
) {
  let stdout = "";
  let stderr = "";
  const exitCode = runCli(argv, {
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
    ...(options.cwd ? { cwd: options.cwd } : {}),
    limits: {
      ...(options.maxFileBytes !== undefined ? { maxFileBytes: options.maxFileBytes } : {}),
      ...(options.maxOccurrences !== undefined ? { maxOccurrences: options.maxOccurrences } : {}),
    },
  });
  return { exitCode, stdout, stderr };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("@audita-reforma/cli — conferência em lote e relatórios", () => {
  it("confere todas as fixtures de fixtures/ em formato texto com contadores e somas exatas de IBS/CBS", () => {
    const { exitCode, stdout, stderr } = invokeCliInMemory(["conferir", FIXTURES_DIR], {
      cwd: REPO_ROOT,
    });

    expect(stderr).toBe("");
    expect(exitCode).toBe(1);
    expect(stdout).toContain("00.000.000/0001-91 — EMPRESA SINTETICA MODELO LTDA");
    expect(stdout).toContain("Total de notas     : 100");
    expect(stdout).toContain("OK                 : 12");
    expect(stdout).toContain("Com divergências   : 35");
    expect(stdout).toContain("Não conferidas     : 53");
    expect(stdout).toContain("Erros              : 0");
    // Sem dupla contagem: entram vIBSUF, vIBSMun e vIBS (CR005) e vCBS (CR004).
    // CR005: +0,30; CR004: +0,60; redução (IBS e CBS) divergente: -0,40 e -3,60; indevida: -0,60 e -5,40; ausente: +1,20 e +10,80
    // diferimento indevido: 0,00 e -9,00; devolução de tributo indevida: -0,20 e -1,80
    // compra governamental com redução zerada: +0,36 e +37,62
    // NFS-e: +1,00 de IBS (CR105) e +1,00 de CBS (CR104)
    expect(stdout).toContain(
      [
        "RESUMO FINAL",
        "  Impacto das divergências",
        "             Líquida  Absoluta",
        "    IBS     +R$ 1,66   R$ 4,06",
        "    CBS    +R$ 30,22  R$ 69,82",
        "    Total  +R$ 31,88  R$ 73,88",
        "  Na soma líquida, as notas destacaram R$ 31,88 a mais que o recalculado.",
        "  É a diferença entre o destacado nas notas e o recalculado pelas regras, só nas 10 notas com divergência de valor. Não indica economia nem crédito.",
        "  O impacto pode estar incompleto:",
        "    - 53 notas não conferidas ficaram fora da soma.",
        "    - 24 notas têm divergência que não entra na soma, como grupo ausente, código inválido, total divergente ou alíquota nominal errada.",
        "    - 1 NFS-e tem base de cálculo divergente, que não entra na soma: o impacto dela pode ser maior.",
        "    - 3 notas com divergência também têm partes não conferidas.",
        "",
        "  Total de notas     : 100",
      ].join("\n"),
    );
    expect(stdout).toContain("Repetidas          : 0");
    // O texto de cada fundamentação aparece uma vez, no fim; o achado traz só o código.
    expect(stdout).toContain("      Fundamentação: CR004-1\n");
    expect(stdout.split("  CR004-1: ")).toHaveLength(2);
    expect(stdout).toContain("[CR001]");
    expect(stdout).toContain("[CR002]");
    expect(stdout).toContain("[CR003]");
    expect(stdout).toContain("[CR004]");
    expect(stdout).toContain("[CR005]");
    expect(stdout).toContain("[CR006]");
    expect(stdout).toContain("[CR007]");
    for (let rule = 101; rule <= 109; rule += 1) {
      expect(stdout).toContain(`[CR${rule}]`);
    }
  });

  it("mostra no terminal a mensagem do achado, com a ressalva do não contribuinte do ICMS", () => {
    const dir = createTempDir("audita-mensagem-");
    const xml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-cr001-sem-ibscbs.xml"), "utf8")
      .replace("<dhEmi>2027-01-15", "<dhEmi>2026-10-15");
    fs.writeFileSync(path.join(dir, "normal-2026.xml"), xml, "utf8");

    const { exitCode, stdout } = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(exitCode).toBe(1);
    expect(stdout).toContain("Mensagem: Item 1: grupo IBSCBS ausente");
    expect(stdout).toContain("A rejeição 1115 ainda não está ativa em produção");
    expect(stdout).toContain("se o emitente não é contribuinte do ICMS");
  });

  const runFixture = (name: string): string =>
    invokeCliInMemory(["conferir", path.join(FIXTURES_DIR, name)], { cwd: REPO_ROOT }).stdout;

  it("junta os achados da mesma causa, com o impacto dela uma única vez", () => {
    const stdout = runFixture("nfe-reducao-ausente.xml");
    expect(stdout).toContain(
      [
        "  Divergências (5), em 1 causa:",
        "    Causa 1 — Redução de alíquota ausente | Item 1 | erro",
        "      Diferença entre o destacado e o recalculado: IBS +R$ 1,20 | CBS +R$ 10,80 | Total +R$ 12,00",
        "      - [CR004] Campo: IBSCBS.gIBSCBS.gCBS.gRed",
        "",
      ].join("\n"),
    );
    expect(stdout.match(/^ {6}- \[CR00[45]\] Campo: /gm)).toHaveLength(5);
    expect(stdout).toContain(
      "        Esperado: R$ 7,20 | Encontrado: R$ 18,00 | Diferença: +R$ 10,80\n",
    );
    expect(stdout).toContain("| Encontrado: ausente | Diferença: não se aplica\n");
  });

  it("mostra a rejeição prevista logo depois da mensagem, só em achado que a tem", () => {
    const stdout = runFixture("nfe-reducao-divergente.xml");
    expect(stdout.match(/^ {8}Mensagem: /gm)).toHaveLength(5);
    // A redução está errada, mas a conta do valor fecha com ela: o valor não traz rejeição.
    expect(stdout.match(/^ {8}Rejeição prevista: .*$/gm)).toEqual(
      [
        "1063 (NT 2025.002 v1.62, regra UB65-10)",
        "1034 (NT 2025.002 v1.62, regra UB27-10)",
        "1046 (NT 2025.002 v1.62, regra UB46-10)",
      ].map((code) => `        Rejeição prevista: ${code}, em produção desde 10/11/2025`),
    );
    expect(stdout).toMatch(/\n {8}Mensagem: .*\n {8}Rejeição prevista: .*\n {8}Esperado: /);
    expect(runFixture("nfse-cr104-cbs-divergente.xml")).toContain(
      "        Rejeição prevista: E1582 (Anexo I da NFS-e), sem data de produção localizada\n",
    );
  });

  it("separa causas sem relação e não apresenta critério como valor esperado", () => {
    const stdout = runFixture("nfe-cr003-cclasstrib-incompativel.xml");
    expect(stdout).toContain("  Divergências (2), em 2 causas:\n    Causa 1 | Item 1 | erro\n");
    expect(stdout).toContain("    Causa 2 | Item 2 | erro\n");
    expect(stdout.match(/^ {8}A regra aceita: /gm)).toHaveLength(2);
    expect(stdout).not.toContain("Esperado:");
    expect(stdout).toContain("Esta causa não entra na soma do impacto em reais.");
  });

  it("mostra o aviso ligado dentro da causa, uma única vez", () => {
    const stdout = runFixture("nfe-simples-puro-com-regime-regular.xml");
    expect(stdout.match(/\(gIBSCBS\): Item 1:/g)).toHaveLength(1);
    expect(stdout).toContain("      - Aviso (gIBSCBS): Item 1:");
    expect(stdout).not.toMatch(/^ {2}(?:Avisos|Outros avisos|Não conferido) \(/m);
  });

  it("separa os avisos do que não foi conferido, nesta ordem", () => {
    const stdout = runFixture("nfe-cr007-compra-municipio-divergente.xml");
    const headings = stdout.match(/^ {2}\S.* \(\d+\):$|^ {4}- .*? \(\w+\):/gm);
    expect(headings).toEqual([
      "  Avisos (2):",
      "    - Item 1 (pIBSUF):",
      "    - Item 1 (pIBSMun):",
      "  Não conferido (1):",
      "    - Item 1 (gTribCompraGov):",
    ]);
    expect(stdout).not.toContain("NOT_CHECKED");

    // Com achados que são aviso, listados antes por causa, os demais são "outros".
    const dir = createTempDir("audita-avisos-");
    const xml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-cr007-ibs-divergente.xml"), "utf8")
      .replace(/<vBCIBSCBS>[^<]*</, "<vBCIBSCBS>1.00<");
    fs.writeFileSync(path.join(dir, "nota.xml"), xml, "utf8");
    const mixed = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(mixed.exitCode).toBe(0);
    expect(mixed.stdout).toContain("  Avisos (1), em 1 causa:\n");
    expect(mixed.stdout).toContain("  Outros avisos (2):\n");
  });

  it("traz o que fazer em cada achado e aviso, e a orientação geral uma única vez", () => {
    const run = (...args: string[]) =>
      invokeCliInMemory(["conferir", FIXTURES_DIR, ...args], { cwd: REPO_ROOT }).stdout;
    const stdout = run();
    const { invoices } = JSON.parse(run("--formato", "json")) as {
      invoices: Record<"findings" | "notices", { action: string }[]>[];
    };
    const actions = invoices.flatMap(({ findings, notices }) =>
      [...findings, ...notices].map(({ action }) => action),
    );
    expect(actions.length).toBeGreaterThan(50);
    // Mesmo texto do núcleo, um por ocorrência. A ordem muda: em cada nota, os avisos vêm antes.
    expect(
      [...stdout.matchAll(/^ {6,8}O que fazer: (.*)$/gm)].map((line) => line[1]).sort(),
    ).toEqual(actions.sort());
    expect(stdout.split(ACTION_GUIDANCE)).toHaveLength(2);
    expect(stdout.indexOf(ACTION_GUIDANCE)).toBeLessThan(stdout.indexOf("RESUMO FINAL"));
  });

  it("NFS-e nacional: mostra a competência e não fala em item nem em total da NF-e", () => {
    const run = (name: string) =>
      invokeCliInMemory(["conferir", path.join(FIXTURES_DIR, `${name}.xml`)], { cwd: REPO_ROOT });
    const wrong = run("nfse-cr101-sem-destaque");
    expect(wrong.exitCode).toBe(1);
    expect(wrong.stdout).toContain("  Competência     : 05/10/2026\n");
    expect(wrong.stdout).toContain("Causa 1 | NFS-e | erro\n");
    expect(wrong.stdout).not.toContain("Total da NF-e");

    const notChecked = run("nfse-simples-nacional");
    expect(notChecked.exitCode).toBe(0);
    expect(notChecked.stdout).toContain("[NÃO CONFERIDO]");
    expect(notChecked.stdout).toContain(
      "  Não conferido (1):\n    - NFS-e (opSimpNac): NFS-e não conferida:",
    );

    expect(run("nfse-valida-1.02").stdout).toContain("[OK]");
  });

  it("NBS que não combina com o cClassTrib: aviso, com código de saída 0", () => {
    const run = (file: string) => invokeCliInMemory(["conferir", file], { cwd: REPO_ROOT });
    const fixture = path.join(FIXTURES_DIR, "nfse-cr109-saude-fora-do-anexo-iii.xml");
    const warned = run(fixture);
    expect(warned.exitCode).toBe(0);
    expect(warned.stdout).toContain("[NÃO CONFERIDO]");
    expect(warned.stdout).toContain(
      [
        "  Avisos (1), em 1 causa:",
        "    Causa 1 | NFS-e | aviso",
        "      Esta causa não entra na soma do impacto em reais.",
        "      - [CR109] Campo: cNBS",
      ].join("\n"),
    );
    expect(warned.stdout).toContain(
      "A regra aceita: NBS relacionada no Anexo III da LC 214/2025 | Encontrado: NBS 1.1401.16.00 | Diferença: não se aplica",
    );
    expect(warned.stdout).not.toContain("Divergências (");

    const mixedPath = path.join(createTempDir("audita-nbs-"), "nota.xml");
    const xml = fs.readFileSync(fixture, "utf8").replace("<vCBS>3.09</vCBS>", "<vCBS>7.72</vCBS>");
    fs.writeFileSync(mixedPath, xml, "utf8");
    const mixed = run(mixedPath);
    expect(mixed.exitCode).toBe(1);
    expect(mixed.stdout).toContain("  Divergências (1) e avisos (1), em 2 causas:\n");
  });

  it("valor errado em nota de 2025: aviso com a diferença, fora do impacto e com código de saída 0", () => {
    const dir = createTempDir("audita-antes-da-vigencia-");
    const xml = fs.readFileSync(path.join(FIXTURES_DIR, "nfe-cr004-cbs-divergente.xml"), "utf8");
    fs.writeFileSync(path.join(dir, "nota.xml"), xml.replace("2026-12-15T", "2025-12-15T"));
    const { exitCode, stdout } = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(exitCode).toBe(0);
    expect(stdout).toContain("É aviso, e não erro, porque a nota é anterior a 01/01/2026");
    expect(stdout).toContain("Esperado: R$ 0,90 | Encontrado: R$ 1,50 | Diferença: +R$ 0,60");
    expect(stdout).toContain("Esta causa não entra na soma do impacto em reais.");
    expect(stdout).toMatch(/Total\s+R\$ 0,00\s+R\$ 0,00/);
  });

  it("arquivo que não é NF-e: diz o que é, sem código no texto e com o código no CSV e no JSON", () => {
    const dir = createTempDir("audita-modelo-");
    const nfce = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-valida.xml"), "utf8")
      .replace("<mod>55</mod>", "<mod>65</mod>");
    const cte = "<cteProc><CTe><infCte><ide><mod>57</mod></ide></infCte></CTe></cteProc>";
    fs.writeFileSync(path.join(dir, "a-nfce.xml"), nfce, "utf8");
    fs.writeFileSync(path.join(dir, "b-cte.xml"), cte, "utf8");
    fs.writeFileSync(path.join(dir, "c-ruim.xml"), "<NFe>", "utf8");
    const scope =
      "O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo.";

    const { exitCode, stdout } = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(exitCode).toBe(1);
    expect(stdout).toContain(
      `  Não conferido: Este arquivo é uma NFC-e (nota fiscal de consumidor), modelo 65. ${scope}\n`,
    );
    expect(stdout).toContain(
      `  Não conferido: Este arquivo é um CT-e (conhecimento de transporte), modelo 57. ${scope}\n`,
    );
    expect(stdout).not.toMatch(/XML_NOT_NFE|XML_UNSUPPORTED_MODEL/);
    expect(stdout).toContain("  Erro [XML_MALFORMED]: ");
    expect(stdout).toContain("  Erros              : 3");

    const run = (format: string) =>
      invokeCliInMemory(["conferir", dir, "--formato", format], { cwd: dir }).stdout;
    const { invoices } = JSON.parse(run("json")) as { invoices: { error: { code: string } }[] };
    const codes = ["XML_UNSUPPORTED_MODEL", "XML_NOT_NFE", "XML_MALFORMED"];
    expect(invoices.map(({ error }) => error.code)).toEqual(codes);
    codes.forEach((code) => expect(run("csv")).toContain(`"${code}"`));
  });

  it("não mostra orientação quando a nota não tem achado nem aviso", () => {
    const { stdout } = invokeCliInMemory(["conferir", path.join(FIXTURES_DIR, "nfe-valida.xml")], {
      cwd: REPO_ROOT,
    });
    expect(stdout.toLowerCase()).not.toContain("o que fazer");
  });

  it("continua o lote quando há arquivo malformado, XXE, ZIP recusado ou arquivo acima do limite", () => {
    const dir = createTempDir("audita-lote-resiliente-");
    const validXml = fs.readFileSync(path.join(FIXTURES_DIR, "nfe-valida.xml"), "utf8");

    fs.writeFileSync(path.join(dir, "01-valida.xml"), validXml, "utf8");
    fs.writeFileSync(path.join(dir, "02-malformada.xml"), "<NFe><infNFe><ide></NFe>", "utf8");
    fs.writeFileSync(
      path.join(dir, "03-xxe.xml"),
      '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><NFe>&x;</NFe>',
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "04-lote.zip"), "PK\x03\x04conteudo-falso", "utf8");
    fs.writeFileSync(path.join(dir, "05-grande.xml"), `<NFe>${"A".repeat(20_000)}</NFe>`, "utf8");

    const { exitCode, stdout, stderr } = invokeCliInMemory(["conferir", dir, "--formato", "json"], {
      cwd: dir,
      maxFileBytes: 10_000,
    });

    expect(stderr).toBe("");
    // Lote com erro de arquivo nunca devolve sucesso 0
    expect(exitCode).toBe(1);

    const report = JSON.parse(stdout) as {
      summary: {
        totalInvoices: number;
        okCount: number;
        errorCount: number;
        divergentCount: number;
      };
      invoices: Array<{ file: string; status: string; error: { code: string } | null }>;
    };

    expect(report.summary.totalInvoices).toBe(5);
    expect(report.summary.okCount).toBe(1);
    expect(report.summary.divergentCount).toBe(0);
    expect(report.summary.errorCount).toBe(4);

    expect(report.invoices.find((i) => i.file === "01-valida.xml")?.status).toBe("ok");
    expect(report.invoices.find((i) => i.file === "02-malformada.xml")?.error?.code).toBe(
      "XML_MALFORMED",
    );
    expect(report.invoices.find((i) => i.file === "03-xxe.xml")?.error?.code).toBe(
      "XML_DTD_FORBIDDEN",
    );
    expect(report.invoices.find((i) => i.file === "04-lote.zip")?.error?.code).toBe(
      "ZIP_NOT_SUPPORTED",
    );
    expect(report.invoices.find((i) => i.file === "05-grande.xml")?.error?.code).toBe(
      "FILE_TOO_LARGE",
    );
  });

  it("classifica nota com aviso NOT_CHECKED como nao_conferido (nunca divergência) e retorna código 0", () => {
    const dir = createTempDir("audita-not-checked-");
    const monoXml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51270100000000000191550010000000991000000099" versao="4.00">
    <ide><mod>55</mod><serie>1</serie><nNF>99</nNF><dhEmi>2027-01-15T10:00:00-04:00</dhEmi></ide>
    <emit><CNPJ>00000000000191</CNPJ><xNome>POSTO SINTETICO LTDA</xNome></emit>
    <det nItem="1">
      <prod><cProd>COMB-1</cProd><xProd>Combustível monofásico sintético</xProd></prod>
      <imposto>
        <IBSCBS>
          <CST>620</CST>
          <cClassTrib>620001</cClassTrib>
          <gIBSCBSMono><qBCMono>10.0000</qBCMono></gIBSCBSMono>
        </IBSCBS>
      </imposto>
    </det>
    <total><IBSCBSTot/></total>
  </infNFe>
</NFe>`;
    fs.writeFileSync(path.join(dir, "monofasica.xml"), monoXml, "utf8");

    const { exitCode, stdout } = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(exitCode).toBe(0);
    expect(stdout).toContain("[NÃO CONFERIDO] monofasica.xml");
    expect(stdout).toContain("  Não conferido (1):\n    - Item 1 (gIBSCBSMono):");
    expect(stdout).not.toContain("Avisos (");
    expect(stdout).toContain("Com divergências   : 0");
    expect(stdout).toContain("Não conferidas     : 1");
  });

  it("trata pasta vazia sem erro e devolve código de saída 0", () => {
    const emptyDir = createTempDir("audita-vazia-");
    const { exitCode, stdout, stderr } = invokeCliInMemory(["conferir", emptyDir], {
      cwd: emptyDir,
    });

    expect(stderr).toBe("");
    expect(exitCode).toBe(0);
    expect(stdout).toContain("Nenhum arquivo XML encontrado.");
    expect(stdout).toContain("Total de notas     : 0");
  });

  it("gera arquivos CSV (BOM + ';' + RFC 4180 + proteção formula injection) e JSON via --saida", () => {
    const outDir = createTempDir("audita-out-");
    const csvPath = path.join(outDir, "relatorio.csv");
    const jsonPath = path.join(outDir, "relatorio.json");

    // Cria fixture temporária com xNome malicioso começando com '=' e contendo ';' e '"'
    const maliciousXml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-valida.xml"), "utf8")
      .replace("EMPRESA SINTETICA MODELO LTDA", '=CMD|" /C calc"!A0;EMPRESA');
    const maliciousFile = path.join(outDir, "maliciosa.xml");
    fs.writeFileSync(maliciousFile, maliciousXml, "utf8");

    // CSV inferido automaticamente pela extensão .csv
    const csvRun = invokeCliInMemory(
      ["conferir", FIXTURES_DIR, maliciousFile, "--saida", csvPath],
      { cwd: REPO_ROOT },
    );
    expect(csvRun.exitCode).toBe(1);
    expect(csvRun.stdout).toContain("Relatório gravado em:");

    const csvRaw = fs.readFileSync(csvPath, "utf8");
    expect(csvRaw.startsWith("\uFEFF")).toBe(true);
    const csvWithoutBom = csvRaw.slice(1);
    const lines = csvWithoutBom.trim().split("\r\n");
    expect(lines[0]).toBe(
      "arquivo;chave_acesso;emitente_documento;emitente_nome;data_emissao;resultado;tipo_registro;codigo;severidade;item;campo;valor_esperado;valor_encontrado;diferenca_centavos;diferenca_formatada;fundamentacao;mensagem;repetida_de;o_que_fazer;tipo_documento;data_competencia;causa;rejeicao;situacao_rejeicao;natureza",
    );
    // Verifica neutralização de formula injection + aspas dobradas RFC 4180
    expect(csvWithoutBom).toContain(`"'=CMD|"" /C calc""!A0;EMPRESA"`);

    // Testes diretos de todos os gatilhos de formula injection
    for (const prefix of ["=", "+", "-", "@", "\t", "\r", "\n"]) {
      expect(neutralizeCsvFormula(`${prefix}PAYLOAD`)).toBe(`'${prefix}PAYLOAD`);
    }
    expect(escapeCsvCell('texto "com" aspas;ponto')).toBe('"texto ""com"" aspas;ponto"');
    expect(formatBigIntCentsBrl(-123456n)).toBe("-R$ 1.234,56");

    // JSON gerado via --saida
    const jsonRun = invokeCliInMemory(["conferir", FIXTURES_DIR, "--saida", jsonPath], {
      cwd: REPO_ROOT,
    });
    expect(jsonRun.exitCode).toBe(1);
    const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as {
      schemaVersion: number;
      summary: {
        totalInvoices: number;
        totalIbsDifferenceCents: number;
        totalCbsDifferenceCents: number;
        totalIbsDifferenceFormatted: string;
        totalCbsDifferenceFormatted: string;
      };
      invoices: Array<{ document: { issuer: { taxIdFormatted: string; name: string } | null } }>;
    };
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.summary.totalInvoices).toBe(100);
    expect(parsed.summary.totalIbsDifferenceCents).toBe(166);
    expect(parsed.summary.totalCbsDifferenceCents).toBe(3022);
    expect(parsed.summary.totalIbsDifferenceFormatted).toBe("+R$ 1,66");
    expect(parsed.summary.totalCbsDifferenceFormatted).toBe("+R$ 30,22");
    expect(parsed.invoices[0]?.document.issuer).toMatchObject({
      taxIdFormatted: "00.000.000/0001-91",
      name: "EMPRESA SINTETICA MODELO LTDA",
    });
  });

  it("retorna códigos de saída 0, 1 e 2 tanto em memória quanto pelo binário compilado", () => {
    // 0 — nota válida
    const okMem = invokeCliInMemory(["conferir", path.join(FIXTURES_DIR, "nfe-valida.xml")], {
      cwd: REPO_ROOT,
    });
    expect(okMem.exitCode).toBe(0);

    // 1 — nota com divergência
    const divMem = invokeCliInMemory(
      ["conferir", path.join(FIXTURES_DIR, "nfe-cr004-cbs-divergente.xml")],
      { cwd: REPO_ROOT },
    );
    expect(divMem.exitCode).toBe(1);

    // 2 — erro de uso e pasta inexistente
    expect(invokeCliInMemory([]).exitCode).toBe(2);
    expect(invokeCliInMemory(["conferir", "pasta-inexistente-xyz"]).exitCode).toBe(2);

    // Verifica execução real do binário compilado se dist/index.js já existir
    if (fs.existsSync(CLI_DIST_BIN)) {
      const okOut = execFileSync(
        process.execPath,
        [CLI_DIST_BIN, "conferir", path.join(FIXTURES_DIR, "nfe-valida.xml")],
        { cwd: REPO_ROOT, encoding: "utf8" },
      );
      expect(okOut).toContain("OK                 : 1");

      let divStatus = 0;
      try {
        execFileSync(process.execPath, [CLI_DIST_BIN, "conferir", FIXTURES_DIR], {
          cwd: REPO_ROOT,
          encoding: "utf8",
        });
      } catch (err) {
        divStatus = (err as { status?: number }).status ?? 0;
      }
      expect(divStatus).toBe(1);

      let errStatus = 0;
      try {
        execFileSync(process.execPath, [CLI_DIST_BIN, "conferir", "pasta-inexistente-xyz"], {
          cwd: REPO_ROOT,
          encoding: "utf8",
          stdio: "pipe",
        });
      } catch (err) {
        errStatus = (err as { status?: number }).status ?? 0;
      }
      expect(errStatus).toBe(2);
    }
  });
});

describe("@audita-reforma/cli — nota repetida e limite de ocorrências", () => {
  const divergent = fs.readFileSync(
    path.join(FIXTURES_DIR, "nfe-cr004-cbs-divergente.xml"),
    "utf8",
  );

  function createBatchDir(): string {
    const dir = createTempDir("audita-repetida-");
    fs.writeFileSync(path.join(dir, "a.xml"), divergent, "utf8");
    fs.writeFileSync(path.join(dir, "b.xml"), divergent, "utf8");
    return dir;
  }

  it.each<[string, string, string, readonly string[]]>([
    ["limpo", "nfe-valida.xml", "Nenhuma divergência de valor encontrada.", []],
    [
      "só com não conferida",
      "nfe-cr007-compra-estado-2028.xml",
      "Nenhuma divergência no valor do IBS e da CBS dos itens ou serviços, no que foi possível conferir.",
      ["1 nota não conferida ficou fora da soma."],
    ],
  ])("lote %s: impacto zero", (_label, fixture, headline, caveats) => {
    const { stdout } = invokeCliInMemory(["conferir", path.join(FIXTURES_DIR, fixture)]);
    expect(stdout).toMatch(/ {4}Total {2}R\$ 0,00 {3}R\$ 0,00\n/);
    expect(stdout).toContain(`  ${headline}\n`);
    expect(stdout.includes("O impacto pode estar incompleto:")).toBe(caveats.length > 0);
    for (const caveat of caveats) {
      expect(stdout).toContain(`    - ${caveat}\n`);
    }
  });

  it("sem nenhum arquivo lido não mostra número; pasta vazia não mostra impacto", () => {
    const dir = createTempDir("audita-impacto-");
    expect(invokeCliInMemory(["conferir", dir], { cwd: dir }).stdout).not.toContain("Impacto");
    fs.writeFileSync(path.join(dir, "ruim.xml"), "<NFe>", "utf8");
    const { stdout } = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(stdout).toContain("Impacto não calculado: nenhum arquivo do lote pôde ser conferido.");
    expect(stdout).not.toContain("Líquida");
  });

  it("soma a nota repetida uma vez e a sinaliza no texto e no aviso de arquivo gravado", () => {
    const dir = createBatchDir();
    const text = invokeCliInMemory(["conferir", dir], { cwd: dir });
    expect(text.exitCode).toBe(1);
    expect(text.stdout).toContain(
      "Nota repetida   : Chave de acesso repetida: já consta em a.xml.",
    );
    expect(text.stdout).toContain("Com divergências   : 2");
    expect(text.stdout).toContain("Repetidas          : 1");
    expect(text.stdout).toMatch(/ {4}CBS {4}\+R\$ 0,60 {3}R\$ 0,60\n/);
    expect(text.stdout).toContain("  Cada chave de acesso entra uma única vez nas diferenças.");

    const saved = invokeCliInMemory(["conferir", dir, "--saida", "r.json"], { cwd: dir });
    expect(saved.stdout).toContain("Repetidas: 1");
    expect(saved.stdout).toMatch(/^ {2}CBS {4}\+R\$ 0,60 {3}R\$ 0,60$/m);
    expect(saved.stdout).toContain(
      "\nNa soma líquida, as notas destacaram R$ 0,60 a mais que o recalculado.\n",
    );
  });

  it("avisa os detalhes omitidos e mantém contadores, somas e código de saída", () => {
    const dir = createBatchDir();
    const { exitCode, stdout } = invokeCliInMemory(["conferir", dir], {
      cwd: dir,
      maxOccurrences: 0,
    });
    expect(exitCode).toBe(1);
    expect(stdout).toContain("Com divergências   : 2");
    expect(stdout).toContain(
      "Na soma líquida, as notas destacaram R$ 0,60 a mais que o recalculado.",
    );
    expect(stdout.match(/Detalhes omitidos: /g)).toHaveLength(2);
    expect(stdout).toMatch(/Atenção: \d+ ocorrências do lote sem detalhe/);
    expect(stdout).not.toContain("Mensagem:");
  });
});

describe("@audita-reforma/cli — gravação do relatório em partes", () => {
  it("grava as partes em ordem e não deixa arquivo temporário", () => {
    const dir = createTempDir("audita-partes-");
    const saved = writeOutputFile("sub/r.txt", ["um;", "dois — ç;", "três"], dir);
    expect(saved).toBe(path.join(dir, "sub", "r.txt"));
    expect(fs.readFileSync(saved, "utf8")).toBe("um;dois — ç;três");
    expect(fs.readdirSync(path.join(dir, "sub"))).toEqual(["r.txt"]);
  });

  it("preserva o relatório anterior quando a gravação falha no meio", () => {
    const dir = createTempDir("audita-falha-");
    fs.writeFileSync(path.join(dir, "r.txt"), "anterior", "utf8");
    function* failing(): Generator<string> {
      yield "começo";
      throw new Error("disco cheio");
    }
    expect(() => writeOutputFile("r.txt", failing(), dir)).toThrow("disco cheio");
    expect(fs.readFileSync(path.join(dir, "r.txt"), "utf8")).toBe("anterior");
    expect(fs.readdirSync(dir)).toEqual(["r.txt"]);

    writeOutputFile("r.txt", ["novo"], dir);
    expect(fs.readFileSync(path.join(dir, "r.txt"), "utf8")).toBe("novo");
  });

  it("recusa caminho de saída que é uma pasta", () => {
    const dir = createTempDir("audita-pasta-");
    const { exitCode, stderr } = invokeCliInMemory(["conferir", FIXTURES_DIR, "--saida", dir]);
    expect(exitCode).toBe(2);
    expect(stderr).toContain("aponta para um diretório existente");
  });
});
