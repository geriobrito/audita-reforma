import type { CoreErrorCode } from "../errors.js";
import type { XmlElementNode } from "./parser.js";

/**
 * Diz ao contador o que é um arquivo que não é NF-e modelo 55 nem NFS-e nacional. O texto só usa os nomes desta lista
 * e o número do modelo com dois dígitos: nada mais do XML é repetido.
 */

const SCOPE =
  "O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo.";

/** Modelos e nomes conforme o Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º. */
const MODEL_NAMES: ReadonlyMap<string, string> = new Map([
  ["57", "um CT-e (conhecimento de transporte)"],
  ["58", "um MDF-e (manifesto de documentos fiscais)"],
  ["62", "uma NFCom (nota fiscal de comunicação)"],
  ["63", "um BP-e (bilhete de passagem)"],
  ["64", "uma GTV-e (guia de transporte de valores)"],
  ["65", "uma NFC-e (nota fiscal de consumidor)"],
  ["66", "uma NF3e (nota fiscal de energia elétrica)"],
  ["67", "um CT-e OS (conhecimento de transporte para outros serviços)"],
  ["75", "uma NFAg (nota fiscal de água e saneamento)"],
  ["76", "uma NFGas (nota fiscal de gás)"],
  ["77", "uma NF-e ABI (nota fiscal de alienação de imóveis)"],
  ["99", "uma DC-e (declaração de conteúdo)"],
]);

/** Arquivos reconhecidos pelo elemento raiz, sem modelo próprio. A ordem importa. */
const ROOT_DESCRIPTIONS: readonly { readonly root: RegExp; readonly description: string }[] = [
  {
    root: /^(?:proc|env|ret|retEnv|res)?Evento(?:NFe|CTe|MDFe|BPe|NF3e|NFCom|NFAg|NFGas|DCe|NFSe)?$/i,
    description:
      "Este arquivo é o registro de um evento, como cancelamento ou carta de correção, e não a nota.",
  },
  {
    root: /^(?:proc|ret)?inut(?:NFe|CTe)$/i,
    description: "Este arquivo trata da inutilização de números de nota, e não é uma nota.",
  },
  {
    root: /^resNFe$/,
    description:
      "Este arquivo é só o resumo de uma NF-e, sem os itens. Baixe o XML completo da nota.",
  },
  {
    root: /^enviNFe$/,
    description: "Este arquivo é um lote de envio. Selecione o XML de cada nota.",
  },
  {
    root: /^DPS$/,
    description:
      "Este arquivo é uma DPS (declaração que dá origem à NFS-e), e não a nota. Selecione o XML da NFS-e gerada.",
  },
  // Os formatos das prefeituras e o da NFS-e Via levam "Nfse" no nome da raiz.
  {
    root: /nfse/i,
    description:
      "Este arquivo é de NFS-e (nota fiscal de serviço), mas não está no leiaute nacional, como o formato próprio de uma prefeitura ou o da NFS-e Via.",
  },
];

/** Nos documentos fiscais, ide fica no máximo três níveis abaixo da raiz (cteProc/CTe/infCte/ide). */
const MAX_IDE_DEPTH = 3;

function findModel(root: XmlElementNode): string | null {
  let level: readonly XmlElementNode[] = [root];
  for (let depth = 0; depth < MAX_IDE_DEPTH; depth += 1) {
    const children = level.flatMap((node) => node.children);
    const ide = children.find(({ name }) => name === "ide");
    if (ide) {
      return ide.children.find(({ name }) => name === "mod")?.text.trim() ?? null;
    }
    level = children;
  }
  return null;
}

/** Mensagem para documento com estrutura de NF-e e modelo diferente de 55. */
export function describeOtherModel(model: string): string {
  if (!/^[0-9]{2}$/.test(model)) {
    return `O modelo informado neste arquivo está fora do formato oficial. ${SCOPE}`;
  }
  const name = MODEL_NAMES.get(model);
  return name !== undefined
    ? `Este arquivo é ${name}, modelo ${model}. ${SCOPE}`
    : `Este arquivo é um documento fiscal de modelo ${model}, e não uma NF-e. ${SCOPE}`;
}

/** Mensagem para XML cuja raiz não é a de uma NF-e, na leitura que só aceita NF-e ou na geral. */
export function describeOtherDocument(root: XmlElementNode): string {
  if (root.name === "NFSe" && root.children.some(({ name }) => name === "infNFSe")) {
    return "Este arquivo é uma NFS-e do padrão nacional, e não uma NF-e.";
  }
  const known = ROOT_DESCRIPTIONS.find((item) => item.root.test(root.name));
  if (known) {
    return `${known.description} ${SCOPE}`;
  }
  const model = findModel(root);
  return model !== null && /^[0-9]{2}$/.test(model) && model !== "55"
    ? describeOtherModel(model)
    : `Este arquivo é um XML, mas não é uma NF-e nem uma NFS-e. ${SCOPE}`;
}

const OTHER_DOCUMENT_CODES: ReadonlySet<string> = new Set<CoreErrorCode>([
  "XML_NOT_NFE",
  "XML_UNSUPPORTED_MODEL",
]);

/** O arquivo foi lido, mas é outro documento: a mensagem basta, sem mostrar o código do erro. */
export function isOtherDocumentError(code: string): boolean {
  return OTHER_DOCUMENT_CODES.has(code);
}
