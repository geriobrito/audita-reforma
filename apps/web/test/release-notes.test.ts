import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { releaseNotes } from "virtual:release-notes";
import { describe, expect, it } from "vitest";
import { parseReleaseNotes } from "../src/release-notes/parse-changelog";

const CHANGELOG = fs.readFileSync(
  fileURLToPath(new URL("../../../CHANGELOG.md", import.meta.url)),
  "utf8",
);

function changelogWith(summary: string, heading = "## [1.2.3] — 2026-12-22"): string {
  return `# Changelog\n\n${heading}\n\n### Para quem confere notas\n\n${summary}\n\n### Corrigido\n\n- [x](https://exemplo.test) \`<b>\`\n`;
}

describe("leitura do CHANGELOG para a página Novidades", () => {
  it("extrai versão, data e os trechos de cada item, e ignora as outras seções", () => {
    expect(parseReleaseNotes(changelogWith("- **Lote:** veja a `CR001`.\n- Só texto"))).toEqual([
      {
        version: "1.2.3",
        date: "2026-12-22",
        items: [
          [
            { kind: "strong", text: "Lote:" },
            { kind: "text", text: " veja a " },
            { kind: "code", text: "CR001" },
            { kind: "text", text: "." },
          ],
          [{ kind: "text", text: "Só texto" }],
        ],
      },
    ]);
  });

  it("aceita quebra de linha do Windows e mantém a ordem do arquivo", () => {
    const source = `${changelogWith("- novo")}\n${changelogWith("- antigo", "## [1.2.2] — 2026-12-01")}`;
    const notes = parseReleaseNotes(source.replace(/\n/g, "\r\n"));

    expect(notes.map((note) => note.version)).toEqual(["1.2.3", "1.2.2"]);
    expect(notes[1]?.items).toEqual([[{ kind: "text", text: "antigo" }]]);
  });

  it.each(["## [Não publicado]", "## [2.0.0] — A publicar"])("não mostra a seção %s", (heading) => {
    const source = `${changelogWith("- rascunho [link](https://exemplo.test)", heading)}\n${changelogWith("- publicado")}`;

    expect(parseReleaseNotes(source).map((note) => note.version)).toEqual(["1.2.3"]);
  });

  it.each([
    ["link", "- veja [aqui](https://exemplo.test)"],
    ["endereço solto", "- veja https://exemplo.test"],
    ["HTML", "- <img src=x onerror=alert(1)>"],
    ["negrito sem fechamento", "- **aberto"],
    ["código sem fechamento", "- `aberto"],
    ["itálico", "- *itálico*"],
    ["parágrafo", "texto solto"],
    ["lista dentro de lista", "- item\n  - subitem"],
  ])("recusa %s, com o número da linha", (_name, summary) => {
    const line = 7 + summary.split("\n").length - 1;

    expect(() => parseReleaseNotes(changelogWith(summary))).toThrow(`CHANGELOG.md, linha ${line}:`);
  });

  it.each([
    ["título fora do padrão", "## 1.2.3 (22/12/2026)", "fora do padrão"],
    ["data inexistente", "## [1.2.3] — 2026-02-30", "não existe no calendário"],
  ])("recusa %s", (_name, heading, message) => {
    expect(() => parseReleaseNotes(changelogWith("- item", heading))).toThrow(message);
  });

  it("recusa versão sem resumo, versão repetida e arquivo sem versões", () => {
    expect(() => parseReleaseNotes("## [1.0.0] — 2026-12-22\n\n### Corrigido\n\n- x\n")).toThrow(
      'falta a seção "Para quem confere notas" na versão 1.0.0',
    );
    expect(() => parseReleaseNotes(changelogWith("- a") + changelogWith("- b"))).toThrow(
      "aparece mais de uma vez",
    );
    expect(() => parseReleaseNotes("# Changelog\n")).toThrow("nenhuma versão com data");
  });

  it("lê o CHANGELOG do projeto e entrega o mesmo conteúdo ao site", () => {
    const notes = parseReleaseNotes(CHANGELOG);

    expect(notes.at(-1)?.version).toBe("0.1.0");
    expect(releaseNotes).toEqual(notes);
  });

  it("mantém um resumo pronto na seção ainda não publicada, quando ela tem conteúdo", () => {
    const unreleased = /## \[Não publicado\]\r?\n([\s\S]*?)(?=\r?\n## \[)/.exec(CHANGELOG)?.[1] ?? "";
    if (unreleased.trim() !== "") {
      expect(() =>
        parseReleaseNotes(`## [9.9.9] — 2026-12-22\n${unreleased}`),
      ).not.toThrow();
    }
  });
});
