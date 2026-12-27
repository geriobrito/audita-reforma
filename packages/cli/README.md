# `@audita-reforma/cli`

Interface de linha de comando do **Audita Reforma** para conferência local em lote de arquivos XML de **NF-e (modelo 55)**, regras `CR001` a `CR007`, e de **NFS-e do padrão nacional**, regras `CR101` a `CR109`, frente ao IBS e à CBS da Reforma Tributária.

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

> **Escopo e aviso importante:** esta versão confere **NF-e (modelo 55)** e **NFS-e do padrão nacional** (leiautes 1.01 e 1.02, prestador do regime regular e competência até 31/12/2026) e recusa arquivos `.zip` (descompacte antes de executar). O Audita Reforma é uma ferramenta open source de apoio à conferência técnica — ele **não substitui a análise do contador** nem a validação oficial da SEFAZ.

## Uso

Após o build do monorepo (`npm run build`), você pode executar diretamente via Node ou pelo binário `audita-reforma`:

```bash
audita-reforma conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>] [--contexto <arquivo.json>]
```

Ou a partir da raiz do repositório:

```bash
node packages/cli/dist/index.js conferir <pasta-ou-arquivos...> [--formato texto|csv|json] [--saida <arquivo>] [--contexto <arquivo.json>]
```

### Opções

| Opção | Descrição |
| --- | --- |
| `--formato <texto\|csv\|json>` | Formato da saída. Padrão: `texto` no terminal. |
| `--saida <arquivo>` | Grava o relatório no caminho informado. Se `--formato` for omitido, infere `csv` para `.csv` e `json` para `.json`. |
| `--contexto <arquivo.json>` | Usa respostas suas sobre o que o XML não traz. Veja [Contexto confirmado](#contexto-confirmado). |
| `-h`, `--help` | Exibe a ajuda de uso e os códigos de saída. |
| `-v`, `--version` | Exibe a versão da CLI, do núcleo e das tabelas oficiais carregadas. |

## Exemplos reais com `fixtures/`

1. **Conferir todas as fixtures sintéticas no terminal (formato texto):**

```bash
node packages/cli/dist/index.js conferir fixtures
```

2. **Conferir uma única nota válida (retorna código de saída `0`):**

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

## Contexto confirmado

Algumas notas saem como não conferidas porque o XML não traz um dado, como o regime do emitente. Com `--contexto`, você responde a essas dúvidas em um arquivo JSON:

```json
{
  "schemaVersion": 1,
  "confirmations": [
    {
      "question": "issuerRegime",
      "answer": "regular",
      "scope": { "issuerTaxId": "00.000.000/0001-91", "year": 2026, "firstMonth": 10, "lastMonth": 12 }
    },
    {
      "question": "digitalPlatform",
      "answer": "none",
      "scope": { "files": ["fixtures/nfse-sem-destaque-com-intermediario.xml"] }
    }
  ]
}
```

```bash
audita-reforma conferir fixtures --contexto respostas.json
```

| `question` | Pergunta | `answer` |
| --- | --- | --- |
| `issuerRegime` | Qual era o regime deste emitente no período? | `regular` (regime regular), `simplesInDas` (Simples, com IBS e CBS no DAS), `simplesRegularOption` (Simples, com IBS e CBS no regime regular), `simplesAboveSublimit` (Simples, acima do sublimite) ou `mei` |
| `specificRegime` | O serviço é de regime específico registrado na DeRE? | `none` (não), `intermediationOnly` (só intermediação, assessoria ou consultoria), `bankingCorrespondent` (correspondente registrado no Banco Central) ou `dere` (sim) |
| `digitalPlatform` | Houve plataforma digital na operação? | `none` (não houve) ou `present` (houve, ou o emitente é a plataforma) |
| `pisCofins` | O que vale para o PIS e a Cofins da operação? | `none` (não há), `asDeclared` (os valores da nota são os devidos) ou `notInNote` (há, mas o valor certo não está na nota) |

Todas aceitam `unknown` (não sei), que vale o mesmo que não responder. O texto completo das perguntas, quando cada uma faz diferença e as fontes estão em [docs/contexto-confirmado.md](https://github.com/geriobrito/audita-reforma/blob/main/docs/contexto-confirmado.md#3-perguntas).

**Alcance (`scope`)**

- **Regime:** vale para um CNPJ ou CPF, em meses do mesmo ano. Na NF-e conta a data de emissão; na NFS-e, a competência.
- **Demais perguntas:** valem só para as notas em `files`, com o caminho como aparece no relatório.
- **Regime por nota:** use `files` só se a nota não traz CNPJ nem CPF válido do emitente.

**O que a resposta faz**

- **Não retira erro.** Ela só atua no que sairia como não conferido, e pode revelar uma divergência.
- **A nota prevalece.** Resposta que contradiz o XML vira aviso, fora do impacto em reais.
- **Fica identificada no relatório** como informação sua, e não da nota:

```text
  Confirmado pelo usuário (1):
    - Nesta nota, houve plataforma digital na operação? Não houve plataforma digital
      Efeito: resolveu a dúvida desta pergunta
```

**Quando o arquivo é recusado**

A CLI confere o arquivo inteiro antes das notas. Se houver problema, ela diz onde está, termina com o código `2` e não gera relatório. São recusados:

- JSON inválido ou fora de UTF-8, e arquivo acima de `2 MiB`;
- mais de `1.000` respostas, ou de `5.000` notas em uma resposta;
- campo, pergunta ou resposta desconhecida, campo faltando e campo repetido;
- duas respostas para a mesma pergunta e a mesma nota, ou para o mesmo emitente e mês, mesmo que iguais;
- nota citada que não está entre os arquivos conferidos.

Se uma resposta não atingir nenhuma nota, por causa do CNPJ ou do período, a CLI avisa em `stderr`, e o relatório sai normalmente. O arquivo é lido só na sua máquina e nada dele é enviado.

## Classificação por nota

- **`ok`**: XML válido, sem divergências, sem avisos e sem parte não conferida.
- **`divergencias`**: XML válido com uma ou mais divergências apontadas pelas regras.
- **`nao_conferido`**: XML válido sem divergências, mas com aviso ou com parte não conferida. O relatório separa os dois.
  - **Não conferido** é falta de dado ou de fonte, sem dizer nada contra a nota: grupos especiais fora do recálculo automático, grupo ausente cuja exigência não pôde ser confirmada, devolução de tributo (`gDevTrib`) anterior à proibição, percentual de diferimento (`pDif`), que não tem fonte oficial para comparar, redução da base (`gRedBC`), que depende da nota de aquisição do bem, percentuais e valores do Simples Nacional (`gTribSN`), que dependem da receita de 12 meses, tags fora do esquema oficial, data de emissão inválida ou alíquota diferente em nota de homologação de 2026 ou dispensada pela NT. É também o caso das notas tributadas de janeiro e fevereiro de 2027, cujo calendário está em discussão no STF: o acordo homologado adia a cobrança para 01/03/2027, mas depende de referendo do plenário, e a alíquota do bimestre aguarda ato da Receita Federal e do CGIBS. O mesmo vale para as notas tributadas a partir de 2028, porque a alíquota da CBS ainda não foi publicada. Na NFS-e, são as notas fora do escopo (Simples Nacional, MEI, competência de 2027 em diante e casos especiais), a falta do destaque quando a exigência é incerta, a base de cálculo que não dá para recompor e a NBS que não pôde ser comparada com o `cClassTrib`.
  - **Aviso** é algo na nota que contraria uma orientação oficial ou não combina com outro dado dela, sem base para erro. É o caso da NF-e de MEI ou de ajuste com o grupo `IBSCBS` (o conteúdo dele e os totais não são conferidos nem entram nas somas de diferença), da alíquota nominal que diverge sem ser erro (nota de 2025, IBS a partir de 2027, compra governamental a partir de 2027 e nota de 2026 com a alíquota de 2027; é erro da `CR007` a divergência em nota de 2026 e, na CBS, também de 01/03 a 31/12/2027), da NF-e anterior a 01/01/2026 ou sem data de emissão válida, em que a divergência de grupos, códigos, cálculo ou totais é só aviso, do CST ou `cClassTrib` fora de vigência, dos totais `vBCIBSCBS` e `vCredPresCondSus` e, na NFS-e, do total da nota (`vTotNF`) e da NBS que não combina com o `cClassTrib` (`CR109`).

  Nenhum dos dois conta como divergência. A lista completa está no [README do núcleo](https://github.com/geriobrito/audita-reforma/blob/main/packages/core/README.md).
- **`erro`**: falha individual ao ler, validar ou interpretar o arquivo (XML malformado, payload XXE/DTD bloqueado, arquivo acima do limite ou `.zip` recusado) ou arquivo que não é NF-e modelo 55 nem NFS-e nacional. Um arquivo ruim **não interrompe** o restante do lote.

Quando o arquivo é outro documento, o relatório diz qual, sem o código do erro. O CSV e o JSON mantêm o código (`XML_NOT_NFE` ou `XML_UNSUPPORTED_MODEL`):

```text
  Não conferido: Este arquivo é uma NFC-e (nota fiscal de consumidor), modelo 65. O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo.
```

## Impacto das divergências em reais

O resumo final começa pelo impacto: a diferença entre o destacado nas notas e o recalculado pelas regras, com IBS, CBS e total. Não indica economia nem crédito. Exemplo:

```text
RESUMO FINAL
  Impacto das divergências
             Líquida  Absoluta
    IBS     +R$ 1,66   R$ 4,06
    CBS    +R$ 30,22  R$ 69,82
    Total  +R$ 31,88  R$ 73,88
  Na soma líquida, as notas destacaram R$ 31,88 a mais que o recalculado.
```

Logo abaixo, o resumo avisa quando o número pode estar incompleto: notas não conferidas, no todo ou em parte, arquivos com erro e divergências que não entram na soma, como grupo ausente, código inválido, total divergente, alíquota nominal errada ou base de cálculo da NFS-e.

A soma é das diferenças (`encontrado − esperado`) no valor do imposto, por item na NF-e e por nota na NFS-e, em centavos inteiros (`BigInt`, sem ponto flutuante):

- **CBS**: `vCBS` (`CR004` e `CR104`).
- **IBS**: `vIBSUF`, `vIBSMun` e `vIBS` (`CR005`) e, na NFS-e, `vIBSUF`, `vIBSMun` e `vIBSTot` (`CR105` e `CR106`). Não há dupla contagem: o total é conferido contra as parcelas declaradas na nota, então só entra na soma o erro próprio dele.
- **Líquida e absoluta**: na líquida, diferenças a mais e a menos se compensam (+5,00 e −5,00 dão 0,00); a absoluta soma os valores sem sinal (10,00).
- **Nota repetida**: se a mesma chave de acesso aparece em mais de um arquivo, só o primeiro entra na soma. Os demais continuam na lista e nos contadores, sinalizados como repetidos, com alerta se o resultado da conferência for diferente.

O recálculo usa a base e a alíquota informadas na nota. Só entram na soma as divergências: a diferença de um achado que é aviso, como a de uma nota de 2025, aparece na nota, mas não no impacto. Diferenças em `vDif`, nos totalizadores da NF-e (`CR006`), no total da NFS-e (`vTotNF`), na alíquota nominal (`CR007` e `CR107`), na base da NFS-e (`CR108`) e na NBS (`CR109`) não entram na soma.

## Formato dos relatórios

As divergências vêm agrupadas por causa: a mesma falha em vários campos do item, como a falta da redução de alíquota na CBS e no IBS, é uma causa só, com todos os campos e o valor do imposto que ela muda. Problemas sem relação conhecida ficam em causas separadas. O número de divergências continua sendo o de achados. O achado que é só aviso, como `IBSCBS` em nota de ajuste ou código fora de vigência, tem contagem à parte: `Divergências (1) e avisos (1), em 2 causas:`.

Cada achado e cada aviso traz uma linha "O que fazer": a correção, no achado, ou o que conferir, no aviso. O texto parte só dos dados da nota e não substitui a análise do contador. Exemplo:

```text
  Divergências (2), em 1 causa:
    Causa 1 — Diferimento não admitido pelo CST | Item 1 | erro
      Diferença entre o destacado e o recalculado: CBS -R$ 9,00
      - [CR004] Campo: IBSCBS.gIBSCBS.gCBS.gDif
        (mensagem, valores, o que fazer e fundamentação deste campo)
      - [CR004] Campo: IBSCBS.gIBSCBS.gCBS.vCBS
        Mensagem: Item 1: valor da CBS (R$ 0,00) diverge do recalculado (R$ 9,00) em R$ 9,00, acima da tolerância de R$ 0,01.
        Esperado: R$ 9,00 | Encontrado: R$ 0,00 | Diferença: -R$ 9,00
        O que fazer: Confira a base e a alíquota do item. Se estiverem certas, corrija o valor da CBS (vCBS) para R$ 9,00.
        Fundamentação: CR004-2
```

- **"A regra aceita"** aparece no lugar de "Esperado" em CST, cClassTrib e NBS (`CR002`, `CR003`, `CR102`, `CR103` e `CR109`): a tabela oficial ou a lei diz o que é aceito, mas não qual código a operação deveria ter.
- **"Não se aplica"** na diferença: o campo não tem diferença em reais, como grupo ausente, código ou percentual.
- **"Rejeição prevista"**: o código que a nota técnica ou o Anexo I da NFS-e prevê para o problema, com a situação dele na data de emissão, como em `Rejeição prevista: 1041 (NT 2025.002 v1.62, regra UB35-10), em produção desde 10/11/2025`. Não quer dizer que a nota foi ou será rejeitada. A linha não aparece quando nenhuma rejeição foi encontrada, nem quando o valor do imposto fecha com a redução e o diferimento informados na nota, embora eles estejam errados: a rejeição, nesse caso, é a deles.
- **"Aviso" ou "Não conferido" dentro da causa**: o que decorre daquela divergência. O restante vem depois das causas, em dois blocos, e o que estiver vazio não aparece:

```text
  Avisos (2):
    - Item 1 (pIBSUF): (mensagem)
      O que fazer: (o que conferir)
    - Item 1 (pIBSMun): (mensagem)
      O que fazer: (o que conferir)
  Não conferido (1):
    - Item 1 (gTribCompraGov): (mensagem)
      O que fazer: (o que conferir)
```

- **"Outros avisos"** é o título do primeiro bloco quando a nota já tem, nas causas, achado que é aviso.
- A soma das causas é o impacto da nota. Se a nota tiver ocorrências sem detalhe, por causa do limite do lote, a diferença por causa não é mostrada.

A fundamentação legal de cada achado aparece como código (ex.: `CR004-1`), e o texto completo vem uma única vez, no fim do relatório.

- **CSV**: todo campo textual vem entre aspas. A coluna `tipo_registro` diz o que a linha traz: `divergencia`, `aviso`, `ok`, `erro`, `nota_repetida`, `detalhes_omitidos` ou `fundamentacao` (a legenda, no fim do arquivo). Em `aviso`, `severidade` é `warning` no achado que é aviso e `info` no que não foi conferido. A coluna `repetida_de` traz o primeiro arquivo com a mesma chave: para somar na planilha sem duplicar, filtre as linhas em que ela está vazia. A coluna `o_que_fazer` só vem preenchida em `divergencia` e `aviso`. `tipo_documento` (`NF-e` ou `NFS-e`) e `data_competencia` (só na NFS-e) identificam o documento. `causa` traz o número da causa na nota: linhas do mesmo arquivo com o mesmo número são um problema só. `rejeicao` traz o código da rejeição prevista, com a fonte, e `situacao_rejeicao` é `ativa`, `ainda_nao_ativa`, `sem_data` ou `fontes_divergem`. `natureza` separa `divergencia`, `aviso` e `nao_conferido`, e fica vazia nas linhas que não são ocorrência. Com `--contexto`, e só se alguma nota tiver resposta, entram no fim `contexto_confirmado` (pergunta e resposta) e `efeito_contexto` (`aplicada`, `conflito` ou `sem_efeito`); se houver mais de uma resposta, elas vêm na mesma ordem nas duas colunas, separadas por ` | `. Coluna nova entra sempre no fim.
- **JSON** (`schemaVersion: 2`): cada achado traz `severity` (`error` ou `warning`) e `legalBasisId`, e o objeto `legalBases` traz o texto e a proveniência de cada código. Achados e avisos trazem o que fazer em `action`. Em cada item de `notices`, `kind` é `warning` (aviso) ou `unchecked` (não conferido). `rejection` traz a rejeição prevista para o achado, ou `null`: `code`, `rule` (`null` na NFS-e), `source`, `status` (`active`, `inactive`, `undated` ou `conflicting`) e `productionSince` (`AAAA-MM-DD` ou `null`). `document.type` e `document.competenceDate` trazem o tipo e a competência. `causes` agrupa os achados da nota: `findingIndexes` e `noticeIndexes` são as posições, a partir de 0, em `findings` e `notices`, e `impact` é a parte da causa na soma da nota, ou `null` quando ela não entra na soma ou quando há ocorrências omitidas. Em cada achado, `expectedKind` diz se `expected` é um valor (`value`) ou só o que a regra aceita (`criterion`). Com `--contexto`, a nota atingida por uma resposta traz `confirmations`: `question`, `questionText`, `answer`, `answerText`, `reach` (`issuerPeriod` ou `note`), `source` (sempre `user`) e `effect` (`applied`, `conflict` ou `no_effect`). O achado ou aviso que dependeu dela traz `confirmedBy`, com as perguntas.

Com `--saida`, o relatório é gravado em um arquivo temporário (`.parcial`) na mesma pasta e só substitui o anterior quando termina.

## Códigos de saída

| Código | Significado |
| --- | --- |
| `0` | Lote concluído sem divergências e sem erros de arquivo (`ok` e/ou `nao_conferido`, inclusive pasta vazia). Nota que só tem avisos não muda o código: para tratá-la, leia `nao_conferido` no JSON ou no CSV. |
| `1` | Lote concluído com ao menos uma nota com divergência ou arquivo individual com erro (parse, segurança, ZIP ou documento que não é NF-e modelo 55 nem NFS-e nacional). |
| `2` | Erro de uso (comando/opção inválida), caminho raiz inexistente/ilegível, destino `--saida` inválido, arquivo de `--contexto` recusado ou limite global do lote excedido. |

## Garantias e limites de segurança

- **Tamanho máximo por arquivo**: `5 MiB` por XML (conferido antes e durante a leitura no descritor aberto).
- **Teto por execução**: até `5.000` arquivos e `250 MiB` de volume total por lote.
- **Limite de detalhes no relatório**: até `200.000` ocorrências (achados e avisos) por lote, na ordem dos arquivos. Acima disso, a conferência continua, as somas e os contadores consideram tudo, e o relatório avisa quantas ocorrências ficaram sem detalhe, no resumo e em cada nota.
- **Conteúdo do XML no relatório**: código, chave, número, série e CNPJ/CPF só são exibidos se tiverem o formato do esquema oficial; o nome do emitente é limitado a 60 caracteres.
- **Arquivo de contexto**: lido como entrada hostil, com limite de tamanho e de entradas e só com campos conhecidos. Os caminhos citados nele são comparados com os do lote, e nunca abertos.
- **ZIP recusado nesta versão**: arquivos `.zip` não são abertos nem descompactados; geram entrada `erro` com código `ZIP_NOT_SUPPORTED` e orientação clara.
- **Proteção contra symlinks externos**: links simbólicos (e junções de diretório) que apontem para fora da pasta informada nunca são seguidos (`SYMLINK_OUTSIDE_ROOT`).
- **CSV seguro**: escapamento conforme RFC 4180 (`;`, com aspas em todo campo textual e aspas internas dobradas) e mitigação contra *CSV Formula Injection* em textos vindos do XML (`=`, `+`, `-`, `@`, tab e quebra de linha prefixados com apóstrofo).
- **Sem rede e sem dependências externas**: utiliza apenas `node:fs`, `node:path` e os pacotes locais do monorepo.
