import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GENERATED_DIR } from "../scripts/nfe/catalog.mjs";
import { BRANCH, GENERATED_FILES, proposeUpdate } from "../scripts/nfe/propose.mjs";

const BOT_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
const manifest = (hash: string, day: string) =>
  `export const DATA_MANIFEST = {\n  "collectedAt": "${day}",\n  "sourceSha256": "${hash}"\n};\n`;

interface PullRequest {
  readonly number: number;
  state: string;
  body: string;
  readonly isCrossRepository: boolean;
}

let root = "";
const dir = (name: string) => path.join(root, name);
const writeGenerated = (target: string, hash: string, day: string) => {
  fs.mkdirSync(target, { recursive: true });
  for (const name of GENERATED_FILES) {
    fs.writeFileSync(path.join(target, name), name === "manifest.ts" ? manifest(hash, day) : `// ${name}\n`);
  }
};

type Git = (args: readonly string[]) => string;

/** Git simulado: guarda só o último commit da branch do robô no servidor. */
function fakeGit() {
  const remote = { sha: "", author: "" };
  const calls: string[] = [];
  const git: Git = (args) => {
    calls.push(args.join(" "));
    if (args[0] === "ls-remote") {
      return remote.sha === "" ? "" : `${remote.sha}\trefs/heads/${BRANCH}\n`;
    }
    if (args[0] === "log") {
      return `${remote.sha} ${remote.author}\n`;
    }
    if (args[0] === "push") {
      Object.assign(remote, { sha: `sha${calls.length}`, author: BOT_EMAIL });
    }
    return "";
  };
  return { git, remote, takeCalls: () => calls.splice(0) };
}

/** GitHub simulado e as execuções do job, cada uma com a pasta gerada da main e um artefato. */
function setUp(git: Git, targetDir: () => string = () => dir("alvo")) {
  const pullRequests: PullRequest[] = [];
  let day = 0;
  const propose = (hash: string, options: { readonly failsToCreate?: boolean } = {}) => {
    day += 1;
    const artifact = dir(`artefato-${day}`);
    writeGenerated(artifact, hash, `2026-12-${20 + day}`);
    writeGenerated(targetDir(), "a", "2026-12-01");
    fs.writeFileSync(path.join(artifact, "intruso.ts"), "export {};\n");
    fs.writeFileSync(dir("corpo.md"), "Resumo do diff\n");
    const run = (command: string, args: readonly string[], input = "") => {
      if (command === "git") {
        return git(args);
      }
      if (args[1] === "list") {
        return JSON.stringify(pullRequests);
      }
      if (args[1] === "create") {
        if (options.failsToCreate) {
          throw new Error("GitHub Actions is not permitted to create pull requests");
        }
        pullRequests.unshift({ number: pullRequests.length + 1, state: "OPEN", body: input, isCrossRepository: false });
      } else if (args[1] === "edit") {
        pullRequests.find(({ number }) => String(number) === args[2])!.body = input;
      }
      return "";
    };
    return proposeUpdate({
      run,
      sourceDir: artifact,
      targetDir: targetDir(),
      bodyFile: dir("corpo.md"),
      externalLinks: [{ url: "https://exemplo.invalid/`x", title: "Tabela da CBS" }],
    } as never);
  };
  return { propose, pullRequests };
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "audita-reforma-proposta-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe("proposta de atualização das tabelas da NF-e", () => {
  it("abre um pull request, e no dia seguinte não refaz commit nem push", () => {
    const { git, takeCalls } = fakeGit();
    const { propose, pullRequests } = setUp(git);
    expect(propose("b")).toBe("pull request aberto");
    expect(pullRequests[0]?.body).toContain("Resumo do diff");
    expect(pullRequests[0]?.body).toContain("- Tabela da CBS: `https://exemplo.invalid/x`");
    expect(fs.existsSync(path.join(dir("alvo"), "intruso.ts"))).toBe(false);
    const calls = takeCalls();
    expect(calls.at(-1)).toBe(`push origin HEAD:refs/heads/${BRANCH}`);
    expect(calls.find((call) => call.startsWith("add "))?.match(/\.ts/g)).toHaveLength(GENERATED_FILES.length);

    // Outra data de coleta, mesmo conteúdo.
    expect(propose("b")).toBe("conteúdo já proposto no pull request #1");
    // Fechado sem aceitar: a decisão do mantenedor vale enquanto o conteúdo for o mesmo.
    pullRequests[0]!.state = "CLOSED";
    expect(propose("b")).toBe("conteúdo já proposto no pull request #1");
    expect(takeCalls()).toEqual([]);
  });

  it("atualiza o mesmo pull request quando o conteúdo muda, sem sobrescrever às cegas", () => {
    const { git, remote, takeCalls } = fakeGit();
    const { propose, pullRequests } = setUp(git);
    propose("b");
    const { sha } = remote;
    takeCalls();
    expect(propose("c")).toBe("pull request #1 atualizado");
    expect(pullRequests).toHaveLength(1);
    expect(takeCalls().at(-1)).toBe(
      `push --force-with-lease=refs/heads/${BRANCH}:${sha} origin HEAD:refs/heads/${BRANCH}`,
    );
  });

  it("não sobrescreve commit de outra pessoa na branch do robô", () => {
    const { git, remote, takeCalls } = fakeGit();
    const { propose } = setUp(git);
    propose("b");
    Object.assign(remote, { sha: "manual", author: "mantenedor@exemplo.invalid" });
    takeCalls();
    expect(() => propose("c")).toThrow(/commit de outra pessoa/);
    expect(takeCalls().some((call) => call.startsWith("push"))).toBe(false);
  });

  it("tenta de novo se a branch subiu, mas o pull request não abriu", () => {
    const { propose, pullRequests } = setUp(fakeGit().git);
    expect(() => propose("b", { failsToCreate: true })).toThrow(/not permitted/);
    expect(propose("b")).toBe("pull request aberto");
    expect(pullRequests).toHaveLength(1);
  });

  it("não propõe quando só a data da coleta mudou", () => {
    const { git, takeCalls } = fakeGit();
    expect(setUp(git).propose("a")).toBe("nenhuma alteração nas tabelas geradas");
    expect(takeCalls()).toEqual([]);
  });

  it("ignora pull request de fork com a mesma branch e o mesmo marcador", () => {
    const { propose, pullRequests } = setUp(fakeGit().git);
    propose("b");
    const [own] = pullRequests.splice(0);
    pullRequests.push({ ...own!, isCrossRepository: true });
    expect(propose("b")).toBe("pull request aberto");
  });

  it("com o Git de verdade, envia só os arquivos gerados e troca o commit anterior", { timeout: 60_000 }, () => {
    const realGit = (cwd: string, ...args: readonly string[]) =>
      execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], {
        cwd,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });
    const origin = dir("origin.git");
    const work = dir("trabalho");
    writeGenerated(path.join(work, "generated"), "a", "2026-12-01");
    realGit(root, "init", "--quiet", "--bare", origin);
    realGit(work, "init", "--quiet", "--initial-branch=main");
    realGit(work, "remote", "add", "origin", origin);
    realGit(work, "add", "-A");
    realGit(work, "-c", "user.name=Teste", "-c", "user.email=a@exemplo.invalid", "commit", "--quiet", "-m", "inicio");
    realGit(work, "push", "--quiet", "origin", "main");
    const { propose } = setUp((args) => realGit(work, ...args), () => path.join(work, "generated"));
    propose("b");
    realGit(work, "checkout", "--quiet", "main");
    propose("c");
    expect(realGit(origin, "diff", "--name-only", "main", BRANCH).trim()).toBe("generated/manifest.ts");
    expect(realGit(origin, "log", "--format=%ae", `main..${BRANCH}`).trim()).toBe(BOT_EMAIL);
    expect(realGit(origin, "show", `${BRANCH}:generated/manifest.ts`)).toContain('"sourceSha256": "c"');
  });

  it("a lista de arquivos aceitos é exatamente a dos gerados", () => {
    expect([...GENERATED_FILES].sort()).toEqual(fs.readdirSync(GENERATED_DIR).sort());
  });
});

describe("workflow do robô da NF-e", () => {
  const readWorkflow = (name: string) =>
    fs
      .readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8")
      .replaceAll("\r\n", "\n");
  const workflow = readWorkflow("atualiza-tabelas.yml");
  const reader = readWorkflow("le-fontes.yml");
  const [header = "", jobsText = ""] = workflow.split("\njobs:\n");
  const jobs = Object.fromEntries(
    `\n${jobsText.replace(/^ {2}#.*\n/gm, "")}`.split(/\n(?= {2}[a-z][a-z0-9-]+:\n)/).slice(1).map((job) => [/^\s*([a-z][a-z0-9-]+):/.exec(job)?.[1] ?? "", job]),
  );
  const ON_MAIN =
    "github.ref == 'refs/heads/main' && (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')";

  it("roda em dias úteis às 09:17 UTC, por agendamento ou disparo manual, só com leitura", () => {
    expect(header).toContain('- cron: "17 9 * * 1-5"');
    expect(header.match(/cron:/g)).toHaveLength(1);
    expect(header).toMatch(
      /^on:\n {2}schedule:\n(?: {4}.*\n)+ {2}workflow_dispatch:\n\npermissions:\n {2}contents: read\n/m,
    );
    expect(workflow).not.toMatch(/pull_request|\bpush:|\bPAT\b/);
    expect(Object.keys(jobs)).toEqual([
      "read-1",
      "read-2",
      "read-3",
      "check",
      "all-read",
      "build-update",
      "propose-update",
      "notify",
    ]);
  });

  it("tenta em até três máquinas, uma por vez, e só se a anterior não leu tudo", () => {
    for (const attempt of [1, 2, 3]) {
      const job = jobs[`read-${attempt}`];
      expect(job).toContain("\n    uses: ./.github/workflows/le-fontes.yml\n");
      expect(job).toContain("\n      robot: nfe\n");
      expect(job).toContain(`\n      attempt: ${attempt}\n`);
    }
    expect(jobs["read-2"]).toContain("needs: read-1\n    if: ${{ !cancelled() && needs.read-1.outputs.complete != 'true' }}");
    expect(jobs["read-3"]).toContain(
      "needs: read-2\n    if: ${{ !cancelled() && needs.read-2.result != 'skipped' && needs.read-2.outputs.complete != 'true' }}",
    );
    expect(jobs["check"]).toContain("needs: [read-1, read-2, read-3]\n    if: ${{ !cancelled() }}");
  });

  it("fica vermelho quando falta fonte, e tentativa pulada não impede a proposta", () => {
    expect(jobs["all-read"]).toContain('if [ "$COMPLETE" != "true" ]; then');
    expect(jobs["all-read"]).toContain("exit 1");
    expect(jobs["build-update"]).toContain(
      "\n    if: ${{ !cancelled() && needs.check.outputs.can_propose == 'true' }}\n",
    );
  });

  it("a leitura só tem permissão de leitura, sem segredo, e só é chamada por outro workflow", () => {
    expect(reader).toMatch(/\non:\n {2}workflow_call:\n/);
    expect(reader).not.toMatch(/schedule:|workflow_dispatch:|pull_request|\bpush:|secrets|GH_TOKEN|: write/);
    expect(reader.match(/permissions:/g)).toHaveLength(1);
    expect(reader).toContain("\npermissions:\n  contents: read\n");
  });

  it("dá a cada job só a permissão de que precisa, e escreve apenas a partir da main", () => {
    for (const name of ["read-1", "read-2", "read-3", "check", "all-read", "build-update"]) {
      expect(jobs[name]).not.toMatch(/permissions:|secrets\.|GH_TOKEN|: write/);
    }
    expect(jobs["propose-update"]).toContain(
      "    permissions:\n      contents: write\n      pull-requests: write\n    steps:",
    );
    expect(jobs["notify"]).toContain("    permissions:\n      contents: read\n      issues: write\n    steps:");
    expect(workflow.match(/: write\b/g)).toHaveLength(3);
    expect(jobs["propose-update"]).toContain(
      `\n    if: \${{ !cancelled() && needs.build-update.result == 'success' && ${ON_MAIN} }}\n`,
    );
    expect(jobs["notify"]).toContain(`\n    if: always() && ${ON_MAIN}\n`);
  });

  it("não usa segredo novo, não instala nada com permissão de escrita e fixa as actions por hash", () => {
    expect(new Set(workflow.match(/secrets\.\w+/g))).toEqual(new Set(["secrets.GITHUB_TOKEN"]));
    for (const name of ["propose-update", "notify"]) {
      expect(jobs[name]).not.toMatch(/npm (?:ci|install|run|test)/);
    }
    const both = workflow + reader;
    const actions = (both.match(/uses: .*/g) ?? []).filter((line) => !line.startsWith("uses: ./"));
    expect(actions.every((line) => /^uses: actions\/[a-z-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(line))).toBe(true);
    expect(both.match(/actions\/checkout@/g)).toHaveLength(
      both.match(/persist-credentials: false/g)?.length ?? 0,
    );
  });

  it("só chama scripts que existem", () => {
    const scripts = [...(workflow + reader).matchAll(/node (packages\/\S+\.mjs)/g)].map(([, script]) => script ?? "");
    expect(scripts).toHaveLength(4);
    for (const robot of ["nfe", "nfse"]) {
      scripts.push(`packages/dados/scripts/check-${robot}.mjs`);
    }
    expect(reader).toContain('node "packages/dados/scripts/check-$ROBOT.mjs"');
    for (const script of scripts) {
      expect(fs.existsSync(new URL(`../../../${script}`, import.meta.url))).toBe(true);
    }
  });
});
