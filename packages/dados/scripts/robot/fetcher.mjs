import { BROWSER_USER_AGENT, BlockedDownloadError, requestWithFetch } from "../download.mjs";
import { formatUrl } from "./text.mjs";

/** O endereço respondeu, mas o conteúdo não tem a estrutura esperada. */
export class UnexpectedFormatError extends Error {}

export const FETCH_LIMITS = {
  /** Tentativas por arquivo em cada rodada. */
  maxAttempts: 5,
  /** Tempo de uma tentativa, do início da conexão ao fim do corpo. */
  attemptTimeoutMs: 15_000,
  /** Espera progressiva entre as tentativas. */
  retryDelaysMs: [1_000, 2_000, 4_000, 8_000],
  /** Tempo total de um arquivo em cada rodada, com as esperas. */
  fileBudgetMs: 75_000,
  /** Tempo total de um domínio em cada rodada: um site lento não segura os demais. */
  hostBudgetMs: 240_000,
  /** Espera antes da segunda rodada, que repete só o que falhou. */
  secondRoundDelayMs: 300_000,
};

const UNREACHABLE_HOST = "não tentada, porque o domínio não conectou";

function describeError(error) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return "tempo esgotado";
  }
  const status = /^HTTP (\d{3})\b/.exec(error?.message ?? "");
  if (status !== null) {
    return `HTTP ${status[1]}`;
  }
  const code = String(error?.cause?.code ?? "");
  return /^[A-Z_0-9]{3,40}$/.test(code) ? `falha de conexão (${code})` : "falha de conexão";
}

/** A consulta do endereço fica de fora: pode mudar a cada acesso e não ajuda a identificar o destino. */
function describeRefusal({ message, redirectedTo }, source) {
  if (redirectedTo !== null) {
    const target = URL.canParse(redirectedTo) ? new URL(redirectedTo) : null;
    return {
      message: "redirecionamento para fora dos domínios oficiais",
      detail: `destino recusado: ${formatUrl(target === null ? redirectedTo : `${target.origin}${target.pathname}`)}`,
    };
  }
  return {
    message: message.includes("limite")
      ? `arquivo acima do limite de ${source.maxBytes / (1024 * 1024)} MB`
      : "endereço fora dos domínios oficiais permitidos",
  };
}

function readContent(source, { content, headers }) {
  try {
    return { ok: true, value: source.parse(content, headers) };
  } catch (error) {
    const isKnown = error instanceof UnexpectedFormatError;
    return { ok: false, kind: "format", message: isKnown ? error.message : "conteúdo não reconhecido" };
  }
}

/**
 * Uma tentativa por `fetch` e, se a conexão falhar, outra pelo meio alternativo, dentro do mesmo limite
 * de tempo. Só vale para a fonte com `hasFallback`: o alternativo recusaria os outros endereços, e a
 * recusa esconderia a falha de conexão. O erro que vale é o da primeira.
 */
async function request(url, options, { fallbackFn, timeLeft }) {
  try {
    return await requestWithFetch(url, options);
  } catch (error) {
    const timeoutMs = Math.min(options.timeoutMs, timeLeft());
    if (fallbackFn === undefined || error instanceof BlockedDownloadError || timeoutMs <= 0) {
      throw error;
    }
    try {
      return await fallbackFn(url, { maxBytes: options.maxBytes, timeoutMs });
    } catch (fallbackError) {
      throw fallbackError instanceof BlockedDownloadError ? fallbackError : error;
    }
  }
}

async function readSource(
  source,
  { isAllowedUrl, fetchFn, fallbackFn, sleepFn, nowFn, limits: commonLimits, hostDeadline },
) {
  const limits = { ...commonLimits, ...source.limits };
  const isAllowed = source.isAllowedUrl ?? isAllowedUrl;
  const assertUrl = (url) => {
    if (!isAllowed(url)) {
      throw new BlockedDownloadError("endereço fora dos domínios oficiais permitidos");
    }
  };
  const deadline = Math.min(nowFn() + limits.fileBudgetMs, hostDeadline);
  let message = "tempo do domínio esgotado antes desta fonte";

  for (let attempt = 1; attempt <= limits.maxAttempts; attempt += 1) {
    const remaining = deadline - nowFn();
    if (remaining <= 0) {
      break;
    }
    try {
      const options = {
        fetchFn,
        maxBytes: source.maxBytes,
        timeoutMs: Math.max(1, Math.floor(Math.min(limits.attemptTimeoutMs, remaining))),
        assertUrl,
        headers: { Accept: source.accept, "User-Agent": BROWSER_USER_AGENT, ...source.headers },
      };
      const timeLeft = () => deadline - nowFn();
      const fallback = source.hasFallback === true ? fallbackFn : undefined;
      const response = await request(source.url, options, { fallbackFn: fallback, timeLeft });
      return readContent(source, response);
    } catch (error) {
      if (error instanceof BlockedDownloadError) {
        return { ok: false, kind: "blocked", ...describeRefusal(error, source) };
      }
      message = describeError(error);
    }
    if (attempt < limits.maxAttempts) {
      const delay = limits.retryDelaysMs[attempt - 1] ?? limits.retryDelaysMs.at(-1);
      await sleepFn(Math.max(0, Math.min(delay, deadline - nowFn())));
    }
  }
  return { ok: false, kind: "access", message };
}

/**
 * Uma rodada: domínios em paralelo e, em cada um, um arquivo por vez. Se um arquivo falhar por acesso
 * e `probeFn` disser que o domínio nem conecta, os seguintes são dados como falha sem gastar o tempo.
 */
async function readRound(sources, results, context) {
  const byHost = new Map();
  for (const source of sources) {
    const host = new URL(source.url).host;
    byHost.set(host, [...(byHost.get(host) ?? []), source]);
  }
  await Promise.all(
    [...byHost.values()].map(async (hostSources) => {
      const hostDeadline = context.nowFn() + context.limits.hostBudgetMs;
      let isReachable = true;
      for (const source of hostSources) {
        if (!isReachable) {
          results.set(source.id, { ok: false, kind: "access", message: UNREACHABLE_HOST });
          continue;
        }
        const result = await readSource(source, { ...context, hostDeadline });
        results.set(source.id, result);
        if (!result.ok && result.kind === "access" && context.probeFn !== undefined) {
          const probe = await context.probeFn(new URL(source.url).host);
          isReachable = probe.isReachable;
          results.set(source.id, { ...result, detail: probe.detail });
        }
      }
    }),
  );
}

function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Lê todas as fontes e, com `rounds: 2`, repete uma vez só as que falharam. Recusa por tamanho ou
 * domínio não muda em minutos, por isso não é repetida. Cada robô informa em `isAllowedUrl` os
 * endereços que pode abrir; a conferência vale também para cada redirecionamento. A fonte pode trazer
 * a própria lista em `isAllowedUrl` e os próprios tempos em `limits`.
 */
export async function readSources(
  sources,
  {
    isAllowedUrl,
    fetchFn = fetch,
    fallbackFn,
    probeFn,
    sleepFn = defaultSleep,
    nowFn = Date.now,
    limits = FETCH_LIMITS,
    rounds = 2,
  },
) {
  const results = new Map();
  const context = { isAllowedUrl, fetchFn, fallbackFn, probeFn, sleepFn, nowFn, limits };
  await readRound(sources, results, context);

  const pending = sources.filter((source) => {
    const result = results.get(source.id);
    return !result.ok && result.kind !== "blocked";
  });
  if (rounds > 1 && pending.length > 0) {
    await sleepFn(limits.secondRoundDelayMs);
    await readRound(pending, results, context);
  }
  return results;
}
