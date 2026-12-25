import { LIST_PAGES, NOTICES_PAGE, SCHEDULE_PAGE, toFileUrl } from "../scripts/nfe/sources.mjs";

/** Páginas sintéticas com a mesma estrutura das do Portal da NF-e e da Receita Federal. */
export interface ListedFile {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
}

const wrap = (content: string) =>
  `<html><body><a href="https://exemplo.invalid/menu">Tabela da CBS</a><div id="conteudoDinamico">${content}</div><div id="rodape"><a href="https://exemplo.invalid/rodape">IBS</a></div></body></html>`;

export const link = (href: string, title: string, description = "Descrição") =>
  `<p><a target="_blank" href="${href}"><span class="tituloConteudo">${title}</span></a><br /><div>${description}</div></p>`;

const toLinks = (files: readonly ListedFile[]) =>
  files.map(({ id, title, description }) => link(`exibirArquivo.aspx?conteudo=${id}`, title, description)).join("");

export const findPage = (id: string) => LIST_PAGES.find((page) => page.id === id)!;

export function listPage(
  pageId: string,
  current: readonly ListedFile[],
  { expired = [], extra = "" }: { readonly expired?: readonly ListedFile[]; readonly extra?: string } = {},
): string {
  const { currentSection } = findPage(pageId);
  if (currentSection === null) {
    return wrap(toLinks(current) + extra);
  }
  const section = (name: string, content: string) =>
    `<p class="tituloSessao">${name}</p><div class="indentacaoNormal">${content}</div>`;
  return wrap(
    section(currentSection, toLinks(current) + extra) + section("Documentos não vigentes", toLinks(expired)),
  );
}

export interface PortalNotice {
  readonly id: number;
  readonly title: string;
  readonly text?: string;
}

export const noticesPage = (notices: readonly PortalNotice[]) =>
  wrap(
    `${notices
      .map(
        ({ id, title, text = "Texto do aviso." }) =>
          `<div class="divInforme"><a name="${id}"></a><p>24/12/2026 -\n ${title}</p>${text}<br />Assinado por: Secretaria Especial da Receita Federal do Brasil e Comitê Gestor do IBS</div>`,
      )
      .join("")}<div id="paginacao"><b>1 de 9</b></div>`,
  );

export interface ScheduleRow {
  readonly document: string;
  readonly scope: string;
  readonly layout: string;
}

export const schedulePage = (
  sections: Readonly<Record<string, readonly ScheduleRow[]>>,
  intro = "Consulte os prazos.",
) =>
  `<html><body><nav><p>Menu</p></nav><div id="content-core"><style>p { color: red; }</style><h2>Cronograma</h2><p>${intro}</p><nav><a href="#a">01/01/2027</a></nav>${Object.entries(
    sections,
  )
    .map(
      ([date, rows]) =>
        `<section><h3><span>Início</span> ${date}</h3><table><caption>${rows.length} itens</caption><tr><th>Documento</th><th>Operações</th></tr>${rows
          .map(({ document, scope, layout }) => `<tr><th>${document}</th><td>${scope}</td><td>${layout}</td></tr>`)
          .join("")}</table></section>`,
    )
    .join("")}</div><div id="viewlet-below-content"><p>Rodapé</p></div></body></html>`;

export { LIST_PAGES, NOTICES_PAGE, SCHEDULE_PAGE, toFileUrl };
