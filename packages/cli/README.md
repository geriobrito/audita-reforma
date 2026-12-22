# `@audita-reforma/cli`

Interface de linha de comando do **Audita Reforma** para conferência local em lote de arquivos XML de **NF-e (modelo 55)** frente às regras de IBS e CBS da Reforma Tributária (`CR001` a `CR006`).

Nenhum dado fiscal sai da máquina do usuário: toda a leitura, conferência e geração de relatório ocorre offline usando `@audita-reforma/core` e `@audita-reforma/dados`.

- **Site (100% no navegador):** https://auditareforma.com.br/
- **Repositório:** https://github.com/geriobrito/audita-reforma

## Instalação

Requer Node.js `>= 20`.

```bash
# Instalação global
npm install -g @audita-reforma/cli

# Ou execução direta sem instalação global
npx @audita-reforma/cli conferir ./pasta-de-xmls
```

> **Escopo e aviso importante:** esta versão `0.1.0` confere exclusivamente **NF-e (modelo 55)** e recusa arquivos `.zip` (descompacte antes de executar). O Audita Reforma é uma ferramenta open source de apoio à conferência técnica — ele **não substitui a análise do contador** nem a validação oficial da SEFAZ.

## Uso

Após o build do monorepo (`npm run build`), você pode executar diretamente via Node ou pelo binário `audita-reforma`:

```bash
audita-reforma conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>]
```

Ou a partir da raiz do repositório:

```bash
node packages/cli/dist/index.js conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>]
```

### Opções

| Opção | Descrição |
| --- | --- |
| `--formato <texto\|csv\|json>` | Formato da saída. Padrão: `texto` no terminal. |
| `--saida <arquivo>` | Grava o relatório no caminho informado. Se `--formato` for omitido, infere `csv` para `.csv` e `json` para `.json`. |
| `-h`, `--help` | Exibe a ajuda de uso e os códigos de saída. |
| `-v`, `--version` | Exibe a versão da CLI, do núcleo e das tabelas oficiais carregadas. |

## Exemplos reais com `fixtures/`

1. **Conferir todas as fixtures sintéticas no terminal (formato texto):**

```bash
node packages/cli/dist/index.js conferir fixtures
```

2. **Conferir uma única NF-e válida (retorna código de saída `0`):**

```bash
node packages/cli/dist/index.js conferir fixtures/nfe-valida.xml
```

3. **Gerar relatório CSV pronto para Excel em português brasileiro (`;` + BOM UTF-8):**

```bash
node packages/cli/dist/index.js conferir fixtures --saida relatorio.csv
```

4. **Gerar relatório estruturado em JSON:**

```bash
node packages/cli/dist/index.js conferir fixtures --formato json --saida relatorio.json
```

5. **Conferir múltiplos arquivos ou pastas na mesma execução:**

```bash
node packages/cli/dist/index.js conferir fixtures/nfe-valida.xml fixtures/nfe-cr004-cbs-divergente.xml
```

## Classificação por nota

- **`ok`**: XML válido, sem divergências (`CR001`–`CR006`) e sem avisos `NOT_CHECKED`.
- **`divergencias`**: XML válido com uma ou mais divergências apontadas pelas regras `CR001`–`CR006`.
- **`nao_conferido`**: XML válido sem divergências, mas com algo que esta versão não confere: grupos especiais fora do recálculo automático, grupo ausente cuja exigência não pôde ser confirmada, devolução de tributo (`gDevTrib`) anterior à proibição, tags fora do esquema oficial, data de emissão inválida ou alíquota nominal diferente da legal. É também o caso de toda nota tributada emitida a partir de 2027, porque a alíquota da CBS desse período ainda não está nas tabelas embarcadas (avisos `NOT_CHECKED`, exibidos separadamente — nunca contados como divergência).
- **`erro`**: falha individual ao ler, validar ou interpretar o arquivo (XML malformado, payload XXE/DTD bloqueado, arquivo acima do limite ou `.zip` recusado). Um arquivo ruim **não interrompe** o restante do lote.

## Soma das diferenças de IBS e CBS

O resumo final soma, em centavos inteiros (`BigInt`, sem ponto flutuante), a diferença líquida (`encontrado − esperado`) apenas dos achados monetários por item (`CR004` em `IBSCBS.gIBSCBS.gCBS.vCBS` e `CR005` em `IBSCBS.gIBSCBS.vIBS`), evitando dupla contagem entre `vIBSUF`/`vIBSMun`/`vIBS` e sem misturar divergências de totalizador (`CR006`) com a apuração dos itens.

## Códigos de saída

| Código | Significado |
| --- | --- |
| `0` | Lote concluído sem divergências e sem erros de arquivo (`ok` e/ou `nao_conferido`, inclusive pasta vazia). |
| `1` | Lote concluído com ao menos uma nota com divergência (`CR001`–`CR006`) ou arquivo individual com erro (parse, segurança ou ZIP). |
| `2` | Erro de uso (comando/opção inválida), caminho raiz inexistente/ilegível, destino `--saida` inválido ou limite global do lote excedido. |

## Garantias e limites de segurança

- **Tamanho máximo por arquivo**: `5 MiB` por XML (conferido antes e durante a leitura no descritor aberto).
- **Teto por execução**: até `5.000` arquivos e `250 MiB` de volume total por lote.
- **ZIP recusado nesta versão**: arquivos `.zip` não são abertos nem descompactados; geram entrada `erro` com código `ZIP_NOT_SUPPORTED` e orientação clara.
- **Proteção contra symlinks externos**: links simbólicos (e junções de diretório) que apontem para fora da pasta informada nunca são seguidos (`SYMLINK_OUTSIDE_ROOT`).
- **CSV seguro**: escapamento conforme RFC 4180 (`;` e aspas dobradas) e mitigação contra *CSV Formula Injection* em textos vindos do XML (`=`, `+`, `-`, `@`, tab e quebra de linha prefixados com apóstrofo).
- **Sem rede e sem dependências externas**: utiliza apenas `node:fs`, `node:path` e os pacotes locais do monorepo.
