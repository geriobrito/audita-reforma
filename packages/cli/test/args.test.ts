import { describe, expect, it } from "vitest";
import { CliUsageError, parseCliArgs } from "../src/args.js";

describe("@audita-reforma/cli — parser de argumentos", () => {
  it("interpreta comando conferir com padrão texto e múltiplos caminhos", () => {
    const parsed = parseCliArgs(["conferir", "fixtures", "outra-pasta/nota.xml"]);
    expect(parsed).toEqual({
      kind: "conferir",
      inputs: ["fixtures", "outra-pasta/nota.xml"],
      format: "texto",
      outputPath: null,
      contextPath: null,
    });
  });

  it("aceita --formato e --saida separados ou com '=' e infere formato pela extensão de --saida", () => {
    expect(parseCliArgs(["conferir", "fixtures", "--saida", "relatorio.csv"])).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "csv",
      outputPath: "relatorio.csv",
      contextPath: null,
    });

    expect(parseCliArgs(["conferir", "--saida=out/resumo.JSON", "fixtures"])).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "json",
      outputPath: "out/resumo.JSON",
      contextPath: null,
    });

    // --formato explícito prevalece sobre a extensão de --saida
    expect(
      parseCliArgs(["conferir", "fixtures", "--formato=texto", "--saida", "relatorio.csv"]),
    ).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "texto",
      outputPath: "relatorio.csv",
      contextPath: null,
    });
  });

  it("reconhece --help/-h e --version/-v", () => {
    expect(parseCliArgs(["--help"])).toEqual({ kind: "help" });
    expect(parseCliArgs(["conferir", "-h"])).toEqual({ kind: "help" });
    expect(parseCliArgs(["--version"])).toEqual({ kind: "version" });
  });

  it("rejeita comandos ausentes/desconhecidos, formato inválido e flags sem valor", () => {
    expect(() => parseCliArgs([])).toThrow(CliUsageError);
    expect(() => parseCliArgs(["desconhecido", "fixtures"])).toThrow(CliUsageError);
    expect(() => parseCliArgs(["conferir"])).toThrow(CliUsageError);
    expect(() => parseCliArgs(["conferir", "fixtures", "--formato", "xml"])).toThrow(CliUsageError);
    expect(() => parseCliArgs(["conferir", "fixtures", "--saida"])).toThrow(CliUsageError);
    expect(() => parseCliArgs(["conferir", "fixtures", "--invalida"])).toThrow(CliUsageError);
  });

  it("aceita --contexto separado ou com '=', uma única vez", () => {
    for (const argv of [["--contexto", "respostas.json"], ["--contexto=respostas.json"]]) {
      expect(parseCliArgs(["conferir", "fixtures", ...argv])).toMatchObject({
        inputs: ["fixtures"],
        contextPath: "respostas.json",
      });
    }
    for (const argv of [["--contexto"], ["--contexto="], ["--contexto", "--saida"]]) {
      expect(() => parseCliArgs(["conferir", "fixtures", ...argv])).toThrow(
        "A opção --contexto exige o caminho do arquivo de contexto.",
      );
    }
    expect(() =>
      parseCliArgs(["conferir", "fixtures", "--contexto", "a.json", "--contexto=b.json"]),
    ).toThrow("Informe --contexto uma única vez");
  });
});
