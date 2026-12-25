import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { requestWithCurl } from "../scripts/download.mjs";
import { allowSlowConnections, probeHost } from "../scripts/robot/network.mjs";

const HOST = "exemplo.invalid";
const toLocalhost = async () => [
  { address: "::1", family: 6 },
  { address: "127.0.0.1", family: 4 },
];

describe("robôs: diagnóstico de rede", () => {
  const servers: net.Server[] = [];
  afterEach(() => {
    for (const server of servers.splice(0)) {
      server.close();
    }
  });

  /** Servidor local que aceita a conexão e se comporta como `onConnection` mandar. */
  async function listen(onConnection: (socket: net.Socket) => void) {
    const server = net.createServer((socket) => {
      socket.on("error", () => {});
      onConnection(socket);
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return (server.address() as net.AddressInfo).port;
  }
  const probe = (options: object) => probeHost(HOST, { lookupFn: toLocalhost, ...options } as never);

  it("separa falha de DNS, de TCP e de TLS, dando preferência ao IPv4", async () => {
    const lookupFn = async () => {
      throw Object.assign(new Error("getaddrinfo"), { code: "ENOTFOUND" });
    };
    expect(await probe({ lookupFn })).toEqual({ isReachable: false, detail: "DNS: ENOTFOUND" });

    const closedPort = await listen(() => {});
    await new Promise((resolve) => servers.pop()?.close(resolve));
    expect(await probe({ port: closedPort })).toEqual({
      isReachable: false,
      detail: "DNS ok, 127.0.0.1; TCP: ECONNREFUSED",
    });

    const notTls = await listen((socket) => socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"));
    const refused = await probe({ port: notTls });
    expect(refused.isReachable).toBe(false);
    expect(refused.detail).toMatch(/^DNS e TCP ok, 127\.0\.0\.1; TLS: [A-Z_0-9]+$/);

    const silent = await listen((socket) => socket.resume().setTimeout(200, () => socket.destroy()));
    expect((await probe({ port: silent, timeoutMs: 50 })).detail).toBe(
      "DNS e TCP ok, 127.0.0.1; TLS: sem resposta em 0.05 s",
    );
  });

  it("dá tempo para a conexão distante em endereço com IPv4 e IPv6", () => {
    const previous = net.getDefaultAutoSelectFamilyAttemptTimeout();
    try {
      allowSlowConnections();
      expect(net.getDefaultAutoSelectFamilyAttemptTimeout()).toBe(4_000);
    } finally {
      net.setDefaultAutoSelectFamilyAttemptTimeout(previous);
    }
  });

  it("o curl à espera de um site não trava a leitura dos outros", async () => {
    let release = () => {};
    const waiting = requestWithCurl("https://www.nfe.fazenda.gov.br/portal/x", {
      execFn: (() => new Promise((_resolve, reject) => (release = () => reject(new Error("curl"))))) as never,
    });
    const other = await Promise.race([
      waiting.then(() => "curl", () => "curl"),
      new Promise((resolve) => setTimeout(() => resolve("outro site"), 5)),
    ]);
    release();
    expect(other).toBe("outro site");
    await expect(waiting).rejects.toThrow("curl");
  });
});
