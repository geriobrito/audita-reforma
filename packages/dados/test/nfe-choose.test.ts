import { describe, expect, it } from "vitest";
import { chooseReading, formatChoice } from "../scripts/nfe/choose.mjs";

describe("robô da NF-e: escolha entre as tentativas", () => {
  const reading = (attempt: number, failures: number | null) => ({
    attempt,
    report:
      failures === null
        ? null
        : { sourceCount: 39, complete: failures === 0, failures: Array.from({ length: failures }, () => ({})) },
  });
  const choose = (...readings: object[]) => chooseReading(readings as never) as { attempt: number } | null;

  it("fica com a que tem menos falhas e, no empate, com a mais recente", () => {
    expect(choose(reading(1, 39), reading(2, 0))?.attempt).toBe(2);
    expect(choose(reading(1, 1), reading(2, 38), reading(3, 39))?.attempt).toBe(1);
    expect(choose(reading(1, 39), reading(3, 39), reading(2, 39))?.attempt).toBe(3);
    expect(choose(reading(1, null), reading(2, 5))?.attempt).toBe(2);
    expect(choose(reading(1, null))).toBeNull();
    expect(choose()).toBeNull();
  });

  it("nunca apresenta leitura incompleta ou ausente como fonte conferida", () => {
    const failed = [reading(1, 39), reading(2, null), reading(3, 7)];
    const summary = formatChoice(failed as never, chooseReading(failed as never) as never);
    expect(summary).toContain("- Tentativa 2: resultado inválido.");
    expect(summary).toContain("**Leitura incompleta.** Vale a tentativa 3, com 7 falhas.");
    expect(formatChoice([], null)).toContain("Nada foi conferido");
    const complete = [reading(1, 0)];
    expect(formatChoice(complete as never, complete[0] as never)).toContain("**Todas as fontes foram lidas");
  });
});
