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
    });
  });

  it("aceita --formato e --saida separados ou com '=' e infere formato pela extensão de --saida", () => {
    expect(parseCliArgs(["conferir", "fixtures", "--saida", "relatorio.csv"])).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "csv",
      outputPath: "relatorio.csv",
    });

    expect(parseCliArgs(["conferir", "--saida=out/resumo.JSON", "fixtures"])).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "json",
      outputPath: "out/resumo.JSON",
    });

    // --formato explícito prevalece sobre a extensão de --saida
    expect(
      parseCliArgs(["conferir", "fixtures", "--formato=texto", "--saida", "relatorio.csv"]),
    ).toEqual({
      kind: "conferir",
      inputs: ["fixtures"],
      format: "texto",
      outputPath: "relatorio.csv",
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
});
