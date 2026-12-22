# Changelog

Todas as mudanças relevantes deste projeto serão documentadas neste arquivo.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e o projeto adota [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não publicado]

## [0.1.1] — A publicar

### Alterado

- **`@audita-reforma/cli`**: normalização do caminho de `bin` em `package.json` (`dist/index.js`, sem prefixo `./`), eliminando o aviso de limpeza de `bin` no `npm publish`.

### Adicionado

- **`TRADEMARK.md`**: diretrizes de uso do nome **Audita Reforma**, domínio e identidade visual separadas da licença MIT do código-fonte.
- **Publicação OIDC**: workflow manual `.github/workflows/publish.yml` com Trusted Publishing (OIDC) e provenance automática no npm via environment `npm-release`, sem token de longa duração.

## [0.1.0] — 2026-12-21

Primeira release pública dos pacotes `@audita-reforma/dados`, `@audita-reforma/core` e `@audita-reforma/cli`, junto com o site de conferência 100% local no navegador (`@audita-reforma/web`), cobrindo **NF-e (modelo 55)**.

### Adicionado

- **`@audita-reforma/dados`**:
  - Tabelas oficiais versionadas do Portal Nacional da NF-e com proveniência completa (URL oficial, versão, data de coleta, `sourceSha256` e `datasetSha256` canônico):
    - `CST` e `cClassTrib` — **IT 2025.002 v1.71** (18 CSTs e 173 classificações tributárias).
    - `cCredPres` — **IT 2025.002 v1.70** (13 códigos de crédito presumido).
  - Representação exata de percentuais em pontos-base inteiros (`bps`, sem ponto flutuante) e verificação de vigência em intervalo fechado `[start, end]` (`isValidAtDate`).
  - Importador reproduzível sem dependências externas e automação semanal via GitHub Actions para detecção de mudanças nas planilhas oficiais (proposta por PR, revisão humana obrigatória).

- **`@audita-reforma/core`**:
  - Parser XML 1.0 seguro e linear sem dependências externas, com bloqueio estrito de DTD/XXE/entidades externas e customizadas, limites explícitos em bytes UTF-8 (`5 MiB`), profundidade, nós e atributos, rejeição de tags relevantes duplicadas e suíte de fuzzing determinístico.
  - Extração estruturada de NF-e (modelo 55), incluindo `<emit>` (`issuer` opcional), `ide/gCompraGov/pRedutor`, `det/imposto/IBSCBS`, `gCredPresOper` e `total/IBSCBSTot`.
  - Aritmética exata com centavos inteiros e `BigInt` (zero float) e percentuais na escala inteira de 4 casas (`10^-4`), recalculando sempre `pAliqEfet`.
  - Regras de conferência **`CR001` a `CR006`** com testes próprios e fundamentação legal verificada na **LC 214/2025 (com redação da LC 227/2026)**, **NT 2025.002 v1.61** e tabelas oficiais (com proveniência do XSD `PL_010i v1.03`):
    - `CR001`: ausência do grupo `IBSCBS` (ou `gIBSCBS` quando o CST exige tributação).
    - `CR002`: `CST` inexistente ou fora de vigência na data de emissão (`dhEmi`).
    - `CR003`: `cClassTrib` inexistente, incompatível com o `CST` ou fora de vigência em `dhEmi`.
    - `CR004`: divergência de alíquota efetiva (`pAliqEfet`) ou de `vCBS` acima de R$ 0,01.
    - `CR005`: divergência de alíquota efetiva ou de `vIBSUF`, `vIBSMun` ou `vIBS` acima de R$ 0,01 (com dedução de `vCredPres` quando `indDeduzCredPres = 1`).
    - `CR006`: divergência entre totalizadores presentes em `total/IBSCBSTot` e a soma exata dos itens.
  - Avisos `NOT_CHECKED` separados de divergências para grupos especiais ainda fora do recálculo automático (sem gerar falsos positivos).
  - API pública incluindo os construtores de fundamentação legal (`buildCr001LegalBasis` a `buildCr006LegalBasis`) e a camada compartilhada de relatório em lote e exportação CSV (`;` + BOM UTF-8 + RFC 4180 + proteção contra *CSV Formula Injection*) e JSON.

- **`@audita-reforma/cli`**:
  - Comando `audita-reforma conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>]`, com inferência de formato pela extensão de `--saida`.
  - Varredura recursiva determinística com limites de segurança (`5 MiB` por XML, `5.000` arquivos e `250 MiB` totais), recusa explícita de `.zip` (`ZIP_NOT_SUPPORTED`) e bloqueio de symlinks/junções fora da pasta informada (`SYMLINK_OUTSIDE_ROOT`).
  - Execução resiliente em lote (arquivo ruim gera linha `erro` sem interromper o restante), soma líquida de diferenças IBS/CBS em `BigInt` sem dupla contagem e códigos de saída `0`, `1` e `2`.

- **`@audita-reforma/web`**:
  - Interface web 100% local no navegador (`apps/web`, Vite + React + TypeScript, sem dependências externas de UI), com CSP rígida em produção (`connect-src 'none'`, sem inline scripts/styles e sem recursos externos).
  - Arrastar/soltar arquivos ou pastas, resumo do lote, filtros por status, detalhe expansível por nota, exportação local em CSV/JSON via `Blob`, identidade visual institucional em pt-BR, seções de conteúdo (`Regras`, `Privacidade`, `Sobre`, `FAQ`, `Contato`), favicon SVG local e folha de estilo de impressão.

- **Segurança e Engenharia**:
  - `SECURITY.md`, modelo de ameaças em `docs/seguranca.md`, hook local anti-segredo (`scripts/check-secrets.mjs`), CI em Node 20/22, CodeQL, Dependency Review, OpenSSF Scorecard, Dependabot (minor/patch) e verificação automatizada dos tarballs (`scripts/check-pack.test.mjs`).
