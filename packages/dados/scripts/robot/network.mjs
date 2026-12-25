import dns from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";

const HTTPS_PORT = 443;
const PROBE_TIMEOUT_MS = 10_000;
/**
 * Em endereço com IPv4 e IPv6, o Node desiste do IPv4 se ele não conectar em 250 ms. Dos Estados
 * Unidos ao gov.br a conexão leva perto disso, e as máquinas do GitHub não têm IPv6.
 */
const FAMILY_ATTEMPT_TIMEOUT_MS = 4_000;

/** Vale para o processo inteiro: cada script que baixa fonte oficial chama uma vez, no começo. */
export function allowSlowConnections() {
  net.setDefaultAutoSelectFamilyAttemptTimeout(FAMILY_ATTEMPT_TIMEOUT_MS);
}

function describeCode(error) {
  const code = String(error?.code ?? "");
  return /^[A-Z_0-9]{3,60}$/.test(code) ? code : "erro não identificado";
}

function waitForSocket(socket, eventName, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Object.assign(new Error("sem resposta"), { code: "SEM_RESPOSTA" })),
      timeoutMs,
    );
    const settle = (callback) => (value) => {
      clearTimeout(timer);
      callback(value);
    };
    socket.once(eventName, settle(resolve));
    socket.once("error", settle(reject));
  });
}

/**
 * Diz em que etapa o acesso para: DNS, TCP ou TLS. Não envia nenhum pedido HTTP. Serve para separar
 * bloqueio de rede, certificado e resposta de erro do site, que o `fetch` mistura na mesma mensagem.
 */
export async function probeHost(
  host,
  { lookupFn = dns.lookup, port = HTTPS_PORT, timeoutMs = PROBE_TIMEOUT_MS } = {},
) {
  const describe = (error) =>
    error.code === "SEM_RESPOSTA" ? `sem resposta em ${timeoutMs / 1000} s` : describeCode(error);

  let address;
  try {
    const addresses = await lookupFn(host, { all: true });
    ({ address } = addresses.find(({ family }) => family === 4) ?? addresses[0]);
  } catch (error) {
    return { isReachable: false, detail: `DNS: ${describeCode(error)}` };
  }

  const socket = net.connect({ host: address, port });
  try {
    await waitForSocket(socket, "connect", timeoutMs);
  } catch (error) {
    socket.destroy();
    return { isReachable: false, detail: `DNS ok, ${address}; TCP: ${describe(error)}` };
  }

  const secure = tls.connect({ socket, servername: host });
  try {
    await waitForSocket(secure, "secureConnect", timeoutMs);
    return { isReachable: true, detail: `DNS, TCP e TLS ok, ${address}` };
  } catch (error) {
    return { isReachable: false, detail: `DNS e TCP ok, ${address}; TLS: ${describe(error)}` };
  } finally {
    secure.destroy();
  }
}
