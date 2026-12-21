import { X509Certificate } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PINNED_CA_BUNDLE_PATH,
  assertOfficialUrl,
  downloadOfficialFile,
} from "../scripts/download.mjs";

const OFFICIAL_TEST_URL =
  "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=Lt6DZCZap0g=";

describe("packages/dados/scripts/download.mjs", () => {
  it("mantém os certificados raiz ISRG pinados com fingerprints SHA-256 oficiais conferidos", () => {
    const rawPem = fs.readFileSync(PINNED_CA_BUNDLE_PATH, "utf8");
    const blocks = rawPem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];

    expect(blocks).toHaveLength(2);
    expect(rawPem).not.toMatch(/PRIVATE KEY/i);

    const fingerprints = blocks.map((block) => new X509Certificate(block).fingerprint256);
    expect(fingerprints).toEqual([
      "E5:7B:7E:6F:15:0C:41:91:02:E8:D5:C0:55:72:9F:F9:67:B9:D1:A8:29:BF:00:CE:C8:9C:A6:04:EB:F4:A8:6F",
      "96:BC:EC:06:26:49:76:F3:74:60:77:9A:CF:28:C5:A7:CF:E8:A3:C0:AA:E1:1A:8F:FC:EE:05:C0:BD:DF:08:C6",
    ]);
  });

  it("rejeita URLs fora da origem oficial do Portal Nacional da NF-e", () => {
    expect(() => assertOfficialUrl("https://exemplo.com/tabela.xlsx")).toThrow(/origem oficial/i);
    expect(() => assertOfficialUrl("http://www.nfe.fazenda.gov.br/portal/x")).toThrow(
      /origem oficial/i,
    );
  });

  it("aciona fallback real para curl quando fetch falha por timeout de conexão", async () => {
    const timeoutErr = Object.assign(new TypeError("fetch failed"), {
      cause: { code: "UND_ERR_CONNECT_TIMEOUT" },
    });
    let curlCalls = 0;

    const result = await downloadOfficialFile(OFFICIAL_TEST_URL, {
      fetchFn: async () => {
        throw timeoutErr;
      },
      curlFn: () => {
        curlCalls += 1;
        return Buffer.from("PK\x03\x04ok");
      },
      sleepFn: async () => {},
    });

    expect(curlCalls).toBe(1);
    expect(result.toString("utf8")).toBe("PK\x03\x04ok");
  });

  it("aplica retry com backoff (3 tentativas) quando fetch e curl falham transitoriamente", async () => {
    let fetchCalls = 0;
    let curlCalls = 0;
    const delays: number[] = [];

    const result = await downloadOfficialFile(OFFICIAL_TEST_URL, {
      fetchFn: async () => {
        fetchCalls += 1;
        throw new Error("ETIMEDOUT");
      },
      curlFn: () => {
        curlCalls += 1;
        if (curlCalls < 3) {
          throw new Error("curl exit 28");
        }
        return Buffer.from("recuperado");
      },
      sleepFn: async (ms: number) => {
        delays.push(ms);
      },
      maxAttempts: 3,
      retryDelaysMs: [2_000, 6_000],
    });

    expect(fetchCalls).toBe(3);
    expect(curlCalls).toBe(3);
    expect(delays).toEqual([2_000, 6_000]);
    expect(result.toString("utf8")).toBe("recuperado");
  });

  it("propaga erro descritivo após esgotar as 3 tentativas", async () => {
    const delays: number[] = [];

    await expect(
      downloadOfficialFile(OFFICIAL_TEST_URL, {
        fetchFn: async () => {
          throw new Error("connect timeout");
        },
        curlFn: () => {
          throw new Error("curl failed");
        },
        sleepFn: async (ms: number) => {
          delays.push(ms);
        },
        maxAttempts: 3,
        retryDelaysMs: [100, 300],
      }),
    ).rejects.toThrow(/Tentativa 3\/3 falhou.*connect timeout.*curl failed/);

    expect(delays).toEqual([100, 300]);
  });

  it("rejeita resposta acima do limite de tamanho sem tentar novamente", async () => {
    let fetchCalls = 0;

    await expect(
      downloadOfficialFile(OFFICIAL_TEST_URL, {
        fetchFn: async () => {
          fetchCalls += 1;
          return new Response(new Uint8Array(2048), {
            status: 200,
            headers: { "content-length": "2048" },
          });
        },
        curlFn: () => {
          throw new Error("não deveria chamar curl");
        },
        sleepFn: async () => {},
        maxBytes: 1024,
      }),
    ).rejects.toThrow(/excede o limite/i);

    expect(fetchCalls).toBe(1);
  });
});
