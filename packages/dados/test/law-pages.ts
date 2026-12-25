import { LAW_PAGE, hashRows } from "../scripts/nfse/law.mjs";
import { NORMS_PAGE } from "../scripts/nfse/norms.mjs";

/** Página sintética da LC 214 no formato do Planalto, em windows-1252, com um script que muda sempre. */
export const LAW_URL = LAW_PAGE.url;
export const NORMS_URL = NORMS_PAGE.url;

export const ANNEX_ROWS = [
  ["ITEM", "DESCRIÇÃO DO SERVIÇO", "NBS"],
  ["1", "Serviços cirúrgicos", "1.2301.11.00"],
  ["2", "Serviços de cuidado", "1.2302"],
] as const;
export const ITEM_141 = "I - serviço de educação desportiva, classificado no código 1.2205.12.00 da NBS;";

const toRow = (cells: readonly string[]) =>
  `<tr>${cells.map((cell) => `<td width="50"><p><span style="x"><font size="2">${cell}</font></span></p></td>`).join("\r\n\t")}</tr>`;

export interface LawOptions {
  readonly rows?: readonly (readonly string[])[];
  readonly item141?: string;
  readonly script?: string;
  readonly otherText?: string;
}

export function lawPage({ rows = ANNEX_ROWS, item141 = ITEM_141, script = "a", otherText = "" }: LawOptions = {}) {
  const html = `<html><!-- <a name="anexo3"></a> --><body>
    <p><font><a name="art140"></a>Art. 140. Outro. ${otherText}</font></p>
    <p><font><a name="art141"></a>Art. 141.<b> </b>Ficam reduzidas:</font></p>
    <p><strike>I - redação antiga;</strike></p>
    <p><font>${item141}</font></p><p>II - gestão do desporto.</p>
    <p><a name="art142"></a>Art. 142. Outro.</p><p>I - fornecimento;</p>
    <p><a name="anexo2"></a>ANEXO II</p><table>${toRow(["1", otherText, "x"])}</table>
    <p><font><a name="anexo3">\r\n</a>ANEXO III</font></p><table border="1">${rows.map(toRow).join("\n")}</table>
    <p><a name="anexo4"></a>ANEXO IV</p><table>${toRow(["1", "Outro anexo", "x"])}</table>
    </body></html><script>window.f5_cspm="${script}"</script>`;
  return Buffer.from(html, "latin1");
}

const ANNEX_LINES = ANNEX_ROWS.map((cells) => cells.join(" | "));

export const EXCERPTS = [
  { id: "lc-214-2025-anexo-3", title: "LC 214/2025, Anexo III", anchor: "anexo3", rows: ANNEX_LINES },
  { id: "lc-214-2025-art-141-i", title: "LC 214/2025, art. 141, I", anchor: "art141", rows: [ITEM_141] },
].map(({ rows, ...excerpt }) => ({ ...excerpt, sha256: hashRows(rows), url: `${LAW_URL}#${excerpt.anchor}` }));

export interface FakeNorm {
  readonly code: string;
  readonly name: string;
  readonly date: string;
  readonly devices: readonly string[];
  readonly kind?: string;
  /** Decisão do STF aparece só na lista de dispositivos da ficha. */
  readonly onlyInDevices?: boolean;
}

export const OLD_NORM: FakeNorm = {
  code: "42042119",
  name: "Lei Complementar nº 227 de 13/01/2026",
  date: "13/01/2026",
  devices: ["Art. 142, caput, Inciso 2 ", "Art. 3, § 3 "],
};

export function normsPage(norms: readonly FakeNorm[], identification: object = { tipo: "LCP", numero: "214" }) {
  const listed = norms.filter(({ onlyInDevices }) => onlyInDevices !== true);
  return {
    DetalheDocumento: {
      documentos: {
        documento: [
          {
            identificacao: identification,
            vides: {
              vide: listed.map(({ code, name, date, devices, kind = "Declaração de Alteração Permanente" }) => ({
                codnormaposterior: code,
                nomeNormaPosterior: name,
                datAssinatura: date,
                comentario: kind,
                itens:
                  devices.length === 0
                    ? null
                    : { item: devices.map((dispositivo) => ({ dispositivo, comentario: "Alteração" })) },
              })),
            },
            disps: {
              disp: norms.flatMap(({ code, name, devices }) =>
                devices.map((device) => ({
                  nomeDispositivo: `${device}[Lei Complementar nº 214 de 16/01/2025]`,
                  refs: {
                    ref: [
                      {
                        dispositivo: name,
                        comentario: "Alteração (Declaração de Alteração Permanente)",
                        codNormaPosterior: code,
                      },
                    ],
                  },
                })),
              ),
            },
          },
        ],
      },
    },
  };
}

export const KNOWN_LAW = {
  norms: [
    {
      code: OLD_NORM.code,
      name: OLD_NORM.name,
      date: "2026-01-13",
      related: ["Art. 142, caput, Inciso 2: Alteração"],
    },
  ],
  excerpts: { "lc-214-2025-anexo-3": ANNEX_LINES, "lc-214-2025-art-141-i": [ITEM_141] },
};
