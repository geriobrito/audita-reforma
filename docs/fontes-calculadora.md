# Calculadora IBS/CBS: fontes e divergências com a Receita

Situação em 27/12/2026. Este documento levanta as fontes da Calculadora IBS/CBS. O cálculo está no núcleo, em [packages/core/src/calculator/](../packages/core/src/calculator/), e a página, no site, em `#calculadora`.

Complementa [fontes-nfse.md](fontes-nfse.md), [fontes-simples.md](fontes-simples.md) e [registro-de-regras.md](registro-de-regras.md).

Palavras usadas aqui:

- **Calculadora oficial:** os projetos de código aberto da Receita Federal, no GitHub.
- **Nossa calculadora:** a página `#calculadora` do site do Audita Reforma.
- **Empate:** conta que termina exatamente em meio centavo, como R$ 0,225.

## 1. Conclusões

1. **A calculadora oficial serve para comparar, não para fundamentar.** A própria portaria que a publicou nega efeito normativo ao código. A regra continua vindo da LC 214/2025, dos atos e das tabelas oficiais.
2. **A Portaria Cotec nº 342/2026 foi conferida no in.gov.br**, na página e na versão certificada. O texto é o mesmo nas duas.
3. **O código das versões iniciais é o da portaria:** o commit bate nos dois repositórios. O SHA-512 dos arquivos ZIP não pôde ser confirmado (seção 3).
4. **As reduções de alíquota batem.** Dos 173 cClassTrib em comum, só 5 têm percentual diferente, e nenhum deles tem alíquota.
5. **A nossa tabela é mais nova:** IT 2025.002 v1.80, com 182 códigos. A deles é a v1.71, com 173.
6. **A calculadora oficial só tem alíquota de 2026.** De 2027 em diante, quem usa informa a alíquota. O resultado de 2027 da nossa calculadora se apoia na lei e nas tabelas, não na Receita.
7. **A diferença mais visível é o empate de meio centavo:** a Receita arredonda para o algarismo par, e o nosso núcleo, para cima. A própria Receita registra que nenhum dispositivo legal fixa esse critério.
8. **A calculadora oficial não calcula o percentual do Simples Nacional.** Ela o recebe pronto, do PGDAS-D ou de quem usa.

## 2. O que cada fonte prova

| Fonte | Papel |
|---|---|
| LC 214/2025, com a LC 227/2026 | **Regra.** Base, alíquotas, reduções e regimes |
| Resolução do Senado nº 61/2026 | **Regra.** Alíquota de referência da CBS de 2027 (10,5%) |
| Resolução CGSN nº 140/2018 | **Regra.** Simples Nacional e MEI |
| IT 2025.002 v1.80 | **Tabela oficial.** CST, cClassTrib, reduções e vigência |
| IT 2026.002 v2.00 | **Tabela oficial.** Alíquota da CBS de 2027 (10,4%) |
| NT 2025.002 v1.62 | **Regra de validação da NF-e.** Fórmulas, casas decimais e tolerância |
| Acordo nas ADIs 8.053 e 8.071 | **Decisão judicial**, pendente de referendo do plenário do STF |
| Comunicado Conjunto RFB/CGIBS de 23/12/2026 | **Orientação.** Não cria obrigação |
| Calculadora oficial (regime regular e Simples) | **Comparação.** Não cria regra, não decide conflito e não supre lacuna |

O código da Receita não é copiado. Dos testes dela, usamos só entradas e valores esperados, com a origem registrada (seção 9).

## 3. Portaria Cotec nº 342/2026

Portaria de 12/11/2026, publicada no DOU de 13/11/2026, edição 214-B, Seção 1, Extra B, página 10. Conferida em 27/12/2026.

| Artigo | O que diz |
|---|---|
| 1º | Autoriza publicar três repositórios na organização `ReceitaFederal` do GitHub: regime regular, Simples Nacional e gerador de DANFSe |
| 2º, § 1º | Registra os hashes das **versões iniciais** |
| 3º e 4º | O código pertence à Receita e é distribuído sob a licença MIT |
| 6º, II | Não há compromisso de manutenção |
| 6º, IV | A publicação não implica "reconhecimento de efeito vinculante ou normativo dos códigos-fonte disponibilizados" |

### Hashes registrados na portaria

| Repositório | Versão inicial | Commit na portaria | Commit da tag no GitHub |
|---|---|---|---|
| Regime regular | 1.6.1 | `150cccbe414d4a5edea703e4f7a424af5aa222c7` | **Igual** |
| Simples Nacional | 0.0.6 | `c5b0f01c8351c3f0d0795cc617b29d233e9f98df` | **Igual** |

- **O SHA-512 dos ZIPs não foi confirmado.** A portaria traz o hash de `calculadora-rtc-regime-regular-1.6.1.zip` e de `calculadora-rtc-simples-nacional-0.0.6.zip`, mas as versões publicadas no GitHub não têm esses arquivos anexados. O ZIP que o GitHub gera sozinho é outro arquivo e tem outro hash. Isso não indica alteração do código: o commit identifica o conteúdo, e ele confere.
- **As versões usadas aqui são posteriores.** A portaria não traz o hash delas. Os commits estão na seção 10.
- **O gerador de DANFSe não foi analisado:** ele gera o PDF da nota e não calcula tributo.

## 4. O que a calculadora oficial cobre

### Regime regular, versão 1.7.3

- Calcula CBS, IBS e Imposto Seletivo por item, com redução de alíquota, compra governamental e tributação regular.
- Tem alíquota de referência só para 2026: CBS 0,9%, IBS estadual 0,1% e IBS municipal 0%. De 2027 em diante, a alíquota informada é obrigatória, e o resultado sai como `CALCULO_SIMULADO`.
- Marca como não implementados 21 cClassTrib: 220001 a 220003, 221002 a 221004, 550023, 620001 a 620007, 800001, 800002, 810001, 811001 a 811003 e 830001.
- O roteiro dela deixa para depois a evolução da Zona Franca de Manaus, da monofásica e das operações com imóveis.

### Simples Nacional, versão 1.0.2

- Calcula operações desde 01/01/2027.
- Multiplica a receita do item pelo percentual efetivo do contribuinte. O percentual vem da tabela alimentada pelo PGDAS-D ou é informado por quem usa.
- O roteiro diz que o cálculo do percentual, com base na receita de 12 meses, "permanece sob responsabilidade do PGDAS-D".
- O roteiro também cita percentuais prontos da primeira faixa. **Eles não foram localizados** no código nem no banco publicados.

## 5. Comparação das tabelas

O banco da versão 1.7.3 foi remontado a partir dos 77 scripts SQL do repositório, na ordem em que a ferramenta deles os aplica, sem erro e sem chave quebrada. A comparação usa `packages/dados`.

| Item | Calculadora oficial | Audita Reforma | Resultado |
|---|---|---|---|
| Versão da tabela de cClassTrib | IT 2025.002 v1.71, de 30/10/2026 | v1.80, de 23/12/2026 | A nossa é mais nova |
| cClassTrib de IBS e CBS | 173 | 182 | Os 173 deles estão todos na nossa |
| Início e fim da vigência | – | – | Iguais nos 173 |
| Reduções da CBS, do IBS estadual e do IBS municipal | – | – | Iguais em 168, diferentes em 5 |
| Tipo de alíquota | – | – | Diferente só no 510001 |
| Alíquotas de 2026 | 0,9%, 0,1% e 0% | 0,9%, 0,1% e 0% | Iguais |

**Códigos só na nossa tabela:** 200057, 200058, 200059, 410038, 410039, 510002, 550030, 550031 e 820010. Entraram depois da v1.71 e não têm como ser comparados.

## 6. Divergências e tratamento

| # | Ponto | Calculadora oficial | Audita Reforma | Tratamento |
|---|---|---|---|---|
| V1 | Empate de meio centavo | Vai para o algarismo par | Vai para cima | Decisão D1 |
| V2 | Redução nos códigos 410027 a 410031 | 100% | 0%, como na tabela oficial | Sem efeito: os cinco não têm alíquota |
| V3 | Tipo de alíquota do 510001 | "Padrão" | "Sem alíquota", como na v1.80 | Sem efeito: diferimento não é calculado |
| V4 | Alíquota do 221001 (locação de imóvel) em 2026 | 3,285% de CBS e 0,365% de IBS | Não afirma alíquota | Não calculado |
| V5 | Alíquotas de 2027 | Informadas por quem usa | Da lei e das tabelas oficiais | Vale a nossa fonte (seção 7) |
| V6 | Etanol anidro com destinação diversa (000005) | Fora da lista dos não implementados | A tabela e a lei se contradizem | Não calculado |

### V1. Empate de meio centavo

- **Exemplo:** R$ 25,00 × 0,9% = R$ 0,225. A Receita publica **0,22**, e o nosso núcleo calcula **0,23**.
- **Fonte da Receita:** o documento de decisão ADR003 adota a ABNT NBR 5891 e diz que "é convenção do projeto; não há dispositivo legal que fixe o modo de arredondamento dos valores de IBS e CBS".
- **NT 2025.002:** aceita diferença de R$ 0,01, para mais ou para menos, no valor de cada tributo (regras UB35-10, UB54-10 e UB67-10). Não define o critério do empate.
- **Frequência:** nos valores inteiros de R$ 1 a R$ 10.000, com a alíquota cheia de 2026, 500 dão um centavo de diferença na CBS, e 500, no IBS estadual. Nunca passa de um centavo por tributo.
- **Alíquota efetiva:** não há empate. Todas as combinações de alíquota e redução da tabela cabem exatas em quatro casas.

### V4. Locação de imóvel em 2026

O script `V0056` da Receita chama esses 3,65% de "alíquota fictícia (não definida em lei)". Os 3,65% estão no art. 487, § 2º, da LC 214, para quem opta por recolher sobre a receita bruta. Já o art. 348, III, "b", manda aplicar em 2026 as alíquotas de 0,1% e 0,9% aos regimes específicos. Sem fonte que resolva o conflito, a resposta é "não calculado".

### V6. Etanol anidro com destinação diversa

O 000005 é do etanol anidro (EAC) comprado para misturar à gasolina, mas que sai com outro destino (LC 214, art. 179, I). As fontes se contradizem:

- **Tabela oficial:** traz o código no CST 000, com alíquota "Padrão".
- **LC 214:** inclui o EAC entre os combustíveis "qualquer que seja a sua finalidade" (art. 172, II), com base na quantidade e alíquota por unidade de medida (arts. 173 e 174). Também tira os combustíveis dos arts. 172 a 180 das alíquotas de 2026 (art. 348, III, "b").

Sem fonte que resolva o conflito, a resposta é "não calculado", em qualquer data. O auditor não muda.

## 7. Fonte de cada parte do cálculo

### Conta

| Etapa | Regra | Fonte |
|---|---|---|
| Base | Valor da operação, sem os valores que a lei exclui | LC 214, art. 12, caput |
| Valores fora da base | IBS e CBS da operação, IPI, desconto incondicional e, de 2026 a 2032, ICMS, ISS, PIS e Cofins | LC 214, art. 12, § 2º |
| Redução | Percentual do cClassTrib | IT 2025.002 v1.80; LC 214, arts. 344, parágrafo único, I, 347, § 1º, I, e 348, III, "a" |
| Alíquota efetiva | Alíquota × (1 − redução), com quatro casas | NT 2025.002 v1.62, regras UB28-10, UB47-10 e UB66-10 |
| Valor de cada tributo | Base × alíquota efetiva | NT 2025.002 v1.62, regras UB35-10, UB54-10 e UB67-10 |
| IBS total | IBS estadual + IBS municipal, já arredondados | NT 2025.002 v1.62, regra UB54a-10 |

### Alíquotas por data

| Data da operação | IBS estadual | IBS municipal | CBS | Fonte | Resposta |
|---|---|---|---|---|---|
| Antes de 01/01/2026 | – | – | – | LC 214, art. 544, VI | Não calculado |
| 2026 | 0,1% | 0% | 0,9% | LC 214, arts. 343, 346 e 348 | Calculado |
| 01/01 a 28/02/2027 | 0,05% | 0,05% | 10,4% | Comunicado Conjunto de 23/12/2026 | **Estimativa**, com o aviso do STF |
| 01/03 a 31/12/2027 | 0,05% | 0,05% | 10,4% | LC 214, arts. 344 e 347; Resolução do Senado nº 61/2026; IT 2026.002 v2.00 | Calculado |
| 2028 | 0,05% | 0,05% | Sem número | LC 214, arts. 344 e 347; falta a alíquota de referência | Não calculado |
| De 2029 em diante | Sem número | Sem número | Sem número | LC 214, art. 349 | Não calculado |

- **Em 2026**, quem cumpre as obrigações acessórias fica dispensado de recolher (LC 214, art. 348, § 1º).
- **Em janeiro e fevereiro de 2027**, o acordo homologado em 21/12/2026 mantém o regime de 2026 e depende de referendo do plenário. O comunicado orienta destacar 10,4% e 0,1%, sem criar obrigação.
- **O "0,1% de IBS" de 2027 são duas parcelas de 0,05%**, arredondadas em separado. Em R$ 12,00, cada uma dá R$ 0,01, e o IBS é R$ 0,02. A calculadora oficial chega ao mesmo valor.

### Resposta por código

| Resposta | Códigos | Quais |
|---|---|---|
| Calculado | 62 | CST 000 (5), sem o 000005, e CST 200 (57), sem o 200022 e o 200024 |
| Sem IBS e CBS a calcular | 44 | CST 400 e 410 |
| Não calculado, com o motivo | 76 | Os demais |

Os 76 não calculados:

| Motivo | CST | Códigos |
|---|---|---|
| Regime específico, com alíquota uniforme | 010 e 011 | 7 |
| Tributação regular de Zona Franca e áreas de livre comércio | 200 (200022 e 200024) | 2 |
| Alíquota fixa de imóveis | 220 e 221 | 7 |
| Etanol anidro com destinação diversa (V6) | 000 (000005) | 1 |
| Redução de base de cálculo | 222 | 1 |
| Diferimento | 510 e 515 | 3 |
| Suspensão | 550 | 31 |
| Monofásica de combustíveis | 620 | 7 |
| Transferência de crédito, ajustes, documento próprio e exclusão de base | 800, 810, 811, 820 e 830 | 17 |

**Regimes específicos entre os calculados:** bares e restaurantes, hotéis, agências de turismo e locação de imóveis, por exemplo, podem ter base de cálculo própria (LC 214, arts. 172 a 307). A conta usa a base informada, e o resultado traz um aviso para conferi-la.

**Vigência:** código fora de vigência na data também não é calculado. É o caso do 220001, do 220002 e do 220003, que a tabela traz com início e fim em 01/01/2026.

### Regime do contribuinte

| Regime | Resposta | Fonte |
|---|---|---|
| Regular | Calculado | As tabelas acima |
| Simples em 2026 | As alíquotas de teste não se aplicam | LC 214, art. 348, III, "c" |
| Simples desde 2027 | Só explicação, sem valor | LC 123, art. 18, § 1º-A: depende da receita de 12 meses. Ver [fontes-simples.md](fontes-simples.md) |
| Simples com IBS e CBS no regime regular, desde 2027 | Calculado como regime regular. Em janeiro e fevereiro de 2027, estimativa | LC 214, art. 41, § 3º; [fontes-simples.md](fontes-simples.md), seção 6.5 |
| Simples acima do sublimite, desde 2027 | Não calculado | Só o IBS segue o regime regular (LC 123, art. 13-A) |
| MEI | Não calculado. Desde 2027, informa a dispensa de destaque | Resolução CGSN nº 140, art. 106, § 1º, V |

**Lacuna no Simples com regime regular:** o ICMS e o ISS dele são pagos no DAS, e não foi localizada orientação sobre quanto excluir da base. A calculadora usa o valor que a pessoa informar no campo de exclusões e avisa sobre essa lacuna.

## 8. Decisões do mantenedor

Aprovadas em 27/12/2026.

| # | Decisão |
|---|---|
| D1 | O empate de meio centavo segue a Receita **só na calculadora**. O auditor não muda. |
| D2 | Janeiro e fevereiro de 2027 mostram 10,4% e 0,1% como **estimativa**, com o aviso do STF junto do valor. |
| D3 | Para o Simples desde 2027, a primeira versão **só explica**, sem campo para digitar o percentual. |
| D4 | Há um campo para os **valores fora da base**. |
| D5 | O endereço é `#calculadora`. Página própria será avaliada depois. |
| D6 | No celular, "Contato" sai da barra e continua no rodapé. |

**Efeito da D1:** num empate, a calculadora e o auditor podem diferir em R$ 0,01. O auditor aceita essa diferença, então uma nota com o valor da calculadora não recebe erro por isso.

## 9. Casos da Receita para os testes

Valores esperados nos testes da versão 1.7.3, em reais. No `T3`, são o total dos dois itens.

| Caso | Base | cClassTrib | Alíquota da CBS | CBS | IBS est. | IBS mun. | O que confere |
|---|---|---|---|---|---|---|---|
| `Teste_000001_1` | 200,00 | 000001 | 0,9% | 1,80 | 0,20 | 0,00 | Conta de 2026 |
| `T1` | 25,00 | 000001 | 0,9% | 0,22 | 0,02 | 0,00 | Empate |
| `T3` | 14,00 + 14,00 | 000001 | 0,9% | 0,26 | 0,02 | 0,00 | Soma de itens arredondados |
| `issue_total_cbs`, item 1 | 2.315,79 | 000001 | 0,9% | 20,84 | 2,32 | 0,00 | Arredondamento comum |
| `issue_total_cbs`, item 2 | 690,52 | 000001 | 0,9% | 6,21 | 0,69 | 0,00 | Arredondamento comum |
| `Teste_200032_1` | 200,00 | 200032 | 0,9% | 0,72 | 0,08 | 0,00 | Redução de 60% |
| `Teste_200002_1` | 200,00 | 200002 | 0,9% | 0,00 | 0,00 | 0,00 | Redução de 100% |
| `T2` | 12,00 | 000001 | 8,8% | 1,06 | 0,01 | 0,01 | IBS em duas parcelas |
| `T4` | 1.000.000,00 | 200034 | 8,8123% | 35.249,00 | 200,00 | 200,00 | Alíquota efetiva com quatro casas |
| `Teste_000001_5` | 200,00 | 000001 | 8,4% | 16,80 | 0,10 | 0,10 | Conta com alíquota informada |

- As alíquotas de 8,4%, 8,8% e 8,8123% são **valores de teste da Receita**, não alíquotas oficiais. Esses três casos conferem só a conta e nunca aparecem no site.
- Os valores foram refeitos à parte, em conta decimal exata, e batem. O `T1` é o único em que arredondar para cima daria outro resultado.
- **Fora da comparação:** casos com Imposto Seletivo, compra governamental, pedágio, monofásica, tributação regular e regime específico, que a nossa calculadora não cobre. O `Teste_510002_1` está desativado no próprio repositório.

## 10. Fontes e proveniência

Coleta em 27/12/2026. Os arquivos não foram incluídos no repositório.

### Portaria

| Documento | Endereço | Bytes | SHA-256 |
|---|---|---|---|
| Portaria Cotec nº 342/2026, versão certificada (PDF da página 10) | [pesquisa.in.gov.br](https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?jornal=601&pagina=10&data=13/11/2026&captchafield=firstAccess) | 196.310 | `2e54cccc5a00342d70a9e66fcb9ae265033d6dc73f582060a339617da85cf8a2` |
| A mesma portaria, em texto | [in.gov.br](https://www.in.gov.br/web/dou/-/portaria-cotec-n-342-de-12-de-novembro-de-2026-744398356) | – | Página dinâmica, sem hash estável |

### Repositórios

| Repositório | Versão | Data | Commit da tag | Árvore Git |
|---|---|---|---|---|
| [calculadora-rtc-regime-regular](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular) | 1.7.3 | 26/11/2026 | `354241487cc78173aa4836084b4a29c4da29d353` | `fcec9bc5cbd62b2c32cd4d5ecce46362b14e0410` |
| [calculadora-rtc-simples-nacional](https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional) | 1.0.2 | 19/11/2026 | `f90b6525e6d5823e784baecfc6fef0ad2f04b74f` | `6f4fb71c4f28b251422f509054557e7ffb46c0ae` |

O commit e a árvore identificam todo o conteúdo da versão. Em 27/12/2026, eram as versões mais recentes.

### Arquivos citados

SHA-256 do arquivo como está no Git, com quebra de linha LF. No Windows, a cópia baixada pode ter CRLF e outro hash.

Regime regular, versão 1.7.3:

| Arquivo | Bytes | SHA-256 |
|---|---|---|
| `LICENSE` | 1.082 | `a7a1edfbccb25bddb31014c650df29d200bcebb894f2711b8d0311c4c5827790` |
| `CHANGELOG.md` | 27.544 | `7dabc2597491ca61130d130d40dfe5112a0c6337d452792ff68b3be26d4e1b46` |
| `ROADMAP.md` | 8.714 | `0a31923d056e1caa74a7d79b5d88d138e527f7329e862c7b68a40421ed5266f1` |
| `docs/exemplos.md` | 6.513 | `aa4afc6aa40e6b264edbf913902bdf5967d99556c4a21e3036be918a50a63d0f` |
| `docs/adr/ADR003-estrategia-de-precisao-numerica.md` | 8.485 | `8e63acbac93f53a098d249ecaede8eaa22e5bd1b481cc37107c3d9ee3ef472bc` |
| `flyway/sql/manutencao/V0056__novas_aliquotas.sql` | 5.550 | `9ea3afc11d31e79625e6f6e011aa6e20e604ea4192db3016659d6e925daeec0d` |
| `flyway/sql/manutencao/V0073__nova_tabela_cclasstrib_30_10_2026.sql` | 4.629 | `8962059b19dcfee78b384bbcc7237c280c6c8a454bf85ad4f06ffa60391c9b67` |

Os scripts do banco estão na pasta `flyway/sql`, árvore Git `44564e1ca238ef2d9136f495d92d2497c4d0e229`.

Entradas dos testes, em `src/test/resources/entradas/`:

| Arquivo | Bytes | SHA-256 |
|---|---|---|
| `arredondamento/T1.json` | 297 | `39920c5ab7cf62ca45a435e7248de3ea3b8a0e250b45cd38f8a472d4173dbb35` |
| `arredondamento/T2.json` | 413 | `0981b8975602651cd91f44d2ac60118a78fa38ad8f111d30ac1632ff23cc8c82` |
| `arredondamento/T3.json` | 430 | `42bff5e626014d3f7daa2a0cd1f3cd84d6e65972b361afab0e2216ef6a6121cd` |
| `arredondamento/T4.json` | 422 | `6433fab7bac527c5425985f9f8b760a31d25017b49ae1b87c5350f522c1840e7` |
| `arredondamento/issue_total_cbs.json` | 706 | `124e8895da8187e3a774828404d4295e4234ebf748d02ce2869c4f707c3fe4a3` |
| `calculoscorretos/Teste_000001_1.json` | 350 | `7b8742f13068605e62ae920bf855611daf203ec84df4bf31b951e3fa2da516b0` |
| `calculoscorretos/Teste_000001_5.json` | 467 | `cac2acb00df65120fc8740d8beace3eca8e054c17b35d0336b2800202d37e4e6` |
| `calculoscorretos/Teste_200002_1.json` | 350 | `06f0f25a9f590dbd3f46358e83d03a05f33bf832fb99ce4595a8122ff3e53a46` |
| `calculoscorretos/Teste_200032_1.json` | 350 | `1a107efbf21d2d293f6bde6c629bd3348691b6195b94d4aeaa75b3fb07ba8772` |

Valores esperados, em `src/test/java/br/gov/serpro/rtc/testesintegracao/`:

| Arquivo | Bytes | SHA-256 |
|---|---|---|
| `arredondamento/Teste_CasosFixosArredondamento.java` | 9.143 | `f240b8c8a368eb1037ad4658cc04848477f9daa51153ac6489e9e603c9a72f8b` |
| `calculoscorretos/cbsibs/cclasstrib_000001/Teste_000001_1.java` | 2.847 | `53ee56e8a1913a2867d4027185348fdfd09d698e665ac2d7c74f4aa3a16a2c17` |
| `calculoscorretos/cbsibs/cclasstrib_000001/Teste_000001_5.java` | 2.819 | `78b7516caf11a6328da8a5f00acab4c5e7d5f9e3d495f119a3bf44ef01281943` |
| `calculoscorretos/cbsibs/cclasstrib_200002/Teste_200002_1.java` | 3.037 | `1f828aa0febe6c7810bbc78ff8840d06072c83804c7782d631720ec4f95fa019` |
| `calculoscorretos/cbsibs/cclasstrib_200032/Teste_200032_1.java` | 3.591 | `88857d0ed4a8fbc31a738f18a2908cd88a2c5a2c7ddbc8f0324598d8d3042511` |

Simples Nacional, versão 1.0.2:

| Arquivo | Bytes | SHA-256 |
|---|---|---|
| `ROADMAP.md` | 7.903 | `84fba56a227af87201f9c4eb13c5f7faf0a3c2ff1e99381e179bba004e1f0c9e` |
| `CHANGELOG.md` | 5.138 | `8c50c9f16c13b3cc2b542644a698ccd3133bf4b716e8b336de1cc03ece930617` |
| `docs/adr/ADR003-estrategia-de-precisao-numerica.md` | 4.858 | `7148bbad5db5302b464c4be6603e7aed641a31a37d6918965c73b095e3071430` |

### Já registradas no projeto

- **Manifesto de `packages/dados`:** IT 2025.002 v1.80 e IT 2026.002 v2.00. A Resolução do Senado nº 61/2026 está em `packages/dados/src/legal-acts.ts`.
- **[fontes-simples.md](fontes-simples.md#9-fontes-e-proveniência):** LC 123, LC 214, Resolução CGSN nº 140, NT 2025.002 v1.62, comunicado de 23/12/2026 e acordo do STF.

### Limites deste levantamento

- A calculadora oficial **não foi executada**. As comparações usam os dados, os testes e a documentação publicados.
- A versão instalada nos servidores da Receita não foi consultada e pode ser outra.
- Os repositórios podem mudar sem aviso. A comparação vale para as versões registradas acima.
- O referendo do acordo do STF continua pendente. Se o plenário não o confirmar, as linhas de 2027 da seção 7 precisam ser revistas.
