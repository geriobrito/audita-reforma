import { describe, expect, it } from "vitest";
import { CoreError, auditNfeXml, isOtherDocumentError } from "../src/index.js";
import { buildNfe } from "./nfe-builder.js";

const SCOPE = "O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo.";
const UNKNOWN = `Este arquivo é um XML, mas não é uma NF-e nem uma NFS-e. ${SCOPE}`;

function readError(xml: string): { code: string; message: string } {
  try {
    auditNfeXml(xml);
  } catch (error) {
    if (error instanceof CoreError) {
      return { code: error.code, message: error.message };
    }
    throw error;
  }
  throw new Error("O arquivo foi conferido, mas deveria ter sido recusado.");
}

/** Documento autorizado de outro projeto, como cteProc/CTe/infCte/ide/mod. */
const buildOther = (root: string, inner: string, info: string, model: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><${root}><${inner}><${info}><ide><cUF>51</cUF><mod>${model}</mod></ide></${info}></${inner}></${root}>`;

describe("arquivo que não é NF-e modelo 55", () => {
  it.each([
    ["57", "um CT-e (conhecimento de transporte)", "cteProc", "CTe", "infCte"],
    ["67", "um CT-e OS (conhecimento de transporte para outros serviços)", "cteOSProc", "CTeOS", "infCte"],
    ["58", "um MDF-e (manifesto de documentos fiscais)", "mdfeProc", "MDFe", "infMDFe"],
    ["62", "uma NFCom (nota fiscal de comunicação)", "nfcomProc", "NFCom", "infNFCom"],
    ["63", "um BP-e (bilhete de passagem)", "bpeProc", "BPe", "infBPe"],
    ["64", "uma GTV-e (guia de transporte de valores)", "GTVeProc", "GTVe", "infCte"],
    ["66", "uma NF3e (nota fiscal de energia elétrica)", "nf3eProc", "NF3e", "infNF3e"],
    ["75", "uma NFAg (nota fiscal de água e saneamento)", "nfagProc", "NFAg", "infNFAg"],
    ["76", "uma NFGas (nota fiscal de gás)", "nfgasProc", "NFGas", "infNFGas"],
    ["77", "uma NF-e ABI (nota fiscal de alienação de imóveis)", "nfabiProc", "NFABI", "infNFABI"],
    ["99", "uma DC-e (declaração de conteúdo)", "dceProc", "DCe", "infDCe"],
  ])("modelo %s: diz que é %s", (model, name, root, inner, info) => {
    const message = `Este arquivo é ${name}, modelo ${model}. ${SCOPE}`;
    const authorized = buildOther(root, inner, info, model);
    expect(readError(authorized)).toEqual({ code: "XML_NOT_NFE", message });
    // Sem o protocolo de autorização, a raiz é o próprio documento.
    const alone = authorized.replace(`<${root}>`, "").replace(`</${root}>`, "");
    expect(readError(alone).message).toBe(message);
  });

  it("modelo 65 tem a estrutura da NF-e e mantém o código próprio", () => {
    expect(readError(buildNfe({ cst: "000", cClassTrib: "000001" }).replace("<mod>55<", "<mod>65<"))).toEqual({
      code: "XML_UNSUPPORTED_MODEL",
      message: `Este arquivo é uma NFC-e (nota fiscal de consumidor), modelo 65. ${SCOPE}`,
    });
  });

  it("modelo fora da lista aparece só pelo número", () => {
    const message = `Este arquivo é um documento fiscal de modelo 59, e não uma NF-e. ${SCOPE}`;
    expect(readError(buildOther("a", "CFe", "infCFe", "59")).message).toBe(message);
    expect(readError(buildNfe({ cst: "000", cClassTrib: "000001" }).replace("<mod>55<", "<mod>59<")).message).toBe(message);
  });

  const EVENT =
    "Este arquivo é o registro de um evento, como cancelamento ou carta de correção, e não a nota.";
  const UNUSED = "Este arquivo trata da inutilização de números de nota, e não é uma nota.";
  const SERVICE =
    "Este arquivo é de NFS-e (nota fiscal de serviço), mas não está no leiaute nacional, como o formato próprio de uma prefeitura ou o da NFS-e Via.";
  const DECLARATION =
    "Este arquivo é uma DPS (declaração que dá origem à NFS-e), e não a nota. Selecione o XML da NFS-e gerada.";

  it.each([
    ["procEventoNFe", EVENT],
    ["envEvento", EVENT],
    ["retEnvEvento", EVENT],
    ["evento", EVENT],
    ["resEvento", EVENT],
    ["procEventoCTe", EVENT],
    ["eventoMDFe", EVENT],
    ["ProcInutNFe", UNUSED],
    ["inutNFe", UNUSED],
    ["retInutNFe", UNUSED],
    ["resNFe", "Este arquivo é só o resumo de uma NF-e, sem os itens. Baixe o XML completo da nota."],
    ["enviNFe", "Este arquivo é um lote de envio. Selecione o XML de cada nota."],
    ["NFSe", SERVICE],
    ["DPS", DECLARATION],
    ["CompNfse", SERVICE],
    ["ConsultarNfseRpsResposta", SERVICE],
  ])("raiz %s é reconhecida pela estrutura", (root, description) => {
    const expected = { code: "XML_NOT_NFE", message: `${description} ${SCOPE}` };
    expect(readError(`<${root}><chNFe>1</chNFe></${root}>`)).toEqual(expected);
    expect(readError(`<ns2:${root} xmlns:ns2="urn:x"><a/></ns2:${root}>`)).toEqual(expected);
  });

  it("auditNfeXml diz que a NFS-e nacional não é NF-e", () => {
    expect(readError("<NFSe><infNFSe/></NFSe>")).toEqual({
      code: "XML_NOT_NFE",
      message: "Este arquivo é uma NFS-e do padrão nacional, e não uma NF-e.",
    });
  });

  it("lote de envio com NF-e dentro continua reconhecido como lote", () => {
    const note = buildNfe({ cst: "000", cClassTrib: "000001" }).replace(/<\?xml[^>]*\?>/, "");
    expect(readError(`<enviNFe>${note}</enviNFe>`).message).toContain("é um lote de envio.");
  });

  it.each([
    ["XML qualquer", "<relatorio><linha/></relatorio>"],
    ["página HTML salva como XML", "<html><body><p>Erro</p></body></html>"],
    ["raiz desconhecida com modelo 55", buildOther("pacote", "a", "b", "55")],
    ["modelo fora do formato", buildOther("cteProc", "CTe", "infCte", "57 ou 65")],
    ["modelo vazio", buildOther("cteProc", "CTe", "infCte", "")],
    ["ide sem mod", "<cteProc><CTe><infCte><ide/></infCte></CTe></cteProc>"],
    ["ide fundo demais", `<x><y>${buildOther("a", "b", "c", "57").replace(/<\?xml[^>]*\?>/, "")}</y></x>`],
    ["nome parecido com evento", "<eventos><a/></eventos>"],
  ])("%s cai na mensagem genérica", (_label, xml) => {
    expect(readError(xml)).toEqual({ code: "XML_NOT_NFE", message: UNKNOWN });
  });

  it("não repete nomes nem valores do arquivo", () => {
    const hostile = "Z".repeat(5000);
    expect(readError(`<${hostile}/>`).message).toBe(UNKNOWN);
    expect(readError(buildOther(hostile, "CTe", "infCte", hostile)).message).toBe(UNKNOWN);
    const wrongModel = buildNfe({ cst: "000", cClassTrib: "000001" }).replace("<mod>55<", `<mod>${hostile}<`);
    expect(readError(wrongModel).message).toBe(
      `O modelo informado neste arquivo está fora do formato oficial. ${SCOPE}`,
    );
  });

  it("só esses dois códigos dispensam o código na tela", () => {
    expect(["XML_NOT_NFE", "XML_UNSUPPORTED_MODEL"].every(isOtherDocumentError)).toBe(true);
    expect(["XML_MALFORMED", "XML_MISSING_REQUIRED_TAG", "FILE_TOO_LARGE"].some(isOtherDocumentError)).toBe(
      false,
    );
  });

  it("NF-e incompleta continua com o erro de estrutura", () => {
    expect(readError("<nfeProc/>").code).toBe("XML_MISSING_REQUIRED_TAG");
    expect(readError("<NFe><infNFe><ide/></infNFe></NFe>").code).toBe("XML_MISSING_REQUIRED_TAG");
  });
});
