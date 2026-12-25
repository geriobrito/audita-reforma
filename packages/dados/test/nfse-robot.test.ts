import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_BYTES, runCheck } from "../scripts/nfse/check.mjs";
import {
  CHANGE_ISSUE_TITLE,
  FAILURE_ISSUE_TITLE,
  parseReport,
  syncIssues,
} from "../scripts/nfse/issues.mjs";
import { REGISTRY_PATH, readKnown } from "../scripts/nfse/known.mjs";
import { hashNoticeText } from "../scripts/nfse/portal.mjs";
import { parseRegistry } from "../scripts/nfse/registry.mjs";
import { formatSummary } from "../scripts/nfse/report.mjs";
import { FETCH_LIMITS } from "../scripts/robot/fetcher.mjs";
import { FOLDER_PAGES, NOTICES_PAGE, SCHEDULE_PAGE, isAllowedUrl, toApiUrl } from "../scripts/nfse/sources.mjs";

const PORTAL = "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/";
const NT_URL = `${PORTAL}rtc/nt-009-v1-02.pdf`;
const ACT_URL = "https://www.cgibs.gov.br/upload/arquivos/202611/ato-7.pdf";
const NOTICE_URL = "https://www.gov.br/nfse/pt-br/noticias/releases-em-producao";
const NEW_XSD_URL = `${PORTAL}documentacao-atual/esquemas-xsd-v1.03-20261224.zip`;
const NT_CONTENT = "%PDF-1.7 nota técnica sintética";
const ACT_CONTENT = "%PDF-1.7 ato sintético";
const RUN_URL = "https://github.com/exemplo/exemplo/actions/runs/1";
const BEFORE_RELEASE_4 = Date.parse("2026-12-24T15:00:00Z");
const AFTER_RELEASE_4 = Date.parse("2026-12-28T12:00:00Z");

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const row = (title: string, address: string, content: string) =>
  `| ${title} | 02/12/2026 | ${address} | ${Buffer.byteLength(content)} | \`${sha256(content)}\` |`;

const REGISTRY = parseRegistry(
  [
    `Base A: \`${PORTAL}\`.`,
    "Base B: `https://www.cgibs.gov.br/upload/arquivos/`.",
    row("NT 009 v1.02", "A: `rtc/nt-009-v1-02.pdf`", NT_CONTENT),
    row("Ato Conjunto nº 7/2026", "B: `202611/ato-7.pdf`", ACT_CONTENT),
    "| Release 3 | 07/12/2026, implantada | 08/12/2026, implantada |",
    "| Release 4 | 24/12/2026, prevista | 24/12/2026, prevista |",
    `- [Releases em produção](${NOTICE_URL}), dezembro de 2026`,
  ].join("\n"),
);

interface Item {
  readonly "@id": string;
  readonly "@type": string;
  readonly title: string;
  readonly [key: string]: string;
}

const page = (items: readonly Item[], html = "") => ({
  title: "Página",
  items,
  items_total: items.length,
  blocks: { a: { "@type": "html", html } },
  blocks_layout: { items: ["a"] },
});
const file = (url: string, title: string): Item => ({
  "@id": url,
  "@type": "File",
  title,
  modified: "2026-12-24T18:00:00+00:00",
});
const news = (url: string, title: string): Item => ({
  "@id": url,
  "@type": "News Item",
  title,
  effective: "2026-12-24T18:00:00+00:00",
});
const schedule = (release4: string) =>
  page(
    [],
    `<table><tr><th>RELEASE</th><th>ENTRADA EM PRODUÇÃO RESTRITA</th><th>ENTRADA EM PRODUÇÃO</th></tr>
     <tr><th>Release 3 ***</th><td>07/12/2026 <span>Implantado</span></td><td>08/12/2026 <span>Implantado</span></td></tr>
     ${release4}</table>`,
  );
const release4 = (production: string, restricted = "24/12/2026") =>
  `<tr><th>Release 4</th><td>${restricted}</td><td>${production}</td></tr>`;

const NOTICE_PAGE = page([], "<p>Releases 1, 2 e 3 em produção.</p>");
const KNOWN = {
  files: FOLDER_PAGES.map(({ id }) => `${PORTAL}${id}/conhecido.pdf`),
  notices: [NOTICE_URL],
  noticeTexts: { [NOTICE_URL]: hashNoticeText(Buffer.from(JSON.stringify(NOTICE_PAGE))) },
};

type Reply = object | string | (() => Response | Promise<Response>);

const folderUrl = (id: string) => toApiUrl(FOLDER_PAGES.find((item) => item.id === id)!.path);
const SCHEDULE_URL = toApiUrl(SCHEDULE_PAGE.path);
const NOTICES_URL = toApiUrl(NOTICES_PAGE.path);
const NT_DOWNLOAD = `${NT_URL}/@@download/file`;

/** Respostas de um portal sem nenhuma mudança; cada teste troca só o que interessa. */
function portal(overrides: Readonly<Record<string, Reply>> = {}): Record<string, Reply> {
  return {
    ...Object.fromEntries(
      FOLDER_PAGES.map(({ id, path }) => [
        toApiUrl(path),
        page([file(`${PORTAL}${id}/conhecido.pdf`, "Conhecido")]),
      ]),
    ),
    [SCHEDULE_URL]: schedule(release4("24/12/2026")),
    [NOTICES_URL]: page([news(NOTICE_URL, "Releases em produção")]),
    [toApiUrl(new URL(NOTICE_URL).pathname)]: NOTICE_PAGE,
    [NT_DOWNLOAD]: NT_CONTENT,
    [ACT_URL]: ACT_CONTENT,
    ...overrides,
  };
}

interface Change {
  readonly id: string;
  readonly title: string;
  readonly lines: readonly string[];
}
interface Failure {
  readonly url: string;
  readonly message: string;
}
interface Report {
  readonly complete: boolean;
  readonly sourceCount: number;
  readonly changes: readonly Change[];
  readonly failures: readonly Failure[];
}
interface CheckResult {
  readonly report: Report;
  readonly allChanges: readonly Change[];
  readonly externalLinks: readonly string[];
  readonly otherNotices: readonly { readonly url: string }[];
}
const run = (options: object) => runCheck(options as never) as unknown as Promise<CheckResult>;

async function check(overrides: Readonly<Record<string, Reply>> = {}, now = BEFORE_RELEASE_4) {
  const replies = portal(overrides);
  const requested: string[] = [];
  const sleeps: number[] = [];
  const result = await run({
    registry: REGISTRY,
    known: KNOWN,
    nowFn: () => now,
    sleepFn: async (ms: number) => void sleeps.push(ms),
    fetchFn: async (url: string) => {
      requested.push(url);
      const reply = replies[url];
      if (reply === undefined) {
        throw new Error(`endereço não esperado: ${url}`);
      }
      if (typeof reply === "function") {
        return reply();
      }
      return new Response(typeof reply === "string" ? reply : JSON.stringify(reply));
    },
  });
  return { ...result, requested, sleeps };
}

const withNewFile = (content: Reply = "PK sintético"): Record<string, Reply> => ({
  [folderUrl("documentacao-atual")]: page([
    file(`${PORTAL}documentacao-atual/conhecido.pdf`, "Conhecido"),
    file(NEW_XSD_URL, "Esquemas XSD v1.03"),
  ]),
  [`${NEW_XSD_URL}/@@download/file`]: content,
});
const networkError = () => Promise.reject(new TypeError("fetch failed", { cause: { code: "ECONNRESET" } }));

interface Issue {
  readonly number: number;
  readonly title: string;
  body: string;
  readonly author: { readonly login: string };
  open: boolean;
  readonly comments: string[];
}

/** GitHub simulado: guarda as issues em memória e registra cada escrita. */
function fakeGithub(initial: readonly Partial<Issue>[] = []) {
  const issues: Issue[] = initial.map((issue, index) => ({
    number: index + 1,
    title: "",
    body: "",
    author: { login: "app/github-actions" },
    open: true,
    comments: [],
    ...issue,
  }));
  const writes: string[] = [];
  const gh = (args: readonly string[], input = "") => {
    const [, action, target] = args;
    if (action === "list") {
      return JSON.stringify(issues.filter((issue) => issue.open));
    }
    writes.push(String(action));
    if (action === "create") {
      issues.push({
        number: issues.length + 1,
        title: args[args.indexOf("--title") + 1] ?? "",
        body: input,
        author: { login: "app/github-actions" },
        open: true,
        comments: [],
      });
      return "";
    }
    const issue = issues.find(({ number }) => String(number) === target)!;
    if (action === "edit") {
      issue.body = input;
    } else if (action === "comment") {
      issue.comments.push(input);
    } else if (action === "close") {
      issue.open = false;
    }
    return "";
  };
  const find = (title: string) => issues.filter((issue) => issue.title === title);
  const takeWrites = () => writes.splice(0);
  return { gh, find, takeWrites };
}

/** Passa pelo mesmo caminho do workflow: JSON na saída do job, lido pelo job de aviso. */
const sync = (github: ReturnType<typeof fakeGithub>, report: Report) =>
  syncIssues({ report: parseReport(JSON.stringify(report)), runUrl: RUN_URL, gh: github.gh } as never);

describe("robô da NFS-e: mudanças", () => {
  it("fica em silêncio quando nada mudou", async () => {
    const { report, requested, sleeps } = await check();
    expect(report).toMatchObject({ complete: true, changes: [], failures: [] });
    expect(requested).toHaveLength(report.sourceCount);
    expect(sleeps).toEqual([]);

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual([]);
  });

  it("abre issue única para versão nova, com endereço, versão, hash e data de produção", async () => {
    const { report } = await check(withNewFile());
    const github = fakeGithub();
    sync(github, report);

    expect(github.takeWrites()).toEqual(["create"]);
    const [issue] = github.find(CHANGE_ISSUE_TITLE);
    expect(issue?.body).toContain(NEW_XSD_URL);
    expect(issue?.body).toContain("**Versão pelo nome do arquivo:** 1.03");
    expect(issue?.body).toContain(sha256("PK sintético"));
    expect(issue?.body).toContain("**Data de produção:** não informada");
    expect(issue?.body).toContain("| Release 4 | 24/12/2026, prevista | 24/12/2026, prevista |");
    expect(issue?.body).toContain("**Nenhuma regra foi alterada.**");
  });

  it("abre issue quando o hash muda no mesmo endereço", async () => {
    const { report } = await check({ [NT_DOWNLOAD]: "%PDF-1.7 outro conteúdo" });
    expect(report.changes.map(({ title }) => title)).toEqual([
      "NT 009 v1.02: arquivo diferente no mesmo endereço",
    ]);
    const github = fakeGithub();
    sync(github, report);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.body).toContain(sha256("%PDF-1.7 outro conteúdo"));
    expect(github.find(FAILURE_ISSUE_TITLE)).toEqual([]);
  });

  it("não comenta de novo a mesma mudança, e comenta só o conteúdo inédito", async () => {
    const github = fakeGithub();
    const first = await check(withNewFile());
    sync(github, first.report);
    expect(github.takeWrites()).toEqual(["create"]);

    for (let week = 0; week < 3; week += 1) {
      sync(github, (await check(withNewFile())).report);
    }
    expect(github.takeWrites()).toEqual([]);

    const second = await check({ ...withNewFile(), [NT_DOWNLOAD]: "%PDF-1.7 outro conteúdo" });
    sync(github, second.report);
    expect(github.takeWrites()).toEqual(["comment", "edit"]);
    const [issue] = github.find(CHANGE_ISSUE_TITLE);
    expect(issue?.comments[0]).toContain("NT 009 v1.02: arquivo diferente");
    expect(issue?.comments[0]).not.toContain("Arquivo novo");

    sync(github, second.report);
    expect(github.takeWrites()).toEqual([]);
  });

  it("mantém no texto a mudança que não pôde ser relida e não a anuncia outra vez", async () => {
    const github = fakeGithub();
    const changed = { [NT_DOWNLOAD]: "%PDF-1.7 outro conteúdo", ...withNewFile() };
    sync(github, (await check(changed)).report);
    github.takeWrites();

    sync(github, (await check({ ...changed, [NT_DOWNLOAD]: networkError })).report);
    const [issue] = github.find(CHANGE_ISSUE_TITLE);
    expect(issue?.body).toContain("### Avisadas antes e não vistas nesta execução");
    expect(issue?.body).toContain("NT 009 v1.02: arquivo diferente");

    sync(github, (await check(changed)).report);
    expect(issue?.comments).toEqual([]);
  });

  it("completa o hash que faltava sem comentar, e comenta se o arquivo mudar depois", async () => {
    const github = fakeGithub();
    sync(github, (await check(withNewFile(networkError))).report);
    const [issue] = github.find(CHANGE_ISSUE_TITLE);
    expect(issue?.body).toContain("não baixado (falha de conexão (ECONNRESET))");

    sync(github, (await check(withNewFile())).report);
    expect(issue?.body).toContain(sha256("PK sintético"));
    expect(issue?.comments).toEqual([]);

    sync(github, (await check(withNewFile("PK substituído"))).report);
    expect(issue?.comments).toHaveLength(1);
  });

  it("nunca fecha a issue de mudança e ignora issue de mesmo título aberta por outra pessoa", async () => {
    const github = fakeGithub([
      { title: CHANGE_ISSUE_TITLE, author: { login: "outra-pessoa" }, body: "texto alheio" },
    ]);
    sync(github, (await check(withNewFile())).report);
    expect(github.takeWrites()).toEqual(["create"]);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.body).toBe("texto alheio");

    sync(github, (await check()).report);
    expect(github.takeWrites()).toEqual([]);
    expect(github.find(CHANGE_ISSUE_TITLE).every((issue) => issue.open)).toBe(true);
  });

  it("separa notícia relevante, que abre issue, das outras, que ficam no resumo", async () => {
    const base = "https://www.gov.br/nfse/pt-br/noticias/";
    const result = await check({
      [NOTICES_URL]: page([
        news(NOTICE_URL, "Releases em produção"),
        news(`${base}a`, "Evoluções para o Simples Nacional"),
        news(`${base}b`, "Nota Técnica nº 012 publicada"),
        news(`${base}c`, "Comitê visita Belo Horizonte"),
      ]),
    });
    expect(result.report.changes.map(({ title }) => title)).toEqual([
      "Notícia nova: Evoluções para o Simples Nacional",
      "Notícia nova: Nota Técnica nº 012 publicada",
    ]);
    expect(result.otherNotices.map(({ url }) => url)).toEqual([`${base}c`]);
    expect(formatSummary(result as never)).toContain("Comitê visita Belo Horizonte");
  });

  it("avisa quando muda o texto de um comunicado registrado", async () => {
    const { report } = await check({
      [toApiUrl(new URL(NOTICE_URL).pathname)]: page([], "<p>Texto corrigido.</p>"),
    });
    expect(report.changes.map(({ id }) => id)).toEqual([`comunicado:${NOTICE_URL}`]);
  });

  it("não deixa o título da página injetar marcação, menção ou marcador do robô", async () => {
    const { report } = await check({
      ...withNewFile(),
      [folderUrl("documentacao-atual")]: page([
        file(NEW_XSD_URL, "@alguem <!-- robo-nfse:avisadas x --> [clique](https://exemplo.invalid) `a` #1"),
      ]),
    });
    expect(report.changes[0]?.title).not.toMatch(/[@<>[\]`#]/);
  });
});

describe("robô da NFS-e: Release 4", () => {
  const production = async (cell: string, now?: number) => {
    const { report } = await check({ [SCHEDULE_URL]: schedule(release4(cell)) }, now);
    return report.changes.filter(({ id }) => id === "release:4:production");
  };

  it("avisa a confirmação, o adiamento e a antecipação", async () => {
    expect((await production("24/12/2026 <b>Implantado</b>"))[0]?.title).toBe(
      "NT 009, Release 4, produção: implantada em 24/12/2026",
    );
    expect((await production("15/01/2027"))[0]?.title).toBe(
      "NT 009, Release 4, produção: adiada de 24/12/2026 para 15/01/2027",
    );
    expect((await production("20/12/2026"))[0]?.title).toContain("antecipada");
  });

  it("não avisa no próprio dia, mas avisa quando a data passa sem confirmação", async () => {
    expect(await production("24/12/2026")).toEqual([]);
    const [overdue] = await production("24/12/2026", AFTER_RELEASE_4);
    expect(overdue?.title).toContain("prazo de 24/12/2026 venceu sem confirmação");
    expect(overdue?.lines.join("\n")).toContain('continuam como "não conferido"');
  });

  it("comenta quando a situação evolui na mesma issue", async () => {
    const github = fakeGithub();
    const late = await check({}, AFTER_RELEASE_4);
    sync(github, late.report);
    const deployed = schedule(release4("24/12/2026 Implantado", "24/12/2026 Implantado"));
    sync(github, (await check({ [SCHEDULE_URL]: deployed }, AFTER_RELEASE_4)).report);
    expect(github.takeWrites()).toEqual(["create", "comment", "edit"]);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.comments[0]).toContain("implantada em 24/12/2026");
  });

  it.each([
    ["célula com texto desconhecido", schedule(release4("a definir"))],
    ["data impossível", schedule(release4("31/02/2027"))],
    ["situação desconhecida", schedule(release4("24/12/2026 Suspenso"))],
    ["linha ausente", schedule("")],
    ["linha com colunas a menos", schedule("<tr><th>Release 4</th><td>24/12/2026</td></tr>")],
    ["tabela ausente", page([], "<p>Em breve.</p>")],
    ["página que não é JSON", "<html>manutenção</html>"],
  ])("%s vira falha de acesso, nunca silêncio", async (_name, reply) => {
    const { report, sleeps } = await check({ [SCHEDULE_URL]: reply });
    expect(report.complete).toBe(false);
    expect(report.changes).toEqual([]);
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "format", source: SCHEDULE_PAGE.title }),
    ]);
    expect(sleeps).toEqual([FETCH_LIMITS.secondRoundDelayMs]);

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create"]);
    expect(github.find(FAILURE_ISSUE_TITLE)[0]?.body).toContain("formato não reconhecido");
  });

  it("comenta o formato desconhecido mesmo com a issue de acesso já aberta por outro motivo", async () => {
    const github = fakeGithub();
    sync(github, (await check({ [ACT_URL]: networkError })).report);
    const both = { [ACT_URL]: networkError, [SCHEDULE_URL]: schedule(release4("a definir")) };
    sync(github, (await check(both)).report);
    const [issue] = github.find(FAILURE_ISSUE_TITLE);
    expect(issue?.comments).toHaveLength(1);
    expect(issue?.comments[0]).toContain("Cronograma das releases da NT 009");

    sync(github, (await check(both)).report);
    expect(issue?.comments).toHaveLength(1);
  });
});

describe("robô da NFS-e: textos e pedidos completos", () => {
  // Retrato do comportamento: mexer no motor comum não pode mudar issue, resumo nem pedido.
  it("mantém o texto das issues, do comentário e do resumo", async () => {
    const github = fakeGithub();
    sync(github, (await check(withNewFile())).report);
    const external = '<a href="https://exemplo.invalid/leiaute.pdf">Leiaute</a>';
    const second = await check(
      {
        ...withNewFile(),
        [NT_DOWNLOAD]: "%PDF-1.7 outro conteúdo",
        [ACT_URL]: networkError,
        [SCHEDULE_URL]: schedule(release4("30/12/2026")),
        [folderUrl("rtc")]: page([file(`${PORTAL}rtc/conhecido.pdf`, "Conhecido")], external),
        [folderUrl("producao-restrita")]: page([]),
        [NOTICES_URL]: page([
          news(NOTICE_URL, "Releases em produção"),
          news("https://www.gov.br/nfse/pt-br/noticias/visita", "Comitê visita Belo Horizonte"),
        ]),
      },
      AFTER_RELEASE_4,
    );
    sync(github, second.report);
    const [change] = github.find(CHANGE_ISSUE_TITLE);
    const [failure] = github.find(FAILURE_ISSUE_TITLE);
    const text = [
      "=== Issue de mudança ===",
      change?.body,
      "=== Comentário ===",
      ...(change?.comments ?? []),
      "=== Issue de acesso ===",
      failure?.body,
      "=== Resumo ===",
      formatSummary(second as never),
    ].join("\n");
    await expect(text).toMatchFileSnapshot("./snapshots/robo-nfse.txt");
  });

  it("mantém os cabeçalhos do pedido e nunca segue redirecionamento sozinho", async () => {
    const replies = portal();
    const sent: RequestInit[] = [];
    await run({
      registry: REGISTRY,
      known: KNOWN,
      nowFn: () => BEFORE_RELEASE_4,
      sleepFn: async () => {},
      fetchFn: async (url: string, init: RequestInit) => {
        sent.push(init);
        const reply = replies[url];
        return new Response(typeof reply === "string" ? reply : JSON.stringify(reply));
      },
    });
    const accepted = sent.map(({ headers }) => (headers as Record<string, string>).Accept);
    expect(new Set(accepted)).toEqual(new Set(["application/json", "*/*"]));
    expect(sent.every(({ headers }) => Object.keys(headers ?? {}).join() === "Accept,User-Agent")).toBe(true);
    expect(sent.every(({ redirect }) => redirect === "manual")).toBe(true);
  });
});

describe("robô da NFS-e: acesso", () => {
  it("falha de rede passageira some na segunda rodada, que repete só o que falhou", async () => {
    let calls = 0;
    const { report, requested, sleeps } = await check({
      [ACT_URL]: () => {
        calls += 1;
        return calls <= FETCH_LIMITS.maxAttempts ? networkError() : new Response(ACT_CONTENT);
      },
    });
    expect(report.complete).toBe(true);
    expect(sleeps).toEqual([...FETCH_LIMITS.retryDelaysMs, FETCH_LIMITS.secondRoundDelayMs]);
    expect(requested.filter((url) => url === NT_DOWNLOAD)).toHaveLength(1);
  });

  it("falha persistente vai para a issue de acesso, separada, sem esconder a mudança", async () => {
    const { report, requested } = await check({ ...withNewFile(), [ACT_URL]: networkError });
    expect(requested.filter((url) => url === ACT_URL)).toHaveLength(2 * FETCH_LIMITS.maxAttempts);

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create", "create"]);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.body).not.toContain("ECONNRESET");
    expect(github.find(FAILURE_ISSUE_TITLE)[0]?.body).toContain("falha de conexão (ECONNRESET)");
  });

  it("só fecha a issue de acesso com todas as fontes lidas, e não com sucesso parcial", async () => {
    const github = fakeGithub();
    const brokenSchedule = { [SCHEDULE_URL]: schedule(release4("a definir")) };
    sync(github, (await check({ ...brokenSchedule, [ACT_URL]: networkError })).report);
    const [issue] = github.find(FAILURE_ISSUE_TITLE);

    sync(github, (await check(brokenSchedule)).report);
    expect(issue?.open).toBe(true);
    expect(issue?.comments).toEqual([]);

    // Verificação interrompida, resultado vazio ou adulterado também não fecham.
    for (const raw of ["", "{}", '{"complete":true,"failures":[{}],"changes":[],"releases":[],"sourceCount":9}']) {
      expect(parseReport(raw)).toBeNull();
    }
    syncIssues({ report: null, runUrl: RUN_URL, gh: github.gh } as never);
    expect(issue?.open).toBe(true);
    expect(issue?.body).toContain("A verificação não terminou");

    github.takeWrites();
    sync(github, (await check()).report);
    expect(github.takeWrites()).toEqual(["close"]);
    expect(issue?.open).toBe(false);
  });

  it("arquivo acima do limite é interrompido e registrado, sem nova tentativa", async () => {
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
    const { report, requested } = await check({ [NT_DOWNLOAD]: endless });
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "blocked", message: "arquivo acima do limite de 20 MB" }),
    ]);
    expect(report.changes).toEqual([]);
    expect(requested.filter((url) => url === NT_DOWNLOAD)).toHaveLength(1);
    expect(sent).toBeLessThan(MAX_DOCUMENT_BYTES + 5 * 1024 * 1024);
  });

  it("timeout persistente não trava as outras fontes e respeita o tempo por arquivo e por domínio", async () => {
    const second = `${ACT_URL.replace("ato-7", "ato-8")}`;
    const documents = [...REGISTRY.documents, { ...REGISTRY.documents[1]!, url: second }];
    const requested: string[] = [];
    const replies = portal();
    const limits = {
      ...FETCH_LIMITS,
      attemptTimeoutMs: 20,
      retryDelaysMs: [1],
      fileBudgetMs: 70,
      hostBudgetMs: 90,
      secondRoundDelayMs: 1,
    };
    const started = Date.now();
    const { report } = await run({
      registry: { ...REGISTRY, documents },
      known: KNOWN,
      limits,
      nowFn: Date.now,
      fetchFn: (url: string, { signal }: { signal: AbortSignal }) => {
        requested.push(url);
        if (new URL(url).host === "www.cgibs.gov.br") {
          return new Promise((_resolve, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason));
          });
        }
        const reply = replies[url];
        return Promise.resolve(new Response(typeof reply === "string" ? reply : JSON.stringify(reply)));
      },
    });

    expect(Date.now() - started).toBeLessThan(3_000);
    expect(report.failures.map(({ url }) => url)).toEqual([ACT_URL, second]);
    expect(report.failures[0]).toMatchObject({ kind: "access", message: "tempo esgotado" });
    expect(requested.filter((url) => url === NT_DOWNLOAD)).toHaveLength(1);
    expect(requested.filter((url) => url === ACT_URL).length).toBeLessThanOrEqual(2 * limits.maxAttempts);
  });

  it("página de erro no lugar do documento é falha, e não versão nova", async () => {
    const { report } = await check({ [NT_DOWNLOAD]: "<html>Acesso negado</html>" });
    expect(report.changes).toEqual([]);
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "format", message: "a resposta não é o arquivo esperado" }),
    ]);
  });

  it("lista incompleta ou vazia é falha, e não ausência de arquivos", async () => {
    const partial = { ...page([file(NEW_XSD_URL, "Esquemas")]), items_total: 9 };
    const { report } = await check({
      [folderUrl("rtc")]: partial,
      [folderUrl("documentacao-atual")]: page([]),
    });
    expect(report.failures.map(({ message }) => message)).toEqual([
      "a página não traz nenhum arquivo",
      "a lista de itens veio incompleta",
    ]);
  });
});

describe("robô da NFS-e: domínios", () => {
  it("ignora link externo: registra no resumo, não abre e não cria issue", async () => {
    const external = "https://exemplo.invalid/leiaute.pdf";
    const result = await check({
      [folderUrl("rtc")]: page(
        [file(`${PORTAL}rtc/conhecido.pdf`, "Conhecido")],
        `<a href="${external}">Leiaute</a><a href="https://www.gov.br/outro/leiaute.pdf">Outro</a><a href="javascript:alert(1)">x</a>`,
      ),
    });
    expect(result.report.changes).toEqual([]);
    expect(result.externalLinks).toEqual([external, "https://www.gov.br/outro/leiaute.pdf"]);
    expect(result.requested).not.toContain(external);
    expect(formatSummary(result as never)).toContain(`\`${external}\``);

    const github = fakeGithub();
    sync(github, result.report);
    expect(github.takeWrites()).toEqual([]);
  });

  it("recusa redirecionamento para fora, sem abrir o destino", async () => {
    const { report, requested } = await check({
      [NT_DOWNLOAD]: () =>
        new Response(null, { status: 302, headers: { location: "https://exemplo.invalid/nt.pdf" } }),
    });
    expect(report.failures).toEqual([
      expect.objectContaining({ message: "redirecionamento para fora dos domínios oficiais" }),
    ]);
    expect(requested.some((url) => url.includes("exemplo.invalid"))).toBe(false);
  });

  it.each([
    "http://www.gov.br/nfse/x.pdf",
    "https://www.gov.br/outro/x.pdf",
    "https://www.gov.br/nfse/../outro/x.pdf",
    "https://www.gov.br.exemplo.invalid/nfse/x.pdf",
    "https://a@www.gov.br/nfse/x.pdf",
    "https://www.gov.br:8443/nfse/x.pdf",
    "https://www.cgibs.gov.br/outra/x.pdf",
  ])("não permite %s", (url) => {
    expect(isAllowedUrl(url)).toBe(false);
  });
});

describe("robô da NFS-e: estado registrado e workflow", () => {
  it("só escreve em issues no job de aviso, na main, por agendamento ou disparo manual", () => {
    const path = new URL("../../../.github/workflows/atualiza-fontes-nfse.yml", import.meta.url);
    const workflow = fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    const [header = "", jobs = ""] = workflow.split("\njobs:\n");
    const [checkJob = "", notifyJob = ""] = jobs.split("\n  notify:\n");

    expect(header).toMatch(/^on:\n {2}schedule:\n(?: {4}.*\n)+ {2}workflow_dispatch:\n\npermissions:\n {2}contents: read\n/m);
    expect(workflow).not.toMatch(/pull_request|\bpush:|\bPAT\b/);
    expect(workflow.match(/: write\b/g)).toHaveLength(1);
    expect(checkJob).not.toMatch(/permissions:|secrets\.|GH_TOKEN/);
    expect(notifyJob).toContain("issues: write");
    expect(notifyJob).toContain(
      "if: always() && github.ref == 'refs/heads/main' && (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')",
    );
    expect(workflow.match(/secrets\.\w+/g)).toEqual(["secrets.GITHUB_TOKEN"]);
  });

  const registry = parseRegistry(fs.readFileSync(REGISTRY_PATH, "utf8"));

  it("lê de docs/fontes-nfse.md os 24 documentos, as 4 releases e os 5 comunicados", () => {
    expect(registry.documents).toHaveLength(24);
    expect(registry.releases.map(({ release }) => release)).toEqual([1, 2, 3, 4]);
    expect(registry.notices).toHaveLength(5);
  });

  it("a lista de arquivos conhecidos cobre o que está registrado, sem repetição", () => {
    const known = readKnown(registry);
    const portalDocuments = registry.documents.filter(({ url }) => url.startsWith("https://www.gov.br/"));
    expect(known.files).toEqual(expect.arrayContaining(portalDocuments.map(({ url }) => url)));
    expect(known.notices).toEqual(expect.arrayContaining(registry.notices));
    expect(new Set(known.files).size).toBe(known.files.length);
    expect([...known.files, ...known.notices].every(isAllowedUrl)).toBe(true);
  });

  it("recusa linha de documento ou de release fora do formato", () => {
    const base = `Base A: \`${PORTAL}\`.\n`;
    expect(() => parseRegistry(`${base}| NT | 2026 | A: \`x.pdf\` | 10 | \`abc\` |`)).toThrow(/fora do formato/);
    expect(() => parseRegistry(`${base}| Release 4 | amanhã | depois |`)).toThrow(/fora do formato/);
    expect(() => parseRegistry("sem tabelas")).toThrow(/sem documentos/);
  });
});
