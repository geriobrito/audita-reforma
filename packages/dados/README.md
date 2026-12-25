# `@audita-reforma/dados`

Pacote de tabelas oficiais versionadas do IBS e da CBS para o **Audita Reforma**, com proveniência completa, vigência por código e verificação criptográfica de integridade.

Nenhum código, descrição, percentual ou base legal é inventado: todos os arquivos em `src/generated/` são gerados diretamente a partir das planilhas oficiais publicadas pelo **Portal Nacional da NF-e** (usadas na conferência de NF-e modelo 55 e de NFS-e nacional). Os poucos dados que vêm do texto de um ato ou da lei são transcritos, com a fonte registrada.

- **Site (100% no navegador):** https://auditareforma.com.br/
- **Repositório:** https://github.com/geriobrito/audita-reforma

## Instalação

```bash
npm install @audita-reforma/dados
```

Requer Node.js `>= 20` (ESM).

## Exemplo mínimo de uso

```ts
import {
  findClassTrib,
  findCst,
  getManifest,
  isValidAtDate,
} from "@audita-reforma/dados";

const cst = findCst("200");
const classTrib = findClassTrib("200030");

console.log(cst?.description);
console.log(classTrib?.reductionIbsBps); // 6000 (60,00% em bps inteiros)
console.log(classTrib ? isValidAtDate(classTrib.validity, "2027-01-15") : false);
console.log(getManifest().entries.map((e) => `${e.table}: ${e.documentVersion}`));
```

> **Aviso importante:** o Audita Reforma é uma ferramenta open source de apoio à conferência técnica de documentos fiscais (NF-e modelo 55 e NFS-e nacional nesta versão). Ele não substitui a análise do contador, a legislação vigente nem a validação oficial da SEFAZ.

## Fontes oficiais vigentes

| Tabela | Arquivo oficial | Versão | Publicação | Registros | URL oficial | SHA-256 (`sourceSha256`) |
| --- | --- | --- | --- | --- | --- | --- |
| `cst` | `IT 2025.002 v.1.80 - cClassTrib.xlsx` (aba `CST 2026-09-01`) | `IT 2025.002 v1.80` | `2026-12-23` | `18` | `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=twJ9haV4jgE=` | `7b6808ad24ef7fb97731cfac012cf12d486a4da4190e44269313b2ba0c4e017c` |
| `cClassTrib` | `IT 2025.002 v.1.80 - cClassTrib.xlsx` (aba `cClass 2026-12-01`) | `IT 2025.002 v1.80` | `2026-12-23` | `182` | `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=twJ9haV4jgE=` | `7b6808ad24ef7fb97731cfac012cf12d486a4da4190e44269313b2ba0c4e017c` |
| `cCredPres` | `IT 2025.002 v.1.70 - cCredPres.xlsx` (aba `cCredPres`) | `IT 2025.002 v1.70` | `2026-10-01` | `13` | `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=2fJ9V18v0U8=` | `5afee01483e532b342700f8c2786f95ba6cf91a4e23ceccfbeb34bf1afef9ee1` |
| `pCBS` | `IT 2026.002 v.2.00 - Aliquotas da CBS.xlsx` (aba `Planilha1`) | `IT 2026.002 v2.00` | `2026-12-24` | `2` | `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=bCVPiKuPsfA=` | `f27db0f330cb1aff747b52e49a434a7429dc18b3f650b4c1c401b02b4bbc1765` |
| `pRedutor` | `IT 2026.005 v.1.00 - Redutor de Compras Governamentais para CBS.xlsx` (aba `Planilha1`) | `IT 2026.005 v1.00` | `2026-12-24` | `1` | `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=mrOJwZZAufQ=` | `fa085c32eead3827c1b46fb0676a954bffa5d3c43ad393ae2f1fc8007d7bde1e` |

Verificação cruzada: na v1.71, os 18 CSTs e 173 cClassTribs coincidiam integralmente com o Portal DF-e / Conformidade Fácil SVRS (`https://dfe-portal.svrs.rs.gov.br/CFF/ClassificacaoTributaria`). Em 24/12/2026, esse portal ainda não trazia os 9 códigos novos da v1.80: o Informe Técnico dá aos autorizadores até 04/01/2027 para carregá-la.

### O que as tabelas da CBS por ano trazem

- **Alíquota (`pCBS`):** 0,9% em 2026 e 10,4% em 2027. Não traz IBS nem 2028. O Informe Técnico ressalva que os 10,4% não valem para os combustíveis do regime específico (LC 214/2025, arts. 172 a 180); a planilha não traz essa ressalva. `findCbsRate(data)` devolve a linha do ano, e `rateBps` é `null` quando a tabela não traz número.
- **Redutor de compra governamental (`pRedutor`):** 39,7% em 2027. A planilha só informa o ano de início. O pacote encerra a vigência em 31/12 do mesmo ano, porque o redutor é fixado por exercício (arts. 370 e 472). `findGovPurchaseReduction(data)` devolve a linha do ano.

Testes comparam as duas tabelas com a Resolução do Senado Federal (na alíquota, a referência menos 0,1 ponto) e falham se um dia divergirem.

## Atos transcritos do Diário Oficial

Alguns valores não vêm de planilha, e sim do texto de um ato. Eles são transcritos à mão em `src/legal-acts.ts`, e o ato fica registrado em `getManifest().legalActs`, com publicação, endereço oficial, data de coleta e SHA-256 do PDF da página. O PDF não é versionado.

| Ato | Publicação | Valores | URL oficial | SHA-256 (`sourceSha256`) |
| --- | --- | --- | --- | --- |
| Resolução do Senado Federal nº 61, de 2026 | DOU nº 233, de 11/12/2026, Seção 1, p. 4 | Exercício de 2027: alíquota de referência da CBS de 10,5% (art. 1º) e redutor de 39,7% nas compras governamentais (art. 2º) | `https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?jornal=515&pagina=4&data=11/12/2026&captchafield=firstAccess` | `2efb248b2e4ce04d5e0fdc77040f28aa29f28273c56984e35748f449c6d970de` |

`findCbsReference(data)` devolve os valores do exercício da data informada. A alíquota de referência ainda não é a que vai na nota: em 2027 e 2028, a LC 214/2025, art. 347, manda reduzi-la em 0,1 ponto percentual.

A automação semanal não acompanha esses atos.

## Listas de NBS da LC 214/2025

A lei liga alguns `cClassTrib` de redução a códigos da NBS. `src/nbs-lists.ts` transcreve essas listas da [redação consolidada no Planalto](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm), com a grafia da lei.

| `cClassTrib` | Trecho | Lista (`coverage`) | Serviços sem NBS na lei |
| --- | --- | --- | --- |
| `200028` | art. 129 e [Anexo II](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo2) | `partial` | item 9 |
| `200029` | art. 130 e [Anexo III](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo3) | `closed` | nenhum |
| `200038` | art. 138 e [Anexo IX](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo9) | `partial` | item 34 |
| `200039` | art. 139 e [Anexo X](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo10) | `partial` | itens 49 a 54 |
| `200041` | [art. 141, I](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#art141) | `closed` | nenhum |
| `200043` e `200044` | art. 142 e [Anexo XI](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo11) | `partial` | itens 1.6, 1.7 e 1.10 a 1.12 |

- **`closed`:** todo serviço da lista tem NBS. Um código fora dela não combina com o `cClassTrib`.
- **`partial`:** há serviço sem NBS. Um código fora da lista não prova nada.
- **Fora das listas:** as mercadorias (NCM) dos Anexos IX, X e XI, que não vão na NFS-e, e os itens vetados do Anexo XI.
- **Funções:** `findNbsList(cClassTrib, data)` devolve a lista vigente, e `isNbsInList(lista, nbs)` recebe a NBS com os nove dígitos do XML. Código da lei com menos dígitos, como `1.2302`, vale para todos os que começam por ele.
- **Proveniência:** `getManifest().legalExcerpts` traz, para cada lista, o endereço com a âncora do trecho, a data da coleta, o `datasetSha256` e o `excerptSha256`. Este último é o hash do texto do trecho, e não o da página, que muda a cada acesso. A forma de calcular está em `LegalExcerptEntry`, em `src/types.ts`.

A automação semanal também não acompanha a lei.

## Semântica de vigência (`ValidityPeriod` e `isValidAtDate`)

As datas `start` (`dIniVig` / `dIniVigCBS` / `dIniVigIBS`) e `end` (`dFimVig` / `dFimVigCBS` / `dFimVigIBS`) seguem o formato calendário ISO `YYYY-MM-DD` com **intervalo fechado `[start, end]`** (padrão das tabelas DF-e do IT/NT 2025.002):

- `start` é **inclusivo**: o código é válido a partir dessa data (`isoDate >= start`). Se `null`, não há restrição inicial.
- `end` é **inclusivo**: representa o último dia de vigência (`isoDate <= end`). A partir do dia seguinte (`isoDate > end`), a vigência está encerrada. Se `null`, não há data de término definida.

**Caso real na v1.80 (`220001`–`220003`)**: esses três códigos de incorporação imobiliária possuem `start: "2026-01-01"` e `end: "2026-01-01"` na planilha oficial. Com intervalo fechado `[start, end]`:
- `"2025-12-31"` → `false`
- `"2026-01-01"` → `true`
- `"2026-01-02"` → `false`

## Representação de percentuais (sem float)

- `reductionIbsBps`, `reductionCbsBps`, `cbsFixedRateBps`, `ibsFixedRateBps`, `rateBps`, `reductionBps`, `referenceRateBps` e `govPurchaseReductionBps` usam **pontos-base inteiros (`bps`)** de `0` a `10000`, onde `100 bps = 1%` (`60% = 6000`, `7% = 700`, `7,5% = 750`, `100% = 10000`).
- Nas tabelas da CBS por ano, `rateText` e `reductionText` preservam o texto bruto da célula oficial.
- Em `cCredPres`, `cbsRateRule` e `ibsRateRule` preservam sempre o valor bruto vindo da célula oficial; `cbsFixedRateBps` e `ibsFixedRateBps` só são preenchidos quando a célula traz uma alíquota fixa numérica única e inequívoca (normalizando artefatos binários de float do Excel como `7.0000000000000007E-2` → `700` e `7.4999999999999997E-2` → `750`).

## Algoritmo exato do `datasetSha256`

Cada entrada do manifesto (`DATA_MANIFEST.entries`) traz dois hashes SHA-256 em hexadecimal minúsculo (64 caracteres):

1. **`sourceSha256`**: SHA-256 dos bytes exatos do arquivo `.xlsx` original baixado do Portal Nacional da NF-e.
2. **`datasetSha256`**: SHA-256 da serialização JSON canônica da respectiva lista gerada (`CST_ENTRIES`, `CLASS_TRIB_ENTRIES`, `CRED_PRES_ENTRIES`, `CBS_RATE_ENTRIES` ou `GOV_PURCHASE_REDUCTION_ENTRIES`), calculado conforme as regras abaixo:
   - **Ordenação da lista**: os registros já são ordenados crescentemente por `code` ou, em `CBS_RATE_ENTRIES` e `GOV_PURCHASE_REDUCTION_ENTRIES`, por `year` (`localeCompare` padrão em dígitos ASCII, equivalente à ordem lexicográfica crescente). A ordem dos arrays não é alterada durante a serialização.
   - **Ordenação recursiva de chaves**: para todo objeto (em qualquer nível de profundidade), as propriedades com valor diferente de `undefined` têm suas chaves ordenadas lexicograficamente por code units UTF-16 (`Array.prototype.sort()` sem locale — equivalente a ordem ASCII para todas as chaves do schema).
   - **Separadores**: JSON compacto produzido por `JSON.stringify` sem espaços nem quebras de linha adicionais (equivalente a `separators=(",", ":")` e `ensure_ascii=False` em Python).
   - **Codificação**: UTF-8 sem BOM.
   - **Digest**: SHA-256 sobre os bytes UTF-8 resultantes, formatado em hexadecimal minúsculo.

### Reprodução independente em Python

```python
import hashlib, json

def canonical_sha256(records):
    payload = json.dumps(records, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
```

## Como reimportar ou auditar a partir das fontes oficiais

Os scripts em `packages/dados/scripts/` não usam nenhuma dependência npm externa (implementam leitura OOXML/ZIP em Node.js puro com limites contra *zip bomb*, *zip slip* e XXE).

- **Verificar se houve mudança nas URLs oficiais ou versão nova na listagem do Portal** (somente leitura):
  ```bash
  npm run check:dados
  ```
- **Reimportar direto do Portal Nacional da NF-e** (a partir da raiz do monorepo):
  ```bash
  npm run sync:dados
  ```
- **Verificar reprodutibilidade byte a byte** contra as fontes oficiais (falha se qualquer arquivo gerado divergir):
  ```bash
  npm run verify:dados
  ```
- **Auditoria offline** a partir de cópias locais das planilhas oficiais (mantendo os nomes oficiais dos arquivos):
  ```bash
  npm run import --workspace=@audita-reforma/dados -- --from-dir /caminho/das/planilhas
  ```

> **Nota sobre TLS e CA pinado**: o certificado atual do Portal Nacional da NF-e (`www.nfe.fazenda.gov.br`) usa a cadeia Let's Encrypt Generation Y (`YR2` → `ISRG Root YR`) sem enviar o cross-sign para `ISRG Root X1`. Para verificação TLS estrita e determinística em qualquer ambiente (inclusive runners `ubuntu-latest`), versionamos os certificados raiz públicos oficiais da ISRG em [`certs/isrg-roots.pem`](./certs/isrg-roots.pem) (proveniência e fingerprints SHA-256 documentados em [`certs/README.md`](./certs/README.md) e verificados em `npm test`). O workflow define `NODE_EXTRA_CA_CERTS=packages/dados/certs/isrg-roots.pem` e o downloader (`scripts/download.mjs`) aplica retry com backoff exponencial (3 tentativas) e fallback para `curl --cacert packages/dados/certs/isrg-roots.pem` sem shell — sempre com TLS estrito ativado.

## Automação semanal e limites

O workflow `.github/workflows/atualiza-tabelas.yml` roda toda segunda-feira às **08:00 (horário de Cuiabá / 12:00 UTC)** e também aceita disparo manual (`workflow_dispatch`):

- **Sem mudança**: o job `check` roda apenas com `permissions: contents: read`, compara o `sourceSha256` das URLs fixas com o manifesto versionado e encerra verde e silencioso (sem PR e sem issue).
- **Com mudança**: o job `propose-update` executa o importador oficial, valida `build`, `typecheck`, `lint` e `test`, atualiza a branch `bot/atualiza-tabelas` com `--force-with-lease` e abre (ou atualiza) um único PR contendo hashes antigo/novo e resumo legível de códigos incluídos, removidos e alterados. Nada entra na `main` automaticamente.
- **Checks no PR do robô**: como o PR é aberto com o `GITHUB_TOKEN` padrão (sem PAT nem segredo adicional), o GitHub não dispara CI e CodeQL automaticamente por proteção anti-recursão. O mantenedor deve **fechar e reabrir o PR** para acionar os checks obrigatórios do ruleset antes de revisar e mergear.
- **Em caso de falha** (fonte indisponível, erro de hash/parse ou falha nos testes): nenhum PR parcial é aberto e o job `report-failure` abre ou atualiza uma única issue de alerta (`[bot] Falha ao verificar tabelas oficiais IBS/CBS`) com o link dos logs, sem spam.
- **Versão nova em endereço novo**: o Portal publica cada versão em outro endereço e passa a anterior para "Vigência expirada". O job `check-listing` lê a página Documentos > Diversos e, quando um arquivo do catálogo sai de "Vigentes" ou surge uma tabela de alíquotas de IBS/CBS desconhecida, o job `report-new-version` abre ou atualiza uma única issue (`[bot] Versão nova de tabela oficial IBS/CBS no Portal da NF-e`) com o endereço, o tamanho e o SHA-256 de cada arquivo novo. O conteúdo não é aberto nem gravado.
- **Só o domínio oficial**: o robô baixa apenas de `https://www.nfe.fazenda.gov.br/`, recusa redirecionamento para outro endereço e interrompe o download que passa do limite (10 MB por arquivo, 2 MB na listagem). Link de "Vigentes" que cita IBS ou CBS e sai desse domínio vira aviso na issue e no PR do robô, e nunca é baixado.
- **Limite**: o robô só avisa da versão nova. A conferência e a atualização de `packages/dados/scripts/sources.mjs` (seguida de `npm run sync:dados`) continuam humanas.

### Fontes da NFS-e nacional

O workflow `.github/workflows/atualiza-fontes-nfse.yml` roda no mesmo horário, sem depender do robô da NF-e. Ele só avisa: nenhuma regra, tabela ou documento é alterado.

- **O que confere:** tamanho e SHA-256 dos documentos registrados em `docs/fontes-nfse.md`, texto dos comunicados citados lá, cronograma das releases da NT 009, arquivos novos nas pastas técnicas e notícias novas do portal. Os arquivos não são abertos.
- **De onde lê:** só de `https://www.gov.br/nfse/` e `https://www.cgibs.gov.br/upload/arquivos/`, também nos redirecionamentos. As páginas são lidas pela API pública do portal (`/nfse/++api++/`), em JSON. Outro link é ignorado e listado no resumo da execução.
- **Mudança:** abre ou atualiza a issue `[bot] Mudança nas fontes oficiais da NFS-e nacional`. Cada mudança tem impressão digital gravada no texto da issue, e só conteúdo inédito gera comentário. Quem fecha é o mantenedor. Notícia sem termo ligado ao leiaute, como IBS, CBS, nota técnica, release ou Simples Nacional, fica só no resumo.
- **Release:** implantação, mudança de data, release nova e prazo vencido sem confirmação contam como mudança. Data ou situação em formato desconhecido conta como falha de leitura.
- **Falha de acesso ou de leitura:** vai para outra issue, `[bot] Falha de acesso às fontes oficiais da NFS-e nacional`. O robô a fecha só quando uma execução completa lê e reconhece todas as fontes.
- **Limites:** até 5 tentativas por arquivo, de 15 segundos cada, com espera progressiva e no máximo 75 segundos por arquivo e 4 minutos por domínio. Depois de 5 minutos, uma segunda rodada repete só o que falhou. O teto é de 20 MB por documento e 2 MB por página.
- **Fora do alcance:** ato novo no site do CGIBS só aparece se o portal da NFS-e o noticiar. Arquivo conhecido, mas sem hash em `docs/fontes-nfse.md`, não é comparado.

Para registrar uma mudança já revisada, atualize `docs/fontes-nfse.md` e rode `npm run sync:nfse --workspace=@audita-reforma/dados`. O comando regrava `scripts/nfse/known-files.json` com tudo o que está no portal naquele momento: revise cada linha do diff, porque o que entra na lista deixa de gerar aviso. Para conferir sem gravar, use `npm run check:nfse --workspace=@audita-reforma/dados`.
