/** Conteúdo que o navegador não mostra como texto. Nada dentro destes elementos é lido como marcação. */
const HIDDEN_ELEMENTS = new Map(
  ["script", "style", "iframe", "noscript", "noembed", "noframes", "title"].map((name) => [
    name,
    new RegExp(`</${name}(?=[\\s/>])`, "gi"),
  ]),
);

const isLetter = (char) => (char >= "a" && char <= "z") || (char >= "A" && char <= "Z");
const isSpace = (char) => char === " " || char === "\n" || char === "\r" || char === "\t" || char === "\f";

function skipSpaces(html, from) {
  let index = from;
  while (isSpace(html[index])) {
    index += 1;
  }
  return index;
}

/** Fim de um nome ou valor sem aspas: espaço, `>` ou um dos caracteres de `stops`. */
function findEnd(html, from, stops) {
  let index = from;
  while (index < html.length && html[index] !== ">" && !isSpace(html[index]) && !stops.includes(html[index])) {
    index += 1;
  }
  return index;
}

/** Lê a tag a partir do nome. `>` dentro de aspas não a encerra. Tag que não termina devolve null. */
function readTag(html, start) {
  let index = findEnd(html, start, "/");
  const name = html.slice(start, index).toLowerCase();
  const attributes = new Map();
  while (index < html.length) {
    if (html[index] === ">") {
      return { name, attributes, end: index + 1 };
    }
    if (html[index] === "/" || isSpace(html[index])) {
      index += 1;
      continue;
    }
    const nameEnd = findEnd(html, index + 1, "/=");
    const attribute = html.slice(index, nameEnd).toLowerCase();
    let value = "";
    index = skipSpaces(html, nameEnd);
    if (html[index] === "=") {
      const from = skipSpaces(html, index + 1);
      const quote = html[from];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, from + 1);
        if (close === -1) {
          return null;
        }
        value = html.slice(from + 1, close);
        index = close + 1;
      } else {
        index = findEnd(html, from, "");
        value = html.slice(from, index);
      }
    }
    if (!attributes.has(attribute)) {
      attributes.set(attribute, value);
    }
  }
  return null;
}

/** Posição da primeira ocorrência a partir de `from`; sem ocorrência, o fim da página. */
function findNext(html, pattern, from) {
  pattern.lastIndex = from;
  const match = pattern.exec(html);
  return match === null ? { index: html.length, end: html.length } : { index: match.index, end: pattern.lastIndex };
}

/** Comentário, DOCTYPE e outras declarações. `<!-->` já é um comentário completo. */
function findDeclarationEnd(html, start) {
  if (!html.startsWith("<!--", start)) {
    return findNext(html, />/g, start + 2).end;
  }
  const isEmpty = html.startsWith("<!-->", start) || html.startsWith("<!--->", start);
  return isEmpty ? html.indexOf(">", start) + 1 : findNext(html, /--!?>/g, start + 4).end;
}

/**
 * Separa a página em textos e tags numa passagem só, com as regras do navegador. Remover marcação com
 * substituições sucessivas não é seguro: o que sobra de uma remoção pode formar outra tag. Aqui nada é
 * remontado nem lido duas vezes, e o tempo cresce com o tamanho da página, mesmo malformada.
 * As entidades (`&lt;`) ficam como estão, para quem usa o texto.
 *
 * @param {string} html
 * @returns {{ type: string, text?: string, name?: string, attributes?: Map<string, string> }[]}
 */
export function tokenizeHtml(html) {
  const tokens = [];
  let textStart = 0;
  let searchFrom = 0;
  const pushText = (end) => {
    if (end > textStart) {
      tokens.push({ type: "text", text: html.slice(textStart, end) });
    }
  };
  for (;;) {
    const start = html.indexOf("<", searchFrom);
    if (start === -1) {
      pushText(html.length);
      return tokens;
    }
    const isClosing = html[start + 1] === "/";
    const nameStart = start + (isClosing ? 2 : 1);
    const isTag = isLetter(html[nameStart]);
    if (!isTag && !isClosing && html[start + 1] !== "!" && html[start + 1] !== "?") {
      // Sinal de menor no meio do texto.
      searchFrom = start + 1;
      continue;
    }
    pushText(start);
    let end;
    if (isTag) {
      const tag = readTag(html, nameStart);
      if (tag === null) {
        return tokens;
      }
      end = tag.end;
      const hiddenEnd = HIDDEN_ELEMENTS.get(tag.name);
      if (hiddenEnd === undefined) {
        tokens.push({ type: isClosing ? "close" : "open", name: tag.name, attributes: tag.attributes });
      } else if (!isClosing) {
        // A tag de fechamento é lida na próxima volta e também não aparece no resultado.
        end = findNext(html, hiddenEnd, end).index;
      }
    } else {
      end = findDeclarationEnd(html, start);
    }
    textStart = end;
    searchFrom = end;
  }
}
