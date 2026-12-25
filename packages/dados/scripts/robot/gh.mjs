import { execFileSync } from "node:child_process";

/** Chama o `gh` sem shell; o texto vai pela entrada padrão. */
export function gh(args, input = "") {
  return execFileSync("gh", args, {
    shell: false,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
  });
}
