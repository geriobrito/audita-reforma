import { X509Certificate } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BlockedDownloadError,
  PINNED_CA_BUNDLE_PATH,
  assertOfficialUrl,
  downloadOfficialFile,
  downloadWithCurl,
  downloadWithFetch,
  requestWithCurl,
  requestWithFetch,
} from "../scripts/download.mjs";

const OFFICIAL_TEST_URL =
  "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=Lt6DZCZap0g=";

const FOREIGN_URL = "https://exemplo.invalid/tabela.xlsx";

const redirectTo = (location: string) => new Response(null, { status: 302, headers: { location } });

/** Simula o curl: grava o corpo no arquivo de -o e devolve o que --write-out imprime. */
function fakeCurl(responses: readonly { readonly out: string; readonly body?: string }[]) {
  const urls: string[] = [];
  const execFn = (_command: string, args: readonly string[]) => {
    const response = responses[urls.length];
    urls.push(args.at(-1) ?? "");
    fs.writeFileSync(args[args.indexOf("-o") + 1] ?? "", response?.body ?? "");
    return Buffer.from(response?.out ?? "");
  };
  return { urls, execFn: execFn as never };
}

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
    for (const url of [
      "https://www.nfe.fazenda.gov.br.exemplo.invalid/portal/x",
      "https://www.nfe.fazenda.gov.br@exemplo.invalid/portal/x",
      "https://www.nfe.fazenda.gov.br:8443/portal/x",
      "portal/x",
    ]) {
      expect(() => assertOfficialUrl(url)).toThrow(BlockedDownloadError);
    }
  });

  it.each([FOREIGN_URL, "//exemplo.invalid/x", "http://www.nfe.fazenda.gov.br/portal/x"])(
    "recusa redirecionamento para %s, sem nova tentativa nem curl",
    async (location) => {
      const requested: string[] = [];
      await expect(
        downloadOfficialFile(OFFICIAL_TEST_URL, {
          fetchFn: async (url: string, init: RequestInit) => {
            expect(init.redirect).toBe("manual");
            requested.push(url);
            return redirectTo(location);
          },
          curlFn: () => {
            throw new Error("não deveria chamar curl");
          },
          sleepFn: async () => {},
        } as never),
      ).rejects.toThrow(BlockedDownloadError);
      expect(requested).toEqual([OFFICIAL_TEST_URL]);

      const { urls, execFn } = fakeCurl([{ out: `302 ${location}` }]);
      await expect(downloadWithCurl(OFFICIAL_TEST_URL, { execFn })).rejects.toMatchObject({
        redirectedTo: new URL(location, OFFICIAL_TEST_URL).href,
      });
      expect(urls).toEqual([OFFICIAL_TEST_URL]);
    },
  );

  it("aceita outra lista de endereços só quando informada, e a confere no redirecionamento", async () => {
    const allowed = "https://permitido.invalid/a";
    const options = {
      assertUrl: (url: string) => {
        if (!url.startsWith("https://permitido.invalid/")) {
          throw new BlockedDownloadError(url);
        }
      },
      headers: { Accept: "application/json" },
    };
    const sent: unknown[] = [];
    const ok = (async (_url: string, init: RequestInit) => {
      sent.push(init.headers);
      return new Response("ok");
    }) as never;

    expect((await downloadWithFetch(allowed, { ...options, fetchFn: ok } as never)).toString()).toBe("ok");
    expect(sent).toEqual([{ Accept: "application/json" }]);
    await expect(downloadWithFetch(allowed, { fetchFn: ok })).rejects.toThrow(/origem oficial/i);
    await expect(
      downloadWithFetch(allowed, {
        ...options,
        fetchFn: (async () => redirectTo(OFFICIAL_TEST_URL)) as never,
      } as never),
    ).rejects.toThrow(BlockedDownloadError);
  });

  it("segue redirecionamento dentro do domínio oficial, com limite de saltos", async () => {
    const next = "https://www.nfe.fazenda.gov.br/portal/outro.aspx";
    const requested: string[] = [];
    const content = await downloadWithFetch(OFFICIAL_TEST_URL, {
      fetchFn: (async (url: string) => {
        requested.push(url);
        return requested.length === 1 ? redirectTo("/portal/outro.aspx") : new Response("ok");
      }) as never,
    });
    expect(content.toString("utf8")).toBe("ok");
    expect(requested).toEqual([OFFICIAL_TEST_URL, next]);

    const curl = fakeCurl([{ out: `302 ${next}`, body: "movido" }, { out: "200 ", body: "ok" }]);
    const viaCurl = await downloadWithCurl(OFFICIAL_TEST_URL, { execFn: curl.execFn });
    expect(viaCurl.toString("utf8")).toBe("ok");
    expect(curl.urls).toEqual([OFFICIAL_TEST_URL, next]);

    await expect(
      downloadWithFetch(OFFICIAL_TEST_URL, { fetchFn: (async () => redirectTo(next)) as never }),
    ).rejects.toThrow(/redirecionamentos/);
    const loop = fakeCurl(Array.from({ length: 9 }, () => ({ out: `302 ${next}` })));
    await expect(downloadWithCurl(OFFICIAL_TEST_URL, { execFn: loop.execFn })).rejects.toThrow(
      /redirecionamentos/,
    );
  });

  it("interrompe a leitura quando o corpo sem tamanho declarado passa do limite", async () => {
    let sentChunks = 0;
    let isCancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        sentChunks += 1;
        controller.enqueue(new Uint8Array(512));
      },
      cancel() {
        isCancelled = true;
      },
    });
    await expect(
      downloadWithFetch(OFFICIAL_TEST_URL, {
        fetchFn: (async () => new Response(body)) as never,
        maxBytes: 1024,
      }),
    ).rejects.toThrow(/excede o limite/i);
    expect(isCancelled).toBe(true);
    expect(sentChunks).toBeLessThan(6);
  });

  it("entrega o nome do arquivo informado na resposta final, pelo fetch e pelo curl", async () => {
    const value = "attachment; filename=Tabela.xlsx";
    const fetched = await requestWithFetch(OFFICIAL_TEST_URL, {
      fetchFn: (async () => new Response("ok", { headers: { "content-disposition": value } })) as never,
    });
    expect(fetched.headers.get("content-disposition")).toBe(value);

    const execFn = ((_command: string, args: readonly string[]) => {
      fs.writeFileSync(args[args.indexOf("-o") + 1] ?? "", "ok");
      fs.writeFileSync(
        args[args.indexOf("--dump-header") + 1] ?? "",
        `HTTP/1.1 100 Continue\r\nContent-Disposition: outro\r\n\r\nHTTP/1.1 200 OK\r\ncontent-disposition: ${value}\r\n\r\n`,
      );
      return Buffer.from("200 ");
    }) as never;
    const { content, headers } = await requestWithCurl(OFFICIAL_TEST_URL, { execFn });
    expect([content.toString("utf8"), headers.get("content-disposition")]).toEqual(["ok", value]);
  });

  it("passa o limite ao curl e trata a interrupção por tamanho como recusa", async () => {
    let args: readonly string[] = [];
    const execFn = ((_command: string, received: readonly string[]) => {
      args = received;
      throw Object.assign(new Error("curl: (63)"), { code: 63 });
    }) as never;
    await expect(downloadWithCurl(OFFICIAL_TEST_URL, { execFn, maxBytes: 1024 })).rejects.toThrow(
      BlockedDownloadError,
    );
    expect(args[args.indexOf("--max-filesize") + 1]).toBe("1024");
    expect(args.join(" ")).not.toMatch(/(?:^| )(?:-\w*L\w*|--location)(?: |$)/);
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
      curlFn: async () => {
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
      curlFn: async () => {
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
