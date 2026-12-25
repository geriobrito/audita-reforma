import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BlockedDownloadError } from "../scripts/download.mjs";
import { MAX_INSPECTED_FILES, runCheck } from "../scripts/nfe/check.mjs";
import {
  DOCUMENT_ISSUE_TITLE,
  FAILURE_ISSUE_TITLE,
  PROPOSAL_ISSUE_TITLE,
  TABLE_ISSUE_TITLE,
  parseReport,
  syncIssues,
} from "../scripts/nfe/issues.mjs";
import { parseNotices, parseSchedule } from "../scripts/nfe/portal.mjs";
import { MAX_DOCUMENT_BYTES, MAX_TABLE_BYTES } from "../scripts/nfe/read.mjs";
import { formatSummary } from "../scripts/nfe/report.mjs";
import { parseCbsRateRows } from "../scripts/parsers.mjs";
import { FETCH_LIMITS } from "../scripts/robot/fetcher.mjs";
import { readXlsxWorkbook } from "../scripts/xlsx-reader.mjs";
import { fakeGithub } from "./fake-github.js";
import {
  LIST_PAGES,
  type ListedFile,
  NOTICES_PAGE,
  type PortalNotice,
  SCHEDULE_PAGE,
  findPage,
  link,
  listPage,
  noticesPage,
  schedulePage,
  toFileUrl,
} from "./nfe-pages.js";
import { buildXlsx } from "./xlsx-builder.js";

const RUN_URL = "https://github.com/exemplo/exemplo/actions/runs/1";
const RATE_HEADER = [
  "Ano",
  "Alíquota a ser informada nos Documentos Fiscais",
  "Base Legal",
  "Data de atualização",
];
const rateWorkbook = (rate2027: number | string, sheetName = "Planilha1") =>
  buildXlsx({
    [sheetName]: [RATE_HEADER, [2026, 0.009, "art. 346", "2026-05-12"], [2027, rate2027, "art. 347", "2026-12-24"]],
  });

const sha256 = (content: string | Buffer) => createHash("sha256").update(content).digest("hex");
const RATES = rateWorkbook(0.104);
const NT_CONTENT = "%PDF-1.7 nota técnica sintética";

const CBS_TABLE = { id: "CBS1=", title: "Tabela de Alíquotas da CBS - Publicada em 24/12/2026" };
const CFOP_TABLE = { id: "CFOP=", title: "Tabela de CFOP - Publicada em 04/09/2026" };
const NT_OLD = { id: "NT61=", title: "Nota Técnica 2025.002 v.1.61 - Publicada em 09/12/2026", description: "IBS" };
const NT_CURRENT = { id: "NT62=", title: "Nota Técnica 2025.002 v1.62 - Publicada em 24/12/2026", description: "IBS" };
const IT_CURRENT = { id: "IT01=", title: "Informe Técnico 2026.002 v2.00 - Publicado em 24/12/2026" };
const ACT = { id: "ATO7=", title: "Ato Conjunto RFB/CGIBS nº 7" };
const TECHNICAL_ACT = { id: "ATC1=", title: "Ato Técnico Conjunto nº 1/2026" };
const NOTICES: readonly PortalNotice[] = [
  { id: 11, title: "Publicada a NT 2025.002" },
  { id: 10, title: "Manutenção programada" },
];
const LAYOUT_ROW = { document: "NF-e", scope: "Importação.", layout: "Publicado" };
const SIMPLES_ROW = { document: "Simples Nacional", scope: "Optantes.", layout: "Consultar" };
const SCHEDULE = schedulePage({ "1º de janeiro de 2027": [LAYOUT_ROW], "1º de março de 2027": [SIMPLES_ROW] });

const watch = (file: ListedFile, content: string) => ({
  id: file.id,
  title: file.title,
  size: Buffer.byteLength(content),
  sha256: sha256(content),
});
const KNOWN = {
  checkedAt: "2026-12-25",
  pages: {
    tabelas: [CBS_TABLE, CFOP_TABLE],
    "notas-tecnicas": [watch(NT_CURRENT, NT_CONTENT), NT_OLD],
    "informes-tecnicos": [IT_CURRENT],
    "atos-conjuntos": [watch(ACT, NT_CONTENT)],
    "atos-tecnicos": [TECHNICAL_ACT],
  },
  externalLinks: [],
  notices: parseNotices(Buffer.from(noticesPage(NOTICES))),
  schedule: parseSchedule(Buffer.from(SCHEDULE)),
};
const CATALOG = {
  workbooks: [
    {
      id: CBS_TABLE.id,
      sha256: sha256(RATES),
      size: RATES.length,
      filename: "IT 2026.002 v.2.00 - Aliquotas da CBS.xlsx",
      documentVersion: "IT 2026.002 v2.00",
      tables: { pCBS: { id: "pcbs", sheetName: "Planilha1" } },
    },
  ],
  tables: {
    cst: [],
    cClassTrib: [],
    cCredPres: [],
    pCBS: parseCbsRateRows(readXlsxWorkbook(RATES).getSheetRows("Planilha1"), "x"),
    pRedutor: [],
  },
};

type Reply = string | Buffer | (() => Response | Promise<Response>);
const pageUrl = (id: string) => findPage(id).url;
const withName = (content: string | Buffer, fileName: string) => () =>
  new Response(new Uint8Array(Buffer.from(content)), {
    headers: { "content-disposition": `attachment; filename=${fileName}` },
  });

/** Respostas sem nenhuma mudança; cada teste troca só o que interessa. */
const portal = (): Record<string, Reply> => ({
  [pageUrl("tabelas")]: listPage("tabelas", [CBS_TABLE, CFOP_TABLE]),
  [pageUrl("notas-tecnicas")]: listPage("notas-tecnicas", [NT_CURRENT], { expired: [NT_OLD] }),
  [pageUrl("informes-tecnicos")]: listPage("informes-tecnicos", [IT_CURRENT]),
  [pageUrl("atos-conjuntos")]: listPage("atos-conjuntos", [ACT]),
  [pageUrl("atos-tecnicos")]: listPage("atos-tecnicos", [TECHNICAL_ACT]),
  [NOTICES_PAGE.url]: noticesPage(NOTICES),
  [SCHEDULE_PAGE.url]: SCHEDULE,
  [toFileUrl(CBS_TABLE.id)]: RATES,
  [toFileUrl(NT_CURRENT.id)]: NT_CONTENT,
  [toFileUrl(ACT.id)]: NT_CONTENT,
});

interface Report {
  readonly complete: boolean;
  readonly canPropose: boolean;
  readonly tableChanges: readonly { readonly title: string; readonly lines: readonly string[] }[];
  readonly documentChanges: readonly { readonly title: string; readonly lines: readonly string[] }[];
  readonly failures: readonly { readonly kind: string; readonly url: string; readonly message: string }[];
  readonly externalLinks: readonly object[];
}

async function check(overrides: Readonly<Record<string, Reply>> = {}, options: object = {}) {
  const replies = { ...portal(), ...overrides };
  const requested: string[] = [];
  const sleeps: number[] = [];
  const result = await runCheck({
    known: KNOWN,
    catalog: CATALOG,
    sleepFn: async (ms: number) => void sleeps.push(ms),
    fallbackFn: async () => Promise.reject(new Error("curl sem conexão")),
    fetchFn: async (url: string) => {
      requested.push(url);
      const reply = replies[url];
      if (reply === undefined) {
        throw new Error(`endereço não esperado: ${url}`);
      }
      return typeof reply === "function"
        ? reply()
        : new Response(typeof reply === "string" ? reply : new Uint8Array(reply));
    },
    ...options,
  } as never);
  return { ...result, report: result.report as unknown as Report, requested, sleeps };
}

const networkError = () => Promise.reject(new TypeError("fetch failed", { cause: { code: "ECONNRESET" } }));

/** Passa pelo mesmo caminho do workflow: JSON em arquivo, lido pelo job de aviso. */
const sync = (github: ReturnType<typeof fakeGithub>, report: object | null, proposalResults = {}) =>
  syncIssues({
    report: report === null ? null : parseReport(JSON.stringify(report)),
    runUrl: RUN_URL,
    gh: github.gh,
    proposalResults,
  } as never);

const titles = (changes: readonly { readonly title: string }[]) => changes.map(({ title }) => title);

const BIOFUEL = { id: "BIO1=", title: "Tabela de Índice de Biocombustível do IBS - Publicada em 26/12/2026" };
const NEW_TABLE: Record<string, Reply> = {
  [pageUrl("tabelas")]: listPage("tabelas", [CBS_TABLE, CFOP_TABLE, BIOFUEL]),
  [toFileUrl(BIOFUEL.id)]: withName(buildXlsx({ Indice: [["cProdANP"], [320102001]] }), "IT_2025.004_v.1.30.xlsx"),
};
const NT_NEXT = { id: "NT63=", title: "Nota Técnica 2025.002 v1.63 - Publicada em 28/12/2026", description: "IBS" };
const NEW_VERSION: Record<string, Reply> = {
  [pageUrl("notas-tecnicas")]: listPage("notas-tecnicas", [NT_NEXT], { expired: [NT_CURRENT, NT_OLD] }),
  [toFileUrl(NT_NEXT.id)]: withName("%PDF-1.7 v1.63", "NT_2025.002_v1.63.pdf"),
};

describe("robô da NF-e: tabelas", () => {
  it("fica em silêncio quando nada mudou", async () => {
    const { report, sleeps, others } = await check();
    expect(report).toMatchObject({ complete: true, canPropose: false, tableChanges: [], documentChanges: [] });
    expect([sleeps, others]).toEqual([[], []]);
    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual([]);
  });

  it("avisa tabela nova sem 'alíquota' no título, com nome, versão, endereço e hash", async () => {
    const { report } = await check(NEW_TABLE);
    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create"]);
    const body = github.find(TABLE_ISSUE_TITLE)[0]?.body;
    expect(body).toContain("#### Tabela nova: Tabela de Índice de Biocombustível do IBS");
    expect(body).toContain("**Nome do arquivo:** `IT_2025.004_v.1.30.xlsx`");
    expect(body).toContain("**Versão:** 1.30 (documento 2025.004)");
    expect(body).toContain(`<${toFileUrl(BIOFUEL.id)}>`);
    expect(body).toMatch(/SHA-256 `[0-9a-f]{64}`/);
    expect(body).toContain("**Abas:** `Indice` (2 linhas)");
    expect(body).toContain("não reconheceu nenhuma das tabelas importadas");
    expect(body).toContain("**Nenhum dado nem regra foi alterado.**");
  });

  it("compara a tabela publicada em endereço novo e sugere o catálogo, sem propor pull request", async () => {
    const next = { id: "CBS2=", title: "Tabela de Alíquotas da CBS - Publicada em 10/01/2027" };
    const { report } = await check({
      [pageUrl("tabelas")]: listPage("tabelas", [next, CFOP_TABLE], { expired: [CBS_TABLE] }),
      [toFileUrl(next.id)]: withName(rateWorkbook(0.105, "Aba 2027"), "IT 2026.002 v.2.10 - CBS.xlsx"),
    });
    expect(report.canPropose).toBe(false);
    expect(titles(report.tableChanges)).toEqual([
      `Tabela publicada em endereço novo: ${next.title}`,
      `Tabela retirada da seção em vigor: ${CBS_TABLE.title}`,
    ]);
    const lines = report.tableChanges[0]!.lines.join("\n");
    expect(lines).toContain("0 incluídos, 0 retirados e 1 alterados");
    expect(lines).toContain("`rateBps` de `1040` para `1050`");
    expect(lines).toContain('documentVersion: "IT 2026.002 v2.10"');
    expect(lines).toContain('pCBS: { id: "nfe-it-2026-002-v2.10-pcbs", sheetName: "Aba 2027" }');
    expect(report.tableChanges[1]!.lines.join("\n")).toContain("o pacote ainda usa este arquivo");
  });

  it("tabela trocada no mesmo endereço vai para a issue e libera a proposta", async () => {
    const { report } = await check({ [toFileUrl(CBS_TABLE.id)]: rateWorkbook(0.105) });
    expect(report).toMatchObject({ complete: true, canPropose: true });
    expect(titles(report.tableChanges)).toEqual([`Arquivo diferente no mesmo endereço: ${CBS_TABLE.title}`]);
    expect(report.tableChanges[0]!.lines.join("\n")).toContain("propõe um pull request para revisão");
  });

  it("aba renomeada é mudança, e não queda de rede, e não tenta gerar o pull request", async () => {
    const { report } = await check({ [toFileUrl(CBS_TABLE.id)]: rateWorkbook(0.104, "Planilha nova") });
    expect(report).toMatchObject({ complete: true, canPropose: false, failures: [] });
    expect(report.tableChanges[0]!.lines.join("\n")).toContain("a tabela `pCBS` não foi encontrada na aba");
  });

  it("arquivo que não é planilha é avisado sem interromper a conferência", async () => {
    const { report } = await check({ ...NEW_TABLE, [toFileUrl(BIOFUEL.id)]: "%PDF-1.7 em vez de planilha" });
    expect(report.complete).toBe(true);
    expect(report.tableChanges[0]!.lines.join("\n")).toContain("não reconheceu o formato do arquivo");
  });

  it("tabela sem relação com a reforma fica só no resumo", async () => {
    const other = { id: "MUN1=", title: "Tabela de Municípios - Publicada em 26/12/2026" };
    const result = await check({
      [pageUrl("tabelas")]: listPage("tabelas", [CBS_TABLE, CFOP_TABLE, other]),
      [toFileUrl(other.id)]: buildXlsx({ Municipios: [["Código"], [5103403]] }),
    });
    expect(result.report.tableChanges).toEqual([]);
    expect(formatSummary(result as never)).toContain("Documentos > Diversos: Tabela de Municípios");
  });
});

describe("robô da NF-e: documentos, avisos e cronograma", () => {
  it("distingue nota técnica nova de versão nova, com a versão anterior", async () => {
    const { report } = await check(NEW_VERSION);
    expect(titles(report.documentChanges)).toEqual([`Versão nova: ${NT_NEXT.title} (antes, v1.62)`]);
    expect(report.documentChanges[0]!.lines).toContain("- **Nome do arquivo:** `NT_2025.002_v1.63.pdf`");

    const other = { id: "NT99=", title: "Nota Técnica 2027.001 v1.00 - Publicada em 04/01/2027", description: "RTC" };
    const second = await check({
      [pageUrl("notas-tecnicas")]: listPage("notas-tecnicas", [other, NT_CURRENT], { expired: [NT_OLD] }),
      [toFileUrl(other.id)]: "%PDF-1.7 nova",
    });
    expect(titles(second.report.documentChanges)).toEqual([`Documento novo: ${other.title}`]);
    expect(second.report.tableChanges).toEqual([]);
  });

  it("avisa PDF trocado no mesmo endereço, título alterado e nota retirada sem sucessora", async () => {
    const renamed = { ...NT_CURRENT, title: "Nota Técnica 2025.002 v1.62 - Publicada em 29/12/2026" };
    const { report } = await check({
      [pageUrl("notas-tecnicas")]: listPage("notas-tecnicas", [renamed], { expired: [NT_OLD] }),
      [toFileUrl(NT_CURRENT.id)]: "%PDF-1.7 outro conteúdo",
      [pageUrl("atos-conjuntos")]: listPage("atos-conjuntos", [TECHNICAL_ACT]),
      [toFileUrl(TECHNICAL_ACT.id)]: "%PDF-1.7 ato",
    });
    expect(titles(report.documentChanges)).toEqual([
      `Documento novo: ${TECHNICAL_ACT.title}`,
      `Arquivo diferente no mesmo endereço: ${NT_CURRENT.title}`,
      `Título alterado: ${renamed.title}`,
      `Documento retirado da seção em vigor: ${ACT.title}`,
    ]);
  });

  it("avisa cronograma alterado com o que saiu e o que entrou, e não repete", async () => {
    const changed = {
      [SCHEDULE_PAGE.url]: schedulePage({ "1º de janeiro de 2027": [LAYOUT_ROW], "1º de abril de 2027": [SIMPLES_ROW] }),
    };
    const github = fakeGithub();
    for (let day = 0; day < 3; day += 1) {
      sync(github, (await check(changed)).report);
    }
    expect(github.takeWrites()).toEqual(["create"]);
    const body = github.find(DOCUMENT_ISSUE_TITLE)[0]?.body ?? "";
    const [, removed = "", added = ""] = /\*\*Saiu:\*\*([\s\S]*?)\*\*Entrou:\*\*([\s\S]*?)<!--/.exec(body) ?? [];
    expect(removed).toContain("1º de março de 2027: Simples Nacional | Optantes.");
    expect(added).toContain("1º de abril de 2027: Simples Nacional | Optantes.");
    expect(body).not.toContain("Importação.");
  });

  it("aviso da reforma ou de mudança de data abre issue; os demais ficam no resumo", async () => {
    const result = await check({
      [NOTICES_PAGE.url]: noticesPage([
        { id: 14, title: "Comunica alteração de datas de implantação de notas técnicas" },
        { id: 13, title: "Publicado Ato Conjunto RFB/CGIBS nº 30" },
        { id: 12, title: "Pacote de liberação" },
        ...NOTICES,
        { id: 3, title: "Aviso antigo da reforma tributária" },
      ]),
    });
    expect(titles(result.report.documentChanges)).toEqual([
      "Aviso novo: Comunica alteração de datas de implantação de notas técnicas",
      "Aviso novo: Publicado Ato Conjunto RFB/CGIBS nº 30",
    ]);
    expect(result.others).toEqual(["Aviso novo: Pacote de liberação"]);
  });

  it("limita os arquivos novos baixados por execução sem deixar nenhum de fora do aviso", async () => {
    const files = Array.from({ length: MAX_INSPECTED_FILES + 2 }, (_, index) => ({
      id: `N${index}=`,
      title: `Nota Técnica 2027.${String(index + 1).padStart(3, "0")} v1.00`,
      description: "IBS",
    }));
    const { report, requested } = await check({
      [pageUrl("notas-tecnicas")]: listPage("notas-tecnicas", [NT_CURRENT, ...files]),
      ...Object.fromEntries(files.map(({ id }) => [toFileUrl(id), "%PDF-1.7"])),
    });
    expect(requested.filter((url) => url.includes("conteudo=N") && !url.includes("NT62"))).toHaveLength(
      MAX_INSPECTED_FILES,
    );
    expect(report.documentChanges).toHaveLength(files.length);
    expect(report.documentChanges.at(-1)!.lines.join()).toContain("passou do limite de arquivos por execução");
    expect(report.complete).toBe(true);
  });
});

describe("robô da NF-e: repetição e issues", () => {
  it("a mesma mudança em cinco dias gera um aviso só, e a segunda mudança, um comentário", async () => {
    const github = fakeGithub();
    for (let day = 0; day < 5; day += 1) {
      sync(github, (await check({ ...NEW_TABLE, ...NEW_VERSION })).report);
    }
    expect(github.takeWrites()).toEqual(["create", "create"]);

    const second = await check({ ...NEW_TABLE, ...NEW_VERSION, [toFileUrl(CBS_TABLE.id)]: rateWorkbook(0.105) });
    sync(github, second.report);
    sync(github, second.report);
    expect(github.takeWrites()).toEqual(["comment", "edit"]);
    const [issue] = github.find(TABLE_ISSUE_TITLE);
    expect(issue?.comments[0]).toContain("Arquivo diferente no mesmo endereço");
    expect(issue?.comments[0]).not.toContain("Biocombustível");
  });

  it("nunca fecha as issues de mudança nem usa issue aberta por outra pessoa", async () => {
    const github = fakeGithub([
      { title: TABLE_ISSUE_TITLE, author: { login: "outra-pessoa" }, body: "texto alheio" },
    ]);
    sync(github, (await check({ ...NEW_TABLE, ...NEW_VERSION })).report);
    sync(github, (await check()).report);
    expect(github.takeWrites()).toEqual(["create", "create"]);
    expect(github.find(TABLE_ISSUE_TITLE).map(({ open }) => open)).toEqual([true, true]);
    expect(github.find(TABLE_ISSUE_TITLE)[0]?.body).toBe("texto alheio");
  });

  it("se não conseguir listar as issues, falha sem criar outra", async () => {
    const github = fakeGithub();
    const { report } = await check(NEW_TABLE);
    const gh = (args: readonly string[], input?: string) => {
      if (args[1] === "list") {
        throw new Error("HTTP 502");
      }
      return github.gh(args, input);
    };
    expect(() => syncIssues({ report, runUrl: RUN_URL, gh } as never)).toThrow("HTTP 502");
    expect(github.takeWrites()).toEqual([]);
  });

  it("falha ao gerar ou abrir o pull request tem issue própria, sem repetir e sem fechar sozinha", async () => {
    const github = fakeGithub();
    const { report } = await check();
    sync(github, report, { build: "success", propose: "success" });
    sync(github, report, { build: "skipped", propose: "skipped" });
    expect(github.takeWrites()).toEqual([]);

    sync(github, report, { build: "failure", propose: "skipped" });
    sync(github, report, { build: "failure", propose: "skipped" });
    sync(github, report, { build: "success", propose: "success" });
    expect(github.takeWrites()).toEqual(["create"]);
    const [issue] = github.find(PROPOSAL_ISSUE_TITLE);
    expect(issue?.open).toBe(true);
    expect(issue?.body).toContain("Importação ou testes da tabela nova");

    sync(github, report, { build: "success", propose: "failure" });
    expect(github.takeWrites()).toEqual(["comment", "edit"]);
    expect(github.find(FAILURE_ISSUE_TITLE)).toEqual([]);
  });

  it("texto da página não injeta marcação, menção nem marcador do robô", async () => {
    const hostile = "@alguem &lt;!-- robo-nfe:fim --&gt; [x](https://exemplo.invalid) `a` #1 IBS";
    const { report } = await check({
      [pageUrl("tabelas")]: listPage("tabelas", [CBS_TABLE, CFOP_TABLE, { id: "MAU1=", title: hostile }]),
      [toFileUrl("MAU1=")]: withName(
        buildXlsx({ "`<!-- robo-nfe:fim -->` @alguem": [["a"]] }),
        "`x`<!-- robo-nfe:fim -->.xlsx",
      ),
      [SCHEDULE_PAGE.url]: schedulePage({ "2027": [{ ...LAYOUT_ROW, scope: "&lt;!-- robo-nfe:fim --&gt;`" }] }),
    });
    const github = fakeGithub();
    sync(github, report);
    for (const title of [TABLE_ISSUE_TITLE, DOCUMENT_ISSUE_TITLE]) {
      const body = github.find(title)[0]?.body ?? "";
      expect(body.match(/<!-- robo-nfe:fim -->/g)).toHaveLength(1);
      expect(body.replace(/`[^`\n]*`/g, "")).not.toMatch(/@alguem|\]\(/);
    }
  });
});

describe("robô da NF-e: acesso", () => {
  it("queda passageira some na segunda rodada, que repete só o que falhou", async () => {
    let calls = 0;
    const url = toFileUrl(NT_CURRENT.id);
    const { report, requested, sleeps } = await check({
      [url]: () => {
        calls += 1;
        return calls <= FETCH_LIMITS.maxAttempts ? networkError() : new Response(NT_CONTENT);
      },
    });
    expect(report.complete).toBe(true);
    expect(sleeps).toEqual([...FETCH_LIMITS.retryDelaysMs, FETCH_LIMITS.secondRoundDelayMs]);
    expect(requested.filter((item) => item === SCHEDULE_PAGE.url)).toHaveLength(1);
  });

  it("usa o curl só quando o fetch não conecta, e o nome do arquivo continua disponível", async () => {
    const asked: string[] = [];
    const { report } = await check(
      { ...NEW_VERSION, [toFileUrl(NT_NEXT.id)]: networkError },
      {
        fallbackFn: async (url: string) => {
          asked.push(url);
          const headers = new Headers({ "content-disposition": "attachment; filename=NT.pdf" });
          return { content: Buffer.from("%PDF-1.7"), headers };
        },
      },
    );
    expect(asked).toEqual([toFileUrl(NT_NEXT.id)]);
    expect(report.complete).toBe(true);
    expect(report.documentChanges[0]!.lines).toContain("- **Nome do arquivo:** `NT.pdf`");
  });

  it.each([
    ["conexão recusada", networkError, "falha de conexão (ECONNRESET)"],
    ["site fora do ar", () => new Response("x", { status: 503 }), "HTTP 503"],
  ])("%s no gov.br é repetida e aparece como é, sem curl nem falso redirecionamento", async (_name, reply, message) => {
    const asked: string[] = [];
    const { report, requested } = await check(
      { [SCHEDULE_PAGE.url]: reply },
      {
        // É o que o curl do Portal faz com qualquer outro domínio.
        fallbackFn: async (url: string) => {
          asked.push(url);
          throw new BlockedDownloadError("URL fora da origem oficial permitida");
        },
      },
    );
    expect(asked).toEqual([]);
    expect(requested.filter((url) => url === SCHEDULE_PAGE.url)).toHaveLength(2 * FETCH_LIMITS.maxAttempts);
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "access", url: SCHEDULE_PAGE.url, message }),
    ]);
  });

  it("domínio que não conecta para na primeira fonte, com a etapa da falha, e não conta como sem mudança", async () => {
    const probed: string[] = [];
    const replies = portal();
    const isPortal = (url: string) => url.startsWith("https://www.nfe.fazenda.gov.br/");
    const requested: string[] = [];
    const { report, allChanges } = await check({}, {
      rounds: 1,
      fetchFn: async (url: string) => {
        requested.push(url);
        return isPortal(url) ? networkError() : new Response(replies[url] as string);
      },
      probeFn: async (host: string) => {
        probed.push(host);
        return { isReachable: false, detail: "DNS ok, 192.0.2.1; TCP: sem resposta em 10 s" };
      },
    });
    expect(probed).toEqual(["www.nfe.fazenda.gov.br"]);
    expect(new Set(requested.filter(isPortal)).size).toBe(1);
    expect(requested).toContain(SCHEDULE_PAGE.url);
    // Todas as fontes do Portal viram falha; só o cronograma foi lido.
    expect(report.failures).toHaveLength(Object.keys(replies).length - 1);
    expect(report.failures.slice(1).every(({ message }) => message.startsWith("não tentada"))).toBe(true);
    expect([report.complete, report.canPropose, allChanges]).toEqual([false, false, []]);

    const github = fakeGithub();
    sync(github, report);
    const body = github.find(FAILURE_ISSUE_TITLE)[0]?.body ?? "";
    expect(github.takeWrites()).toEqual(["create"]);
    expect(body).toContain("falha de conexão (ECONNRESET); DNS ok, 192.0.2.1; TCP: sem resposta em 10 s.");
    expect(body).toContain("npm run check:dados");
  });

  it("falha de uma página só não interrompe o domínio que conecta", async () => {
    const { report } = await check(
      { [pageUrl("notas-tecnicas")]: networkError },
      { rounds: 1, probeFn: async () => ({ isReachable: true, detail: "DNS, TCP e TLS ok, 192.0.2.1" }) },
    );
    expect(report.failures.map(({ url }) => url)).toEqual([pageUrl("notas-tecnicas")]);
  });

  it("timeout persistente vai só para a issue de acesso, sem travar nem esconder a mudança", async () => {
    const limits = {
      ...FETCH_LIMITS,
      attemptTimeoutMs: 20,
      retryDelaysMs: [1],
      fileBudgetMs: 70,
      hostBudgetMs: 90,
      secondRoundDelayMs: 1,
    };
    const replies = { ...portal(), ...NEW_VERSION };
    const started = Date.now();
    const { report } = await check({}, {
      limits,
      sleepFn: undefined,
      fetchFn: (url: string, { signal }: { signal: AbortSignal }) => {
        if (url === SCHEDULE_PAGE.url) {
          return new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason));
          });
        }
        const reply = replies[url]!;
        return Promise.resolve(
          typeof reply === "function"
            ? reply()
            : new Response(typeof reply === "string" ? reply : new Uint8Array(reply)),
        );
      },
    });
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "access", url: SCHEDULE_PAGE.url, message: "tempo esgotado" }),
    ]);

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create", "create"]);
    expect(github.find(DOCUMENT_ISSUE_TITLE)[0]?.body).not.toContain("tempo esgotado");
    expect(github.find(FAILURE_ISSUE_TITLE)[0]?.body).toContain("**Isto não é aviso de versão nova.**");
  });

  it("só fecha a issue de acesso com todas as fontes lidas, e não com sucesso parcial", async () => {
    const github = fakeGithub();
    const down = { [toFileUrl(NT_CURRENT.id)]: networkError };
    sync(github, (await check({ ...down, [SCHEDULE_PAGE.url]: networkError })).report);
    const [issue] = github.find(FAILURE_ISSUE_TITLE);

    sync(github, (await check(down)).report);
    expect([issue?.open, issue?.comments]).toEqual([true, []]);

    // Verificação interrompida, resultado vazio ou adulterado também não fecham.
    for (const raw of ["", "{}", '{"complete":true,"failures":[{}],"tableChanges":[],"documentChanges":[],"externalLinks":[],"sourceCount":9}']) {
      expect(parseReport(raw)).toBeNull();
    }
    sync(github, null);
    expect(issue?.open).toBe(true);
    expect(issue?.body).toContain("A verificação não terminou");

    github.takeWrites();
    sync(github, (await check()).report);
    expect(github.takeWrites()).toEqual(["close"]);
    expect(issue?.open).toBe(false);
  });

  it.each([
    ["documento", NT_CURRENT.id, MAX_DOCUMENT_BYTES, 20],
    ["tabela", CBS_TABLE.id, MAX_TABLE_BYTES, 10],
  ])("%s acima do limite é interrompido e registrado, sem nova tentativa", async (_label, id, maxBytes, megabytes) => {
    let sent = 0;
    const endless = () =>
      new Response(
        new ReadableStream({
          pull(controller) {
            sent += 1024 * 1024;
            controller.enqueue(new Uint8Array(1024 * 1024));
          },
        }),
      );
    const { report, requested } = await check({ [toFileUrl(id)]: endless });
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "blocked", message: `arquivo acima do limite de ${megabytes} MB` }),
    ]);
    expect(report).toMatchObject({ canPropose: false, tableChanges: [], documentChanges: [] });
    expect(requested.filter((url) => url === toFileUrl(id))).toHaveLength(1);
    expect(sent).toBeLessThan(maxBytes + 5 * 1024 * 1024);
  });

  it("arquivo novo acima do limite aparece no aviso, sem hash", async () => {
    const huge = () => new Response("x", { headers: { "content-length": String(MAX_TABLE_BYTES + 1) } });
    const { report } = await check({ ...NEW_TABLE, [toFileUrl(BIOFUEL.id)]: huge });
    expect(report.complete).toBe(true);
    expect(report.tableChanges[0]!.lines).toContain(
      "- **Conteúdo:** não baixado (arquivo acima do limite de 10 MB)",
    );
  });

  it.each(["https://exemplo.invalid/nt.pdf", "https://www.gov.br/outra/nt.pdf", "http://www.nfe.fazenda.gov.br/portal/x"])(
    "recusa redirecionamento para %s, sem abrir o destino nem tentar pelo curl",
    async (location) => {
      const fallback: string[] = [];
      const { report, requested } = await check(
        { [toFileUrl(NT_CURRENT.id)]: () => new Response(null, { status: 302, headers: { location } }) },
        { fallbackFn: async (url: string) => Promise.reject(new Error(String(fallback.push(url)))) },
      );
      expect(fallback).toEqual([]);
      expect(report.failures).toEqual([
        expect.objectContaining({
          message: "redirecionamento para fora dos domínios oficiais",
          detail: expect.stringContaining(location),
        }),
      ]);
      expect(requested).not.toContain(location);
    },
  );

  it("mostra o destino recusado sem consulta nem marcação, e o destino novo não gera comentário", async () => {
    const github = fakeGithub();
    const refuse = async (location: string) => {
      const reply = () => new Response(null, { status: 302, headers: { location } });
      sync(github, (await check({ [SCHEDULE_PAGE.url]: reply })).report);
      return github.find(FAILURE_ISSUE_TITLE)[0];
    };
    expect((await refuse("https://exemplo.invalid/a`](x)?sessao=1"))?.body).toContain(
      "; destino recusado: `https://exemplo.invalid/a%60](x)`.",
    );
    const issue = await refuse("https://exemplo.invalid/b?sessao=2");
    expect(issue?.body).toContain("; destino recusado: https://exemplo.invalid/b.");
    expect(issue?.body).not.toContain("sessao");
    expect(issue?.comments).toEqual([]);
  });

  it("link externo da reforma vira aviso sem ser aberto; os outros ficam no resumo", async () => {
    const external = "https://exemplo.invalid/cbs`.xlsx?a=1&amp;b=2";
    const result = await check({
      [pageUrl("tabelas")]: listPage("tabelas", [CBS_TABLE, CFOP_TABLE], {
        extra: link(external, "Tabela da CBS") + link("https://exemplo.invalid/cbenef", "Benefícios fiscais"),
      }),
    });
    expect(titles(result.report.tableChanges)).toEqual(["Link para fora dos domínios oficiais: Tabela da CBS"]);
    expect(result.report.tableChanges[0]!.lines[0]).toBe(
      "- **Endereço:** `https://exemplo.invalid/cbs%60.xlsx?a=1&b=2`",
    );
    expect(result.report.externalLinks).toHaveLength(1);
    expect(result.others).toEqual(["Documentos > Diversos, link externo não aberto: Benefícios fiscais"]);
    expect(result.requested.some((url) => url.includes("exemplo.invalid"))).toBe(false);
  });

  it("página fora do formato e página de erro no lugar do arquivo são falhas, e não mudanças", async () => {
    const { report } = await check({
      [pageUrl("tabelas")]: "<html>manutenção</html>",
      [toFileUrl(NT_CURRENT.id)]: "<!DOCTYPE html><html>erro</html>",
    });
    expect(report.failures.map(({ kind, message }) => [kind, message])).toEqual([
      ["format", "a página não tem o conteúdo esperado"],
      ["format", "a resposta não é o arquivo esperado"],
    ]);
    expect(report).toMatchObject({ tableChanges: [], documentChanges: [] });
  });

  it("confere todas as páginas oficiais previstas", async () => {
    const { requested } = await check();
    expect(requested).toEqual(
      expect.arrayContaining([...LIST_PAGES.map(({ url }) => url), NOTICES_PAGE.url, SCHEDULE_PAGE.url]),
    );
  });
});
