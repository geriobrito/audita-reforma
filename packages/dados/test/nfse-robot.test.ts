import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_DOCUMENT_BYTES, MAX_LAW_BYTES, runCheck } from "../scripts/nfse/check.mjs";
import {
  CHANGE_ISSUE_TITLE,
  FAILURE_ISSUE_TITLE,
  parseReport,
  syncIssues,
} from "../scripts/nfse/issues.mjs";
import { readAnnexNotice } from "../scripts/nfse/annex-notice.mjs";
import { REGISTRY_PATH, parseKnownLaw, readKnown, readKnownLaw } from "../scripts/nfse/known.mjs";
import { hashRows, parseRegisteredExcerpts, readRegisteredExcerpts } from "../scripts/nfse/law.mjs";
import { isRelatedDevice } from "../scripts/nfse/norms.mjs";
import { hashNoticeText } from "../scripts/nfse/portal.mjs";
import { parseRegistry } from "../scripts/nfse/registry.mjs";
import { formatSummary } from "../scripts/nfse/report.mjs";
import { FETCH_LIMITS } from "../scripts/robot/fetcher.mjs";
import { FOLDER_PAGES, NOTICES_PAGE, SCHEDULE_PAGE, isAllowedUrl, toApiUrl } from "../scripts/nfse/sources.mjs";
import { LEGAL_EXCERPTS } from "../src/nbs-lists.js";
import { fakeGithub } from "./fake-github.js";
import {
  ANNEX_ROWS,
  EXCERPTS,
  type FakeNorm,
  ITEM_141,
  KNOWN_LAW,
  LAW_URL,
  NORMS_URL,
  OLD_NORM,
  lawPage,
  normsPage,
} from "./law-pages.js";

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
/** Aviso da página da RTC de que o Anexo VIII é preliminar. */
const ANNEX_HTML = "<div><p>Aviso sobre o Anexo VIII</p><p>O Anexo VIII é apenas um trabalho inicial.</p></div>";
const rtcPage = (items: readonly Item[], html = "") => page(items, `${ANNEX_HTML}${html}`);
const KNOWN = {
  files: FOLDER_PAGES.map(({ id }) => `${PORTAL}${id}/conhecido.pdf`),
  notices: [NOTICE_URL],
  noticeTexts: { [NOTICE_URL]: hashNoticeText(Buffer.from(JSON.stringify(NOTICE_PAGE))) },
  annexNotice: readAnnexNotice(Buffer.from(JSON.stringify(rtcPage([])))),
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
        (id === "rtc" ? rtcPage : page)([file(`${PORTAL}${id}/conhecido.pdf`, "Conhecido")]),
      ]),
    ),
    [LAW_URL]: () => new Response(lawPage()),
    [NORMS_URL]: normsPage([OLD_NORM]),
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
  readonly otherNorms: readonly string[];
}
const run = (options: object) =>
  runCheck({ excerpts: EXCERPTS, knownLaw: KNOWN_LAW, ...options } as never) as unknown as Promise<CheckResult>;

async function check(overrides: Readonly<Record<string, Reply>> = {}, now = BEFORE_RELEASE_4, options = {}) {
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
    ...options,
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

/** Passa pelo mesmo caminho do workflow: JSON em arquivo, lido pelo job de aviso. */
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
        [folderUrl("rtc")]: rtcPage([file(`${PORTAL}rtc/conhecido.pdf`, "Conhecido")], external),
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
    expect(new Set(accepted)).toEqual(new Set(["application/json", "*/*", "text/html"]));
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
        if (typeof reply === "function") {
          return Promise.resolve(reply());
        }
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
      [folderUrl("rtc")]: rtcPage(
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
  it("roda em dias úteis, lê em até três máquinas e só escreve em issues no job de aviso, na main", () => {
    const readWorkflow = (name: string) =>
      fs
        .readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8")
        .replaceAll("\r\n", "\n");
    const workflow = readWorkflow("atualiza-fontes-nfse.yml");
    const [header = "", jobs = ""] = workflow.split("\njobs:\n");
    const [readJobs = "", notifyJob = ""] = jobs.split("\n  notify:\n");
    expect(header).toContain('- cron: "17 9 * * 1-5"');
    expect(header.match(/cron:/g)).toHaveLength(1);
    expect(header).toContain("\npermissions:\n  contents: read\n");
    expect(workflow).not.toMatch(/pull_request|\bpush:|\bPAT\b|npm (?:ci|install|run|test)/);
    expect(readJobs).not.toMatch(/permissions:|secrets\.|GH_TOKEN|: write/);
    expect(notifyJob).toContain("    permissions:\n      contents: read\n      issues: write\n");
    expect(workflow.match(/: write\b/g)).toHaveLength(1);
    expect(new Set(workflow.match(/secrets\.\w+/g))).toEqual(new Set(["secrets.GITHUB_TOKEN"]));
    expect(notifyJob).toContain(
      "if: always() && github.ref == 'refs/heads/main' && (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')",
    );

    // As etapas de leitura são as mesmas do robô da NF-e; muda só o nome do robô.
    const nfe = readWorkflow("atualiza-tabelas.yml");
    const nfeReadJobs = nfe.slice(nfe.indexOf("  # Às vezes a rede"), nfe.indexOf("\n  build-update:\n"));
    const toCommon = (text: string) => text.replace(/^ {6}can_propose: .*\n/m, "").replace(/\bnfs?e\b/g, "robo");
    expect(toCommon(readJobs).trim()).toBe(toCommon(nfeReadJobs).trim());
    const scripts = [...workflow.matchAll(/node (packages\/\S+\.mjs)/g)].map(([, script]) => script ?? "");
    expect(scripts).toHaveLength(2);
    for (const script of scripts) {
      expect(fs.existsSync(new URL(`../../../${script}`, import.meta.url))).toBe(true);
    }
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

const NEW_NORM: FakeNorm = {
  code: "45000001",
  name: "Lei Complementar nº 999 de 28/12/2026",
  date: "28/12/2026",
  devices: ["Anexo 3 ", "Art. 130 "],
};
const only = (host: string, urls: readonly string[]) => urls.filter((url) => new URL(url).host === host);

describe("robô da NFS-e: LC 214 e CR109", () => {
  it("avisa o trecho alterado, com as linhas que mudaram e os dois hashes, e não repete o comentário", async () => {
    const rows = [...ANNEX_ROWS.slice(0, 2), ["2", "Serviços de cuidado <b>domiciliar</b> `x` @alguem", "1.2303"]];
    const reply = { [LAW_URL]: () => new Response(lawPage({ rows })) };
    const { report } = await check(reply);
    expect(report.changes.map(({ title }) => title)).toEqual([
      "LC 214/2025, Anexo III: texto alterado no Planalto (CR109)",
    ]);
    const text = report.changes[0]!.lines.join("\n");
    expect(text).toContain("**Linhas que saíram:** 1\n  - 2 Serviços de cuidado 1.2302");
    expect(text).toContain("**Linhas que entraram:** 1\n  - 2 Serviços de cuidado domiciliar x alguem 1.2303");
    expect(text).toContain(EXCERPTS[0]!.sha256);
    expect(text).toContain("**Vigência:** o robô não a interpreta.");

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create"]);
    for (let day = 0; day < 3; day += 1) {
      sync(github, (await check(reply)).report);
    }
    expect(github.takeWrites()).toEqual([]);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.comments).toEqual([]);

    sync(github, (await check({ [LAW_URL]: () => new Response(lawPage({ rows: rows.slice(0, 2) })) })).report);
    expect(github.find(CHANGE_ISSUE_TITLE)[0]?.comments).toHaveLength(1);
  });

  it("silencia quando muda só o script, a marcação ou outra parte da página", async () => {
    const plain = lawPage().toString("latin1").replace(/<\/?(?:font|span)[^<>]*>/g, "");
    for (const body of [
      lawPage({ script: "outro acesso" }),
      lawPage({ otherText: "Redação nova de outro artigo e de outro anexo." }),
      Buffer.from(plain, "latin1"),
      // Mesmo texto em UTF-8 e com entidades no lugar dos acentos.
      Buffer.from(lawPage().toString("latin1"), "utf8"),
      Buffer.from(lawPage().toString("latin1").replaceAll("ç", "&ccedil;").replaceAll("ã", "&#227;"), "latin1"),
    ]) {
      const { report } = await check({ [LAW_URL]: () => new Response(new Uint8Array(body)) });
      expect(report).toMatchObject({ complete: true, changes: [], failures: [] });
    }
  });

  it("lê a redação atual do art. 141, I, e ignora a tachada", async () => {
    const item141 = `<strike>${ITEM_141}</strike></p><p>I &ndash; serviço de educação desportiva e paradesportiva;`;
    const { report } = await check({ [LAW_URL]: () => new Response(lawPage({ item141 })) });
    expect(report.changes).toHaveLength(1);
    expect(report.changes[0]!.lines.join("\n")).toContain("- I – serviço de educação desportiva e paradesportiva;");
  });

  it("trecho que some da página é falha de leitura, e não silêncio, sem esconder os outros", async () => {
    const page = lawPage({ item141: "I - outro texto;" }).toString("latin1").replace(/name="anexo3">\s/, 'name="x">');
    const { report } = await check({ [LAW_URL]: () => new Response(Buffer.from(page, "latin1")) });
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "format", url: EXCERPTS[0]!.url, message: "o trecho não foi encontrado na página" }),
    ]);
    expect(report.complete).toBe(false);
    expect(report.changes.map(({ id }) => id)).toEqual(["lei:lc-214-2025-art-141-i"]);

    const maintenance = await check({ [LAW_URL]: "<html>Em manutenção</html>" });
    expect(maintenance.report.changes).toEqual([]);
    expect(maintenance.report.failures).toEqual([
      expect.objectContaining({ kind: "format", message: "a página não traz o texto da lei" }),
    ]);
  });

  it("norma nova no Senado ligada à CR109 avisa com nome e data, uma vez só", async () => {
    const reply = { [NORMS_URL]: normsPage([OLD_NORM, NEW_NORM]) };
    const { report, otherNorms } = await check(reply);
    expect(report.changes.map(({ title }) => title)).toEqual([
      "LC 214/2025: Lei Complementar nº 999 de 28/12/2026 atinge dispositivo ligado à CR109",
    ]);
    expect(report.changes[0]!.lines).toEqual(
      expect.arrayContaining([
        "- **Data:** 28/12/2026",
        "- **Dispositivo:** Anexo 3: Alteração",
        "- **Dispositivo:** Art. 130: Alteração",
      ]),
    );
    expect(otherNorms).toEqual([]);

    const github = fakeGithub();
    sync(github, report);
    sync(github, (await check(reply)).report);
    expect(github.takeWrites()).toEqual(["create"]);
  });

  it("decisão que só aparece na lista de dispositivos também avisa", async () => {
    const ruling = {
      ...NEW_NORM,
      name: "Acórdão da Ação Direta de Inconstitucionalidade nº 9.999 de 03/08/2026",
      onlyInDevices: true,
    };
    const { report } = await check({ [NORMS_URL]: normsPage([OLD_NORM, ruling]) });
    expect(report.changes[0]!.title).toContain("Acórdão da Ação Direta");
    expect(report.changes[0]!.lines).toContain("- **Data:** 03/08/2026");
  });

  it("alteração fora da CR109 fica só no resumo", async () => {
    const other = { ...NEW_NORM, devices: ["Art. 14 ", "Art. 1301 ", "Anexo 1 ", "Anexo 20 "] };
    const correlated = { ...NEW_NORM, code: "45000002", name: "Decreto nº 9 de 28/12/2026", devices: [], kind: "Declaração de Legislação Correlata" };
    const result = await check({ [NORMS_URL]: normsPage([OLD_NORM, other, correlated]) });
    expect(result.report).toMatchObject({ complete: true, changes: [] });
    expect(result.otherNorms).toEqual([other.name, correlated.name]);
    expect(formatSummary(result as never)).toContain(`sem relação com a CR109\n\n- ${other.name}\n`);
    const github = fakeGithub();
    sync(github, result.report);
    expect(github.takeWrites()).toEqual([]);
  });

  it("alteração sem dispositivo informado e dispositivo novo em norma conhecida também avisam", async () => {
    const unknown = await check({ [NORMS_URL]: normsPage([OLD_NORM, { ...NEW_NORM, devices: [] }]) });
    expect(unknown.report.changes[0]!.lines).toContain("- **Dispositivo:** dispositivos não informados pelo Senado");
    const extended = { ...OLD_NORM, devices: [...OLD_NORM.devices, "Anexo 11 "] };
    const known = await check({ [NORMS_URL]: normsPage([extended]) });
    expect(known.report.changes.map(({ id }) => id)).toEqual([`norma:${OLD_NORM.code}`]);
  });

  it.each([
    ["Art. 129", true],
    ["Art. 138, § 9, Inciso 2", true],
    ["Art. 130-A", true],
    ["Anexo 11", true],
    ["Título 4, Capítulo 3", true],
    ["Art. 13", false],
    ["Art. 1299", false],
    ["Art. 140", false],
    ["Anexo 1", false],
    ["Anexo 089 Art. 4, § 1", false],
  ])("dispositivo %s ligado à CR109: %s", (device, expected) => {
    expect(isRelatedDevice(device)).toBe(expected);
  });

  it("ficha de outra lei, vazia ou sem norma já registrada é falha, e não ausência de alteração", async () => {
    const replies: readonly [Reply, string][] = [
      ["<html>erro</html>", "a resposta não é JSON"],
      [normsPage([OLD_NORM], { tipo: "LCP", numero: "123" }), "a ficha não é a da LC 214/2025"],
      [{}, "a ficha não é a da LC 214/2025"],
      [normsPage([]), "a ficha não traz nenhuma norma posterior"],
      [
        normsPage([{ ...NEW_NORM, devices: ["Art. 1 "] }]),
        `a lista veio sem uma norma já registrada: ${OLD_NORM.name}`,
      ],
    ];
    for (const [reply, message] of replies) {
      const { report } = await check({ [NORMS_URL]: reply });
      expect(report.failures).toEqual([expect.objectContaining({ kind: "format", message })]);
      expect(report).toMatchObject({ complete: false, changes: [] });
    }
  });

  it("avisa quando o texto que declara o Anexo VIII preliminar muda ou sai", async () => {
    const files = [file(`${PORTAL}rtc/conhecido.pdf`, "Conhecido")];
    const table = "<table><tr><td><p>Anexo VIII v1.03.00</p></td></tr></table>";
    const same = await check({ [folderUrl("rtc")]: page(files, `${ANNEX_HTML}${table}`) });
    expect(same.report.changes).toEqual([]);

    const github = fakeGithub();
    const changed = await check({ [folderUrl("rtc")]: page(files, "<p>O Anexo VIII passa a valer.</p>") });
    expect(changed.report.changes[0]).toMatchObject({ title: "Aviso de que o Anexo VIII é preliminar mudou de texto" });
    expect(changed.report.changes[0]!.lines).toContain("- **Agora:** O Anexo VIII passa a valer.");
    sync(github, changed.report);
    const removed = await check({ [folderUrl("rtc")]: page(files, `<p>Outro texto.</p>${table}`) });
    expect(removed.report.changes[0]).toMatchObject({ title: "Aviso de que o Anexo VIII é preliminar saiu da página" });
    sync(github, removed.report);
    expect(github.takeWrites()).toEqual(["create", "comment", "edit"]);

    const empty = await check({ [folderUrl("rtc")]: page(files) });
    expect(empty.report).toMatchObject({ complete: false, changes: [] });
  });

  it.each([
    [LAW_URL, "https://exemplo.invalid/lcp214.htm"],
    [LAW_URL, "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm"],
    [LAW_URL, "https://www.gov.br/nfse/pt-br"],
    [NORMS_URL, "https://legis.senado.leg.br/dadosabertos/legislacao/1"],
    [NORMS_URL, "http://legis.senado.leg.br/dadosabertos/legislacao/40180341"],
  ])("%s nunca abre o redirecionamento para %s", async (url, location) => {
    const { report, requested } = await check({
      [url]: () => new Response(null, { status: 302, headers: { location } }),
    });
    expect(requested).not.toContain(location);
    expect(report.failures).toEqual([
      expect.objectContaining({
        kind: "blocked",
        message: "redirecionamento para fora dos domínios oficiais",
        detail: expect.stringContaining(location),
      }),
    ]);
    expect(report.changes).toEqual([]);
  });

  it("timeout persistente no Planalto e no Senado abre só a issue de acesso, com a etapa", async () => {
    const down = () => Promise.reject(Object.assign(new Error("tempo"), { name: "TimeoutError" }));
    const probeFn = async () => ({ isReachable: false, detail: "DNS ok, 192.0.2.1; TCP: sem resposta em 10 s" });
    const { report, requested } = await check({ [LAW_URL]: down, [NORMS_URL]: down }, BEFORE_RELEASE_4, {
      rounds: 1,
      probeFn,
    });
    expect(only("www.planalto.gov.br", requested)).toHaveLength(FETCH_LIMITS.maxAttempts);
    expect(report.changes).toEqual([]);
    expect(report.failures.map(({ url }) => url)).toEqual([LAW_URL, NORMS_URL]);

    const github = fakeGithub();
    sync(github, report);
    expect(github.takeWrites()).toEqual(["create"]);
    const [issue] = github.find(FAILURE_ISSUE_TITLE);
    expect(issue?.body).toContain("tempo esgotado; DNS ok, 192.0.2.1; TCP: sem resposta em 10 s.");
    expect(github.find(CHANGE_ISSUE_TITLE)).toEqual([]);

    // Repetição não comenta, leitura parcial não fecha, leitura completa fecha.
    sync(github, report);
    sync(github, (await check({ [LAW_URL]: down })).report);
    expect([issue?.open, issue?.comments]).toEqual([true, []]);
    sync(github, (await check()).report);
    expect(issue?.open).toBe(false);
  });

  it("página da lei acima do limite é interrompida e registrada", async () => {
    const huge = () => new Response("x", { headers: { "content-length": String(MAX_LAW_BYTES + 1) } });
    const { report } = await check({ [LAW_URL]: huge });
    expect(report.failures).toEqual([
      expect.objectContaining({ kind: "blocked", message: "arquivo acima do limite de 12 MB" }),
    ]);
  });

  it("o que está registrado reproduz os seis hashes do pacote", () => {
    const excerpts = readRegisteredExcerpts();
    expect(excerpts.map(({ id, title, sha256, url }) => [id, title, sha256, url])).toEqual(
      LEGAL_EXCERPTS.map(({ id, title, excerptSha256, sourceUrl }) => [id, title, excerptSha256, sourceUrl]),
    );
    expect(excerpts).toHaveLength(6);
    const { excerpts: rows, norms } = readKnownLaw(excerpts);
    for (const { id, sha256 } of excerpts) {
      expect(hashRows(rows[id]), id).toBe(sha256);
    }
    expect(norms.some(({ related }: { related: string[] }) => related.length > 0)).toBe(true);
    expect(() => parseRegisteredExcerpts('excerptSha256: "abc"')).toThrow(/fora do formato/);
    expect(() => parseKnownLaw('{"norms":[]}', excerpts)).toThrow(/lista de normas/);
    expect(() => parseKnownLaw(JSON.stringify({ norms, excerpts: {} }), excerpts)).toThrow(/sem as linhas/);
  });
});
