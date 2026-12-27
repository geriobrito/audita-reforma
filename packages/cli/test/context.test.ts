import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTEXT_QUESTIONS } from "@audita-reforma/core";
import { runCli } from "../src/cli.js";
import { CONTEXT_LIMITS } from "../src/context-file.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const INTERMEDIARY = "nfse-sem-destaque-com-intermediario.xml";
const NO_PIS_COFINS = "nfse-sem-pis-cofins.xml";
const FORMATS = ["texto", "csv", "json"] as const;

let folder = "";

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "audita-contexto-"));
  for (const name of [INTERMEDIARY, NO_PIS_COFINS]) {
    fs.mkdirSync(path.join(folder, "notas"), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, "fixtures", name), path.join(folder, "notas", name));
  }
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function invoke(argv: readonly string[], cwd = folder) {
  let stdout = "";
  let stderr = "";
  const exitCode = runCli(argv, {
    cwd,
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });
  return { exitCode, stdout, stderr };
}

/** Grava o conteúdo como está, para testar também o que não é JSON, e confere a pasta de notas. */
function auditWithText(content: string | Buffer, ...extra: readonly string[]) {
  fs.writeFileSync(path.join(folder, "contexto.json"), content);
  return invoke(["conferir", "notas", "--contexto", "contexto.json", ...extra]);
}

const toFile = (...confirmations: readonly unknown[]) =>
  JSON.stringify({ schemaVersion: 1, confirmations });
const auditWith = (confirmations: readonly unknown[], ...extra: readonly string[]) =>
  auditWithText(toFile(...confirmations), ...extra);

const platform = (answer: string, ...files: readonly string[]) => ({
  question: "digitalPlatform",
  answer,
  scope: { files: files.length > 0 ? files : [`notas/${INTERMEDIARY}`] },
});
const regime = (answer: string, scope: object = {}) => ({
  question: "issuerRegime",
  answer,
  scope: { issuerTaxId: "00000000000191", year: 2026, firstMonth: 12, lastMonth: 12, ...scope },
});

describe("--contexto: relatórios com as respostas do usuário", () => {
  it("mostra o bloco Confirmado pelo usuário, com o efeito, e confere o que a resposta destravou", () => {
    const before = invoke(["conferir", "notas"]);
    expect(before.exitCode).toBe(0);

    const { exitCode, stdout, stderr } = auditWith([platform("none"), regime("mei")]);
    expect(stderr).toBe("");
    expect(exitCode).toBe(1);
    expect(stdout).toContain(
      [
        "  Confirmado pelo usuário (2):",
        "    - Qual era o regime deste emitente no período? MEI",
        "      Efeito: contradiz a nota, que prevalece",
        "    - Nesta nota, houve plataforma digital na operação? Não houve plataforma digital",
        "      Efeito: resolveu a dúvida desta pergunta",
        "  Divergências (1), em 1 causa:",
      ].join("\n"),
    );
    expect(stdout).toContain('Conferido com base na sua confirmação: "Não houve plataforma digital".');
    expect(stdout).not.toMatch(/comprovad|verificado pelo/i);
  });

  it("grava as respostas no JSON e no CSV", () => {
    const { invoices } = JSON.parse(auditWith([platform("none")], "--formato", "json").stdout) as {
      invoices: { file: string; confirmations?: unknown }[];
    };
    expect(invoices.map(({ file, confirmations }) => [file, confirmations])).toEqual([
      [
        `notas/${INTERMEDIARY}`,
        [expect.objectContaining({ answer: "none", source: "user", effect: "applied" })],
      ],
      [`notas/${NO_PIS_COFINS}`, undefined],
    ]);

    const [header, first] = auditWith([platform("none")], "--formato=csv").stdout.split("\r\n");
    expect(header).toMatch(/;natureza;contexto_confirmado;efeito_contexto$/);
    expect(first).toMatch(/;"Nesta nota, houve plataforma digital na operação\? .*";"aplicada"$/);
  });

  it("aceita a nota pelo caminho do relatório, relativo ou absoluto, e o CNPJ com pontuação", () => {
    const paths = [`./notas/../notas/${INTERMEDIARY}`, path.join(folder, "notas", INTERMEDIARY)];
    for (const file of paths) {
      expect(auditWith([platform("none", file)]).stdout).toContain("Confirmado pelo usuário (1):");
    }
    const { stdout } = auditWith([regime("mei", { issuerTaxId: "00.000.000/0001-91" })]);
    expect(stdout.split("Confirmado pelo usuário (1):")).toHaveLength(3);
  });

  it.each(FORMATS)("sem resposta que valha, a saída em %s é idêntica à de sem contexto", (format) => {
    const argv = ["conferir", "fixtures", "--formato", format];
    const before = invoke(argv, REPO_ROOT);
    expect(before.stdout).not.toMatch(/confirmations|contexto_confirmado|Confirmado pelo usuário/);
    const contextPath = path.join(folder, "contexto.json");
    for (const confirmations of [[], [regime("unknown")]]) {
      fs.writeFileSync(contextPath, toFile(...confirmations));
      expect(invoke([...argv, "--contexto", contextPath], REPO_ROOT)).toEqual(before);
    }
  });

  it("avisa em stderr quando a resposta não atinge nenhuma nota, sem mudar o relatório", () => {
    const before = invoke(["conferir", "notas"]);
    const { exitCode, stdout, stderr } = auditWith([
      regime("mei", { year: 2025 }),
      { ...regime("mei"), scope: { files: [`notas/${INTERMEDIARY}`] } },
    ]);
    expect({ exitCode, stdout }).toEqual({ exitCode: before.exitCode, stdout: before.stdout });
    expect(stderr).toMatch(
      /^Atenção: 2 respostas .* nenhuma nota conferida: confirmations\[0\], confirmations\[1\]\.scope\.files\[0\]\./,
    );
  });
});

describe("--contexto: exemplo do README", () => {
  it("é aceito e atinge as notas sintéticas", () => {
    const readme = fs.readFileSync(path.join(REPO_ROOT, "packages/cli/README.md"), "utf8");
    const example = /```json\r?\n([\s\S]*?)```/.exec(readme)![1]!;
    const contextPath = path.join(folder, "contexto.json");
    fs.writeFileSync(contextPath, example);
    const { exitCode, stdout, stderr } = invoke(
      ["conferir", `fixtures/${INTERMEDIARY}`, "--contexto", contextPath],
      REPO_ROOT,
    );
    expect({ exitCode, stderr }).toEqual({ exitCode: 1, stderr: "" });
    expect(stdout).toContain("Confirmado pelo usuário (2):");
  });

  it("a tabela traz todas as perguntas e respostas, com os nomes do arquivo", () => {
    const readme = fs.readFileSync(path.join(REPO_ROOT, "packages/cli/README.md"), "utf8");
    for (const [question, { answers }] of Object.entries(CONTEXT_QUESTIONS)) {
      const row = readme.split("\n").find((line) => line.startsWith(`| \`${question}\` |`));
      const listed = [...row!.split("|")[3]!.matchAll(/`(\w+)`/g)].map(([, id]) => id);
      expect([...listed, "unknown"]).toEqual(answers.map(({ id }) => id));
    }
  });
});

describe("--contexto: arquivo recusado", () => {
  /** Recusa com código 2, sem relatório nenhum: nem na tela, nem no arquivo de saída. */
  function expectRefusal(content: string | Buffer, reason: string) {
    const output = path.join(folder, "relatorio.json");
    fs.writeFileSync(output, "relatório anterior");
    const { exitCode, stdout, stderr } = auditWithText(content, "--saida", "relatorio.json");
    expect(stderr).toContain(reason);
    expect(stderr).toMatch(
      /^Erro \[CONTEXT_FILE_INVALID\]: Arquivo de contexto recusado: .* Nenhuma nota foi conferida\.\n$/,
    );
    expect({ exitCode, stdout }).toEqual({ exitCode: 2, stdout: "" });
    expect(fs.readFileSync(output, "utf8")).toBe("relatório anterior");
  }

  it.each([
    ["vazio", "", "não é um JSON válido"],
    ["truncado", '{"schemaVersion":1,', "não é um JSON válido"],
    ["com erro na linha 3", '{\n"schemaVersion": 1,\nconfirmations: []}', "(veja a linha 3)"],
    ["em UTF-16", Buffer.from(`\uFEFF${toFile()}`, "utf16le"), "não é um JSON válido em UTF-8"],
    ["que é uma lista", "[]", "o arquivo deve ser um objeto com schemaVersion, confirmations."],
    ["nulo", "null", "o arquivo deve ser um objeto"],
    ["muito aninhado", "[".repeat(200_000), "não é um JSON válido"],
    ["sem versão", '{"confirmations":[]}', "o arquivo: falta o campo schemaVersion."],
    ["de outra versão", '{"schemaVersion":2,"confirmations":[]}', "schemaVersion deve ser 1."],
    ["sem lista", '{"schemaVersion":1,"confirmations":{}}', "confirmations deve ser uma lista."],
  ])("malformado: %s", (_name, content, reason) => {
    expectRefusal(content, reason);
  });

  it("aceita JSON com BOM, que editores do Windows gravam", () => {
    expect(auditWithText(`\uFEFF${toFile(platform("none"))}`).exitCode).toBe(1);
  });

  it.each<readonly [string, unknown, string]>([
    ["resposta que não é objeto", "none", "confirmations[0] deve ser um objeto"],
    [
      "pergunta desconhecida",
      { ...platform("none"), question: "toString" },
      'confirmations[0].question deve ser um destes valores: issuerRegime, specificRegime, digitalPlatform, pisCofins. Veio "toString".',
    ],
    [
      "resposta de outra pergunta",
      platform("mei"),
      'confirmations[0].answer deve ser um destes valores: none, present, unknown. Veio "mei".',
    ],
    ["resposta que não é texto", { ...platform("none"), answer: 1 }, "confirmations[0].answer deve"],
    ["sem alcance", { question: "pisCofins", answer: "none" }, "falta o campo scope"],
    ["lista vazia de notas", { ...platform("none"), scope: { files: [] } }, "está vazia"],
    ["nota sem nome", platform("none", " "), "files[0] deve ser o caminho de uma nota"],
    ["nota fora do lote", platform("none", "outra.xml"), 'cita a nota "outra.xml", que não está'],
    [
      "período em pergunta por nota",
      { ...platform("none"), scope: regime("mei").scope },
      'confirmations[0].scope tem o campo desconhecido "issuerTaxId". Campos aceitos: files.',
    ],
    ["CNPJ incompleto", regime("mei", { issuerTaxId: "191" }), "um CNPJ ou CPF completo"],
    ["CNPJ como número", regime("mei", { issuerTaxId: 191 }), "um CNPJ ou CPF completo"],
    ["mês 13", regime("mei", { lastMonth: 13 }), "lastMonth deve ser um número inteiro de 1 a 12"],
    ["mês entre aspas", regime("mei", { firstMonth: "1" }), "firstMonth deve ser um número"],
    ["ano quebrado", regime("mei", { year: 2026.5 }), "scope.year deve ser um número inteiro"],
    [
      "período invertido",
      regime("mei", { firstMonth: 12, lastMonth: 1 }),
      "firstMonth não pode vir depois de lastMonth",
    ],
  ])("valor inválido: %s", (_name, confirmation, reason) => {
    expectRefusal(toFile(confirmation), reason);
  });

  it.each([
    ["no arquivo", '{"schemaVersion":1,"confirmations":[],"nota":1}', 'o campo desconhecido "nota"'],
    [
      "na resposta",
      toFile({ ...platform("none"), observacao: "x" }),
      'confirmations[0] tem o campo desconhecido "observacao". Campos aceitos: question, answer, scope.',
    ],
    ["no alcance", toFile(regime("mei", { uf: "SP" })), 'o campo desconhecido "uf"'],
    ["__proto__", '{"__proto__":{"confirmations":[]},"schemaVersion":1}', '"__proto__"'],
    ["junto dos arquivos", toFile({ ...regime("mei"), scope: { files: ["a"], year: 1 } }), '"year"'],
  ])("campo desconhecido %s", (_name, content, reason) => {
    expectRefusal(content, reason);
  });

  it("não repete na tela caractere de controle nem texto enorme do arquivo", () => {
    const { stderr } = auditWithText(toFile({ [`\u001b[2J\u202e\n${"x".repeat(5_000)}`]: 1 }));
    // eslint-disable-next-line no-control-regex
    expect(stderr.trimEnd()).not.toMatch(/[\u0000-\u001f\u007f-\u009f\u202e]/);
    expect(stderr.length).toBeLessThan(400);
  });

  it.each<readonly [string, readonly unknown[], string]>([
    [
      "respostas diferentes para a mesma nota",
      [platform("none"), platform("present", `./notas/${INTERMEDIARY}`)],
      "confirmations[0].scope.files[0] e confirmations[1].scope.files[0] respondem à pergunta digitalPlatform para a mesma nota.",
    ],
    ["respostas iguais", [platform("none"), platform("none")], "resposta duplicada"],
    [
      "a mesma nota duas vezes na lista",
      [platform("none", `notas/${INTERMEDIARY}`, `notas/${INTERMEDIARY}`)],
      "files[0] e confirmations[0].scope.files[1]",
    ],
    [
      "períodos que se cruzam",
      [
        regime("mei", { firstMonth: 1, lastMonth: 6 }),
        regime("regular", { issuerTaxId: "00.000.000/0001-91", firstMonth: 6 }),
      ],
      "confirmations[0] e confirmations[1] respondem à pergunta issuerRegime para o mesmo emitente e mês.",
    ],
  ])("duplicada: %s", (_name, confirmations, reason) => {
    expectRefusal(toFile(...confirmations), reason);
  });

  it("aceita o mesmo emitente em períodos separados, e perguntas diferentes na mesma nota", () => {
    const { exitCode, stderr } = auditWith([
      regime("regular", { firstMonth: 11, lastMonth: 12 }),
      regime("unknown", { firstMonth: 1, lastMonth: 10 }),
      platform("none"),
      { ...platform("none"), question: "specificRegime" },
    ]);
    expect({ exitCode, stderr }).toEqual({ exitCode: 1, stderr: "" });
  });

  it("recusa campo repetido no mesmo objeto, que o JSON descartaria sem avisar", () => {
    const repeated = toFile(platform("none")).replace(
      '"answer":"none"',
      '"answer":"none","\\u0061nswer":"present"',
    );
    expectRefusal(repeated, 'o campo "answer" aparece duas vezes no mesmo objeto.');
    // Chaves, aspas e dois-pontos dentro de um texto não contam.
    expectRefusal(toFile(platform("none", '{"a":1,"a":2}\\')), "que não está entre os arquivos");
  });

  it("enorme: recusa pelo tamanho, sem ler o conteúdo como JSON", () => {
    expectRefusal(
      Buffer.alloc(CONTEXT_LIMITS.maxFileBytes + 1, " "),
      "Arquivo excede o limite máximo permitido de 2 MiB.",
    );
  });

  it("enorme: aceita o limite de entradas e recusa a primeira acima dele", () => {
    const { maxConfirmations, maxFilesPerConfirmation } = CONTEXT_LIMITS;
    const answers = Array.from({ length: maxConfirmations }, (_value, index) =>
      regime("unknown", { issuerTaxId: String(index).padStart(14, "0") }),
    );
    expect(auditWith(answers).exitCode).toBe(0);
    expectRefusal(
      toFile(...answers, platform("none")),
      `confirmations tem ${maxConfirmations + 1} entradas, e o limite é ${maxConfirmations}.`,
    );
    expectRefusal(
      toFile(platform("none", ...Array<string>(maxFilesPerConfirmation + 1).fill("a"))),
      `files tem ${maxFilesPerConfirmation + 1} entradas, e o limite é ${maxFilesPerConfirmation}.`,
    );
  });

  it("recusa arquivo inexistente, pasta e --saida igual ao arquivo de contexto", () => {
    for (const target of ["nao-existe.json", "notas"]) {
      const { exitCode, stdout, stderr } = invoke(["conferir", "notas", "--contexto", target]);
      expect({ exitCode, stdout }).toEqual({ exitCode: 2, stdout: "" });
      expect(stderr).toContain("Erro [CONTEXT_FILE_INVALID]");
    }
    const content = toFile(platform("none"));
    const { exitCode, stderr } = auditWithText(content, "--saida", "notas/../contexto.json");
    expect(exitCode).toBe(2);
    expect(stderr).toContain("--saida não pode apontar para o arquivo de --contexto.");
    expect(fs.readFileSync(path.join(folder, "contexto.json"), "utf8")).toBe(content);
  });
});
