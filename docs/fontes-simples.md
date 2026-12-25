# Simples Nacional e MEI: levantamento de fontes

Situação das fontes em 23/12/2026. Este documento levanta as fontes e desenha o escopo. A primeira etapa, da NF-e, já está no núcleo: a seção 7.1 diz o que ela confere.

**Atualização de 25/12/2026:** o Ato Conjunto RFB/CGIBS nº 27, de 22/12/2026, mudou o início da emissão para o optante. Mudaram as seções 1, 5.1, 6.5, 6.7, 7 e 8. O Comunicado Conjunto RFB/CGIBS de 23/12/2026, que é só orientação, entrou nas seções 1, 5, 7.3, 8 e 9.

Documentos cobertos: NF-e modelo 55 e NFS-e do padrão nacional. Complementa [fontes-nfse.md](fontes-nfse.md).

Nomes usados aqui:

- **Simples puro:** optante que recolhe IBS e CBS dentro do DAS.
- **Híbrido:** optante que recolhe IBS e CBS pelo regime regular e o restante pelo DAS.
- **Optante pendente:** empresa cuja opção foi indeferida e está em discussão administrativa ou judicial.
- **Excesso de sublimite:** optante impedido de recolher IBS, ICMS e ISS no DAS. A CBS continua no DAS.

## 1. Conclusões

1. **A NF-e já tem campos próprios para o Simples.** Eles estão no esquema atual e têm produção marcada para 14/12/2026. Dá para conferir a estrutura da nota.
2. **A NFS-e ainda não tem.** Os campos estão na NT 009, mas não nos esquemas nem no Anexo I publicados em dezembro. A Release 4, que os traz, está prevista para 24/12/2026 e constava como "em desenvolvimento" em 18/12/2026.
3. **O percentual do Simples não pode ser recalculado só com o XML.** Ele depende da receita dos últimos 12 meses (RBT12) e, em alguns serviços, da folha de salários.
4. **A NF-e e a NFS-e do optante sem regime regular só são obrigatórias a partir de 01/03/2027.** O optante com regime regular ficou fora desse adiamento, e a orientação oficial indica que ele já deve fazer o destaque (seção 5.1). As datas valem por fato gerador.
5. **O MEI está dispensado de destacar IBS e CBS** e não gera crédito para quem compra. A falta do grupo nunca é erro.
6. **Janeiro e fevereiro de 2027 ficam sem conferência de valores.** O acordo do STF mantém o regime de 2026 e não diz como fica a nota do Simples.
7. **A tabela oficial já em uso no projeto traz a coluna `tpRBSN`.** Ela aponta 33 cClassTrib incompatíveis com o Simples e permite uma conferência com fonte fechada.

## 2. Correções às premissas do pedido

| Premissa | O que diz a fonte oficial |
|---|---|
| A redação de 2027 está na LC 123 consolidada | **Não está.** A página do Planalto só remete à LC 214/2025. A redação nova está na **LC 214, arts. 516 a 520**, com as mudanças da LC 227/2026. |
| NT 2026.005 v1.00 | A versão vigente é a **v1.01**. Ela adiou a produção dos campos de 16/11/2026 para **14/12/2026** e deixou o evento 412140 sem data. |
| Resolução nº 189 "se existir" | Existe (23/04/2026), mas foi **revogada pela nº 191** antes de produzir efeitos. |
| Cadeia de resoluções | Faltavam as nº **194** (prazos da opção de 2027), nº **195** (documentos do MEI) e nº **198** (limite e desenquadramento do MEI). |
| Leis a consultar | Faltava a **LC 238**, de 21/10/2026, que muda o limite do MEI. |
| A Resolução nº 199 muda o Anexo V | Muda, mas **os percentuais de 2027 e 2028 são os mesmos** da nº 196. A nº 199 acrescenta a regra do teto de 5% do ISS, omitida na nº 196. |
| Arts. 45-B e 144-D a 144-J | **Confirmados.** Vêm de resoluções diferentes: 45-B, 144-D e 144-E da nº 190; 144-F da nº 196; 144-G da nº 198; 144-H a 144-J da nº 199. |
| Campo da atividade | O nome é `cAtivSN` na NF-e e `cAtvSN` na NFS-e. Os códigos também são diferentes. |
| O STF adia "a cobrança" | Confirmado: a cobrança da CBS e as novas alíquotas do IBS passam para 01/03/2027. A expressão "caráter educativo e experimental" está na cláusula 1.8. O texto não trata do Simples nem muda datas de emissão. |
| Release 4 em 24/12/2026 | Confirmada, para homologação e produção no mesmo dia. |

Outros dois pontos do texto legal:

- A opção pelo regime regular para o segundo semestre é feita em **março** (LC 123, art. 13, § 10, na redação da LC 227/2026).
- O art. 87-B da LC 123, que fixava a opção de 2027 em setembro de 2026, foi **revogado** pela LC 227/2026 (art. 181, IV, "a"). Os prazos vêm das Resoluções CGSN nº 186 e nº 194.

## 3. Base legal

Peso das fontes, do maior para o menor: lei complementar; resolução do CGSN e ato conjunto; nota técnica e leiaute; manual, perguntas e respostas e comunicado. Manual e comunicado **orientam, mas não criam obrigação**.

### 3.1 Leis complementares

Os artigos da LC 123 abaixo têm a redação dada pela LC 214/2025 (art. 517) e pela LC 227/2026, com efeitos a partir de 01/01/2027 (LC 214, art. 544, III), salvo indicação.

| Assunto | Fonte | O que diz |
|---|---|---|
| Simples e regime regular | LC 214, art. 41, §§ 1º a 5º | O optante segue as regras do Simples e pode escolher o regime regular do IBS e da CBS. |
| Opção pelo regime regular | LC 123, art. 13, §§ 9º a 11 | É semestral e irretratável no semestre. É feita em setembro, para janeiro, e em março, para julho. |
| Sublimite | LC 123, art. 13-A | R$ 3,6 milhões, agora também para o IBS. |
| RBT12 | LC 123, art. 18, §§ 1º e 1º-A | Receita dos 12 meses anteriores ao mês que antecede o período de apuração. |
| Fator "r" | LC 123, art. 18, §§ 5º-K e 24 | Relação entre folha e receita. Define se o serviço vai para o Anexo III ou para o V. |
| Crédito de quem compra | LC 123, art. 23, § 1º-A; LC 214, art. 47, § 9º, II | Valor equivalente ao cobrado no Simples. Só para adquirente do regime regular. |
| Alíquota na nota | LC 123, art. 23, § 2º | A nota informa a alíquota do crédito. Ela corresponde aos percentuais dos anexos para a faixa de receita no mês da operação. |
| Condição do crédito | LC 214, arts. 47 e 48 | Exige documento idôneo, destaque correto e extinção do débito, com as exceções da lei. |
| MEI: valor fixo | LC 123, art. 18-A, § 3º, V, e Anexo VII | Em 2027 e 2028, CBS de R$ 0,994 e IBS de R$ 0,006 por mês. |
| Documento como confissão | LC 123, art. 26, § 10; LC 214, art. 60, § 1º | O valor informado na nota é confissão do valor devido. |
| Simples em 2026 | LC 214, art. 348, III, "c" | As alíquotas de 2026 **não se aplicam** ao optante pelo Simples. |
| Anexos I a V | LC 214, art. 519 (Anexos XVIII a XXII) | Novas tabelas com a parte do IBS e da CBS. |
| Limite do MEI | LC 238/2026 | R$ 110 mil em 2027. O art. 10 dá efeitos em 01/01/2027, com exceção das alterações do art. 18-A, §§ 1º e 2º, que ficam para 01/01/2028. |

### 3.2 Resoluções do CGSN

Todas alteram a Resolução nº 140/2018, direta ou indiretamente.

| Resolução | DOU | O que alterou | Efeitos | Situação |
|---|---|---|---|---|
| nº 183, de 26/09/2025 | 13/10/2025 | Princípios, opção e MEI. Não trata de IBS e CBS na nota. | Imediatos; art. 3º em 01/01/2026 | Em vigor |
| nº 186, de 09/04/2026 | 17/04/2026 | Prazos da opção para 2027 | Imediatos | Alterada pela nº 194 |
| nº 189, de 23/04/2026 | 28/04/2026 | NFS-e nacional obrigatória para ME e EPP em 01/09/2026 | Não chegou a produzir | **Revogada pela nº 191** |
| nº 190, de 04/08/2026 | 10/08/2026, ed. 1-A | Base da reforma no Simples: híbrido, sublimite, crédito, documentos, MEI, arts. 45-B, 144-D e 144-E | 01/01/2027; arts. 144-D e 144-E imediatos | Em vigor, com os Anexos I a V substituídos pela nº 196 |
| nº 191, de 04/08/2026 | 10/08/2026, ed. 1-A | Emissor nacional da NFS-e obrigatório para ME e EPP, inclusive pendente e com excesso de sublimite | 01/11/2026 | Em vigor |
| nº 194, de 25/09/2026 | 28/09/2026, ed. 1-C | Regime regular do 1º semestre de 2027: opção até 30/10/2026 e cancelamento de 03/11 a 20/12/2026 | Imediatos | Em vigor |
| nº 195, de 21/10/2026 | 22/10/2026 | Declaração anual do MEI como documento na venda a pessoa física | 01/01/2027 | Em vigor |
| nº 196, de 16/11/2026 | 24/11/2026 | Define optante pendente; arts. 58, 59, 59-A e 60; Anexos I a V | 01/01/2027 no que toca à nota | Em vigor, com partes trocadas pela nº 199 |
| nº 198, de 16/11/2026 | 25/11/2026, ed. 1-A | Limite do MEI e art. 144-G | 01/01/2027 | Em vigor |
| nº 199, de 18/12/2026 | 22/12/2026, ed. 1-C | Ver seção 3.3 | 01/01/2027 | Em vigor |

Dispositivos da Resolução nº 140 que mais pesam na nota:

| Artigo | O que diz |
|---|---|
| 38-A, § 2º | IBS e CBS só se ajustam no documento fiscal. |
| 38-A, § 2º-A | Se a nota divergir do PGDAS-D, vale o PGDAS-D para apurar o tributo devido. |
| 58, §§ 4º e 7º | O crédito é limitado ao IBS e à CBS efetivamente devidos no Simples. |
| 58, § 8º | Compra de MEI não gera crédito, salvo o caso do art. 169 da LC 214 (transporte de carga). |
| 59, § 4º | A nota identifica a condição de optante, o regime de apuração, o crédito, com **percentuais e valores**, e o impedimento por sublimite. |
| 59-A | O optante pendente preenche os campos próprios do Simples. |
| 60 | A alíquota do crédito é o percentual efetivo da faixa de receita no mercado interno no mês da operação. |
| 106, § 1º, V | O MEI está **dispensado** de destacar IBS e CBS. |

### 3.3 O que a Resolução nº 199 mudou

| Mudança | Afeta o XML ou só a apuração? |
|---|---|
| Anexo V republicado, com o teto de 5% do ISS na 5ª faixa | **XML**, no percentual informado. Só se aplica com alíquota efetiva acima de 21,28%. |
| Alíquotas do Anexo I a partir de 2029 (6ª faixa de 18,90% para 19,00%) | **XML**, só em 2029. |
| Art. 144-H: quem sai do MEI em 2027, ou tem a opção pendente efetivada, usa a 1ª faixa e fator "r" de 0,28 enquanto faltarem dados | **XML**, no percentual informado. A nota não mostra que esse é o caso. |
| Art. 45-B: recolhimento feito pelo adquirente informado no PGDAS-D | Só apuração |
| Art. 144-I: ajuste na apuração assistida quando a nota faltar, for insuficiente, incorreta ou divergente | Só apuração |
| Art. 144-J: conta gov.br exigida a partir de 05/04/2027 | Só portal |

**As tabelas da nº 196 continuam utilizáveis?** Em parte:

- Anexos II, III e IV: sim.
- Anexo I: sim até 2028. A tabela de alíquotas a partir de 2029 é a da nº 199.
- Anexo V: não. Foi substituído antes de começar a valer.

O texto consolidado da Resolução nº 140 na base da Receita ainda não trazia a nº 199 em 23/12/2026.

## 4. Leiaute

### 4.1 NF-e: NT 2026.005 v1.01

Situação: publicada em 02/12/2026 e aprovada pelo Ato Técnico Conjunto nº 13/2026. Produção dos campos em 14/12/2026. O pacote de esquemas atual (PL_010i v1.03, de 21/12/2026) já os contém.

| Campo | Onde | Ocorrência | Conteúdo |
|---|---|---|---|
| `tpRegimeIBSCBS` | `emit` | 0-1, 1 dígito | 1 = Simples (CRT 1 ou 2) com regime regular. 2, 3 e 4 = CRT 3 com opção pendente. Não informar nos demais casos. |
| `cAtivSN` | `det/prod` | 0-1, 2 posições | 01 e 02 = Anexo I. 03 e 04 = Anexo II (indústria incentivada na Zona Franca de Manaus). 90 = não tributável. |
| `gTribSN` | `IBSCBS` do item | 0-1 | `gIBSSN` (0-1) e `gCBSSN` (1-1) |
| `pIBSSN` e `pCBSSN` | `gTribSN` | 1-1 no grupo, 2 a 4 casas | Alíquota efetiva de cada tributo no Simples |
| `vIBSSN` e `vCBSSN` | `gTribSN` | 1-1 no grupo, 2 casas | Valor de cada tributo no Simples |
| `gTribSN` | `total/IBSCBSTot` | 0-1 | Totais de `vIBSSN` e `vCBSSN` |

Preenchimento no fornecimento (NT 2026.005, item 2.3):

| Emitente | CRT | `tpRegimeIBSCBS` | `gIBSCBS` (*) | `gTribSN` |
|---|---|---|---|---|
| Simples puro | 1 | não informar | **não informar** | IBS e CBS |
| Híbrido | 1 ou 2 | 1 | completo | não informar |
| Excesso de sublimite, sem regime regular | 2 | não informar | IBS normal e **CBS com alíquota zero** | só CBS |
| Pendente, sem regime regular | 3 | 2 | completo | IBS e CBS |
| Pendente com excesso de sublimite | 3 | 3 | completo | só CBS |
| Pendente com regime regular | 3 | 4 | completo | não informar |
| MEI | 4 | não informar | grupo `IBSCBS` inteiro não informado | não informar |

(*) Quando o CST exigir.

Exceções e observações da própria NT:

- Combustível monofásico (CST 620) usa `gIBSCBSMono`, sem `gTribSN`.
- Devolução e retorno por recusa espelham a nota de origem.
- O optante pendente é tratado como regime regular "para todos os fins".
- Em compra governamental de 2027 e 2028 pela União, `pIBSSN` é zero e `pCBSSN` é a soma dos dois.

A NT **não traz a fórmula** de `vIBSSN` e `vCBSSN` nem um campo de base do Simples. O evento 412140, gerado pelo fisco, terá essa base (`vRBSNitem`), mas está sem data.

### 4.2 NFS-e: NT 009 v1.02, item 2.4

Situação: **fora de produção**. Nenhum destes campos está no Anexo I de 10/12/2026 nem nos esquemas de 08/12/2026. O tipo e a ocorrência abaixo vêm da NT 009 e do Anexo VI v1.04.02.

| Campo | Onde | Tipo e ocorrência | Regra prevista no Anexo VI |
|---|---|---|---|
| `opSimpNac` = 4 | `DPS/.../regTrib` | N, 1-1, 1 dígito | O valor 4 (optante pendente) é novo. Hoje existem 1, 2 e 3. |
| `regApIBSCBSSN` | `DPS/.../regTrib` | N, 0-1, 1 dígito. 1 = IBS e CBS no Simples; 2 = CBS no Simples e IBS regular; 3 = os dois no regular | Obrigatório com `opSimpNac` 3 ou 4. Proibido com 1 ou 2. |
| `cAtvSN` | `DPS/.../serv/cServ` | N, 0-1, 2 dígitos. 7 a 14 e 90 | Obrigatório com `opSimpNac` 3 ou 4. Proibido com 1 ou 2. O 10 só com 16.01, o 11 só com 99.04.01 e o 12 ou 13 só com 7.02 ou 7.05, e vice-versa. |
| `vReceitaBrutaSN` | `infNFSe/IBSCBS/valores` | N, 0-1, 2 casas | Zero se `tpRBSN` = 0. Senão, serviço menos desconto incondicional e ajustes. |
| `gTribSN` | `infNFSe/IBSCBS/totCIBS` | Grupo, 0-1 | Obrigatório com `opSimpNac` 3 ou 4 e `regApIBSCBSSN` 1 ou 2. Proibido nos demais casos. |
| `pIBSSN` e `vIBSSN` | `gTribSN` | N, 0-1, 2 casas | Só com `regApIBSCBSSN` = 1. Valor = `vReceitaBrutaSN` × percentual. |
| `pCBSSN` e `vCBSSN` | `gTribSN` | N, 1-1, 2 casas | Valor = `vReceitaBrutaSN` × percentual. Zero se `tpRBSN` for diferente de 1. |

Pontos de atenção:

- Essas regras aparecem com código **"EXXX"**. Ainda não têm número de rejeição.
- O percentual "deve ser igual ao valor retornado pela Calculadora". Quem define é o sistema nacional, não o emitente.
- No Simples puro, o total do IBS e o da CBS do regime regular **não** são informados. No optante pendente, vão os dois conjuntos.
- O optante pendente tem o total calculado como o do regime regular.
- Para o MEI, o Anexo VI exige `vReceitaBrutaSN` e proíbe `gTribSN`. O campo fica dentro do grupo IBSCBS, que o MEI está dispensado de informar.

### 4.3 Coluna `tpRBSN` da tabela oficial

O arquivo do IT 2025.002 v1.71, já registrado em `packages/dados`, classifica cada cClassTrib para o Simples. O projeto já importa essa coluna, no campo `simplesNacionalGrossRevenueType`.

| `tpRBSN` | Significado | Quantidade |
|---|---|---|
| 0 | Não é receita bruta | 39 |
| 1 | Receita interna | 84 |
| 2 | Receita interna sem cálculo de IBS e CBS | 6 |
| 3 | Exportação direta | 4 |
| 4 | Exportação indireta | 6 |
| 5 | Mercado interno e exportação | 1 |
| 9 | **Fornecimento incompatível com o Simples** | 33 |

São 173 códigos. "cClassTrib incompatível com o Simples" e "`tpRBSN` = 9" são a mesma conferência, com uma fonte só: esta coluna. Os 33 códigos incompatíveis se dividem assim:

| Grupo | Códigos | Tratamento na NF-e |
|---|---|---|
| Admitidos na NF-e | 200054, 410005, 410006, 410007, 410012, 410023, 410025 e 410035 | Aviso desde 01/03/2027; não conferidos em janeiro e fevereiro de 2027 |
| Monofásicos em conflito | 620001 a 620005 | **Fora da conferência.** A tabela os marca como incompatíveis, mas a NT 2026.005 (item 2.3) prevê o CST 620 na nota do Simples. A nota recebe um aviso que explica o conflito. |
| Não admitidos na NF-e | Os outros 20 | Já são erro da `CR003`, em qualquer regime |

**Atualização de 24/12/2026.** `packages/dados` passou para o IT 2025.002 v1.80, publicado em 23/12/2026, com 182 códigos. Os 33 códigos com `tpRBSN` 9 são os mesmos, e nenhum código que já existia mudou de `tpRBSN`. As quantidades acima são as da v1.71.

## 5. Calendário

São três coisas diferentes: a obrigação de emitir, a cobrança e a penalidade.

### 5.1 Obrigação de emitir

Fonte: Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º, na redação do nº 27/2026, publicado e em vigor desde 23/12/2026. A data que conta é a do **fato gerador** (art. 1º, caput).

| Situação do optante | NF-e modelo 55 | NFS-e |
|---|---|---|
| Sem regime regular de IBS e CBS (puro ou com excesso de sublimite) | **01/03/2027** | **01/03/2027**, em todas as alíneas |
| Com regime regular (híbrido) | Fora do § 1º: pelo texto, segue a data geral | Fora do § 1º: pelo texto, segue a data de cada alínea |

- O texto original do Ato nº 4 previa 01/01/2027 para todos os optantes. O Ato nº 7 separou 01/01/2027 (NFS-e, alíneas "d" a "h") e 01/03/2027 (demais casos). O Ato nº 27 unificou em 01/03/2027 e limitou o adiamento a quem não optou pelo regime regular.
- **Híbrido em janeiro e fevereiro de 2027:** a opção só produz efeito a partir de 01/01/2027, e as datas gerais já teriam começado (NF-e em 03/08/2026; NFS-e dos serviços da lista em 01/10/2026). O acordo do STF, porém, mantém o regime de 2026 até 28/02/2027, e nenhum ato diz como ele se aplica a esse optante.
- **O que diz o Comunicado Conjunto RFB/CGIBS de 23/12/2026:** as empresas continuam emitindo com destaque, conforme o cronograma dos Atos nº 4, nº 7 e nº 27. A única exceção citada é a das empresas do Simples "não optantes pelo regime regular", dispensadas do destaque até 28/02/2027. O [cronograma da Receita Federal](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/orientacoes-da-reforma-tributaria/cronograma), atualizado em 24/12/2026, traz a mesma ressalva.
- **Leitura do projeto:** o comunicado indica que o híbrido já deve fazer o destaque em janeiro e fevereiro, mas não o cita pelo nome. Ele orienta e não cria obrigação. Por isso, a falta do grupo continua como aviso, e só vira erro em 01/03/2027. Se um ato confirmar a exigência, a decisão deve ser revista.
- O Ato fala em "optantes pelo Simples Nacional" e não cita o MEI. Para o MEI, vale a dispensa de destaque do CGSN.
- Isso não afeta a obrigação que já existe de emitir nota para ICMS e ISS.
- Desde 01/11/2026, a ME e a EPP do Simples usam o emissor nacional da NFS-e (Resolução CGSN nº 191).
- Na NF-e, o arquivo não prova a data do fato gerador. O projeto usa a data de emissão. Na NFS-e, usa a competência.

**Desencontro de datas:** o CGSN manda informar o crédito na nota desde 01/01/2027 (art. 59, § 4º). O Ato nº 4, na redação do nº 27, só exige a nota do optante sem regime regular em 01/03/2027.

### 5.2 Cobrança

O acordo das ADIs 8.053 e 8.071 foi homologado em 21/12/2026, com eficácia imediata, e o referendo do plenário está pendente.

- A cobrança da CBS e as novas alíquotas do IBS começam em **01/03/2027** (cláusulas 1.2 e 2.2).
- Até 28/02/2027 continua "a sistemática de tributação aplicável ao exercício de 2026" (cláusula 1.5).
- O período serve à adaptação, "preservado o caráter educativo e experimental" (cláusula 1.8).

O Comunicado Conjunto de 23/12/2026 confirma 01/03/2027 como início da cobrança. Diz também que o destaque segue como teste até 28/02/2027, e que os atos e notas técnicas serão ajustados "nos próximos dias".

O acordo **não menciona o Simples**. Até 23/12/2026 não foi localizado ato do CGSN, da Receita ou do CGIBS que diga se as tabelas da Resolução nº 196 se aplicam em janeiro e fevereiro. Em 2026, a lei afasta as alíquotas de teste para o optante (LC 214, art. 348, III, "c"). Não há fonte que confirme se esse afastamento também se estende.

### 5.3 Penalidade

| Fonte | O que diz | Limite |
|---|---|---|
| LC 214, art. 348, §§ 3º e 4º | Em 2026, há 60 dias para corrigir, o que extingue a penalidade | Só para 2026 |
| Ato Conjunto nº 9/2026, art. 6º | Em 2027, não há penalidade por interpretação razoável em dúvida relevante, com cinco requisitos somados | Não perdoa a falta de nota nem o erro comum |
| Acordo do STF, cláusula 4 | 2027 é ano de "conformidade assistida", com prioridade à orientação | Não suspende obrigação nem fixa dispensa de multa |
| Comunicado Conjunto RFB/CGIBS de 23/12/2026 | Não haverá responsabilização por erros no destaque até 28/02/2027 | Só para quem cumpre o Programa de Conformidade (Ato Conjunto nº 5/2026), cuja prorrogação o comunicado anuncia e que ainda depende de ato |
| Resolução CGSN nº 140, art. 98-A | Reduz a multa por obrigação acessória: 90% para MEI e 60% para ME e EPP | Só multa de valor fixo ou mínimo, sem regra mais favorável e paga em 30 dias. Reduz, não elimina. |

**Consequência para o sistema:** falta de cobrança não significa dispensa de emitir. Falta de rejeição também não.

## 6. Respostas às perguntas

### 6.1 Como o XML identifica cada modalidade?

"Prova" aqui significa que o emitente **declarou** no campo oficial. A situação cadastral só se confirma no Portal do Simples.

| Modalidade | NF-e: prova | NFS-e em produção | NFS-e após a Release 4 |
|---|---|---|---|
| Simples puro | CRT 1 sem `tpRegimeIBSCBS` | `opSimpNac` = 3 mostra só ME/EPP | `opSimpNac` = 3 e `regApIBSCBSSN` = 1 |
| Híbrido | CRT 1 ou 2 com `tpRegimeIBSCBS` = 1 | não identificável | `opSimpNac` = 3 e `regApIBSCBSSN` = 3 |
| Excesso de sublimite | CRT 2 | `regApTribSN` = 2 ou 3 **sugere** | `regApIBSCBSSN` = 2 |
| MEI | CRT 4 | `opSimpNac` = 2 | igual |
| Optante pendente | CRT 3 com `tpRegimeIBSCBS` = 2, 3 ou 4 | não identificável | `opSimpNac` = 4 |

Apenas sugerem: `CSOSN`, `cAtivSN`, a presença de `gTribSN` e texto em informações complementares.

Na NFS-e, o sistema nacional compara `opSimpNac` com o cadastro (E0160). Não foi localizada regra igual para `regApIBSCBSSN` nem para os campos da NF-e. Por isso, a **opção semestral** é declarada, mas não provada.

### 6.2 O grupo é obrigatório, proibido ou opcional?

| Modalidade | Até 31/12/2026 | A partir da data da seção 5.1 |
|---|---|---|
| Simples puro | Dispensado | Obrigatório: `IBSCBS` com `gTribSN`. Na NF-e, sem `gIBSCBS`. |
| Híbrido | Não existe antes de 2027 | Obrigatório, como no regime regular |
| Excesso de sublimite | Dispensado | Obrigatório: IBS regular e CBS no `gTribSN` |
| Pendente | NF-e (CRT 3): segue as datas do regime regular. NFS-e: sem campo próprio. | Obrigatório, com os dois conjuntos quando não houver regime regular |
| MEI | Dispensado; na NF-e, a NT manda não informar desde 30/10/2026 | Dispensado (CGSN) e, na NF-e, "não deve informar" (NT) |

### 6.3 O que o Simples puro destaca para dar crédito?

- **Percentual:** o efetivo, separado para IBS e CBS (art. 23, § 2º, da LC 123; arts. 59, § 4º, e 60 da Resolução nº 140).
- **Valor:** o de cada tributo.
- **CST e cClassTrib:** os da operação, na tabela comum. Não foi localizado código exclusivo do Simples para o fornecimento. O que o distingue é o `gTribSN` e o `tpRBSN` do código.

O percentual segue esta conta (LC 123, art. 18, § 1º-A):

1. Alíquota efetiva = (RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12.
2. Percentual da CBS ou do IBS = alíquota efetiva × repartição da faixa.

Repartição em 2027 e 2028 (Resoluções nº 196 e nº 199), CBS / IBS em %:

| Anexo | 1ª | 2ª | 3ª | 4ª | 5ª | 6ª |
|---|---|---|---|---|---|---|
| I | 15,33 / 0,17 | 15,33 / 0,17 | 15,33 / 0,17 | 15,33 / 0,17 | 15,33 / 0,17 | 34,02 / – |
| II | 13,85 / 0,15 | 13,85 / 0,15 | 13,85 / 0,15 | 13,85 / 0,15 | 13,85 / 0,15 | 25,22 / – |
| III | 15,43 / 0,17 | 16,91 / 0,19 | 16,41 / 0,19 | 16,41 / 0,19 | 15,43 / 0,17 (a) | 19,29 / – |
| IV | 21,26 / 0,24 | 24,73 / 0,27 | 23,74 / 0,26 | 22,75 / 0,25 | 21,76 / 0,24 (b) | 24,70 / – |
| V | 16,96 / 0,19 | 16,96 / 0,19 | 17,95 / 0,20 | 18,94 / 0,21 | 16,96 / 0,19 (c) | 19,78 / – |

Com o ISS limitado a 5%, a 5ª faixa muda acima destas alíquotas efetivas (AE):

- (a) AE > 14,93%: CBS = (AE − 5%) × 23,20%; IBS = (AE − 5%) × 0,26%.
- (b) AE > 12,5%: CBS = (AE − 5%) × 36,27%; IBS = (AE − 5%) × 0,40%.
- (c) AE > 21,28%: CBS = (AE − 5%) × 22,17%; IBS = (AE − 5%) × 0,25%.

O fator "r" decide entre os Anexos III e V. Na NFS-e, `cAtvSN` = 9 diz apenas que a atividade está sujeita a ele, sem dizer qual anexo foi usado.

Exemplo de cálculo próprio, para mostrar a ordem de grandeza: na 1ª faixa do Anexo I, a CBS é 4,00% × 15,33% = 0,6132% e o IBS é 4,00% × 0,17% = 0,0068%.

### 6.4 O que dá para recalcular só com o XML?

| Conta | NF-e | NFS-e após a Release 4 |
|---|---|---|
| Soma dos itens = total | Sim (regras 1277 e 1284) | Não se aplica |
| Valor = base × percentual | **Não:** falta fórmula e campo de base | Sim: `vReceitaBrutaSN` × percentual |
| Base do Simples | Não | Sim, quando não houver ajuste que dependa de documento de terceiros |
| Percentual | Não | Não |

Dados que o sistema não tem: RBT12, folha de salários, receita no mercado interno, situação cadastral, histórico de opções, receita do mês e enquadramento no art. 144-H. O anexo aparece em parte pelo código da atividade.

### 6.5 No híbrido, valem as regras do regime regular?

**Em linhas gerais, sim**, a partir de 01/03/2027. A LC 214 (art. 41, § 3º) e a NT 2026.005 tratam o IBS e a CBS dele como regime regular. As diferenças:

| Ponto | Diferença |
|---|---|
| Início da obrigação | O adiamento do Simples para 01/03/2027 não o alcança (seção 5.1). Em janeiro e fevereiro de 2027, a exigência não está esclarecida |
| Código da atividade | Obrigatório na nota do híbrido |
| `gTribSN` | Não informar |
| Base de cálculo | O ICMS e o ISS são pagos no DAS e podem não estar destacados. Não foi localizada orientação sobre quanto excluir da base. |
| Janeiro e fevereiro de 2027 | Sem fonte que diga se o híbrido usa as alíquotas de 2026 |
| NFS-e | Só será identificável com `regApIBSCBSSN` = 3 |

### 6.6 E o MEI?

- O valor fixo **não vai para a nota**. Desde 01/01/2027, o CGSN dispensa expressamente o destaque (art. 106, § 1º, V).
- A falta do grupo nunca é erro.
- **NF-e com o grupo:** a NT 2026.005 diz que o MEI "não deve informar" (desde 30/10/2026). Não há rejeição própria. O projeto gera **aviso**, não erro.
- **NFS-e com o grupo:** não foi localizada proibição. O indicado é "não conferido".
- A compra de MEI não gera crédito, salvo transporte de carga (LC 214, art. 169).

**Decisão do mantenedor, em 23/12/2026:** a presença do grupo na NF-e do MEI passou de erro a aviso. "Dispensado", na resolução, é mais brando que "não deve", na nota técnica, e só a nota técnica, sem rejeição, sustentava o erro. O aviso vale desde 30/10/2026, a data em que o erro começava. A NF-e de ajuste (`finNFe` = 3) com o grupo continua erro em qualquer regime, pela regra UB12-05 da NT 2025.002.

### 6.7 E janeiro e fevereiro de 2027?

| Situação da nota do Simples puro | Janeiro e fevereiro | Desde 01/03/2027 |
|---|---|---|
| NF-e sem destaque | Sem apontamento: a obrigação não começou | **Erro** |
| NFS-e sem destaque | Sem apontamento: a obrigação não começou | Erro, depois que os campos existirem em produção |
| Destaque zerado | Não conferido | Aviso, salvo caso em que o zero é previsto (`tpRBSN` diferente de 1 na NFS-e; IBS em compra da União) |
| Destaque cheio | Não conferido no valor. Dá para conferir soma e estrutura. | Conferir estrutura e soma. Percentual não conferido. |

A NFS-e do Simples continua toda fora da conferência nesta versão. A tabela é o desenho para quando os campos existirem em produção. No híbrido, a falta do destaque em janeiro e fevereiro é aviso, porque a exigência não está esclarecida (seção 5.1).

### 6.8 O que já é barrado na autorização?

| Erro | NF-e | NFS-e (previsto no Anexo VI) |
|---|---|---|
| Total diferente da soma | Rejeições 1275, 1276, 1277 e 1284 | Não se aplica |
| Falta do `gTribSN` | **Passa** | Rejeita |
| Falta do código da atividade | **Passa** | Rejeita |
| Combinação errada de regime e grupos | **Passa** | Rejeita |
| Percentual diferente do efetivo | **Passa** | Compara com a Calculadora |
| Falta do grupo `IBSCBS` | **Passa:** a 1115 é só para CRT 3 e não está ativa em produção | Ver E0855 em [fontes-nfse.md](fontes-nfse.md) |
| MEI com o grupo | **Passa** | Sem regra localizada |
| cClassTrib incompatível (`tpRBSN` = 9) | Sem regra localizada nas NTs | Sem regra localizada |
| Opção pelo Simples diferente do cadastro | Não verificado neste levantamento | E0160 |

A NT 2025.002 v1.62 ainda dispensa o Simples de duas regras: a 1022 (falta de `gIBSCBS`) para CRT 1 e a 1037 (alíquota da CBS) para CRT 2, ambas sem `tpRegimeIBSCBS`.

O que passa na autorização aparece depois, no evento 412140, na apuração assistida e na comparação com o PGDAS-D (arts. 38-A e 144-I). **É na NF-e que a conferência do projeto agrega mais.**

## 7. Desenho de escopo

### 7.1 O que o projeto já confere

Primeira etapa, só NF-e. É erro o que a lei, o ato conjunto, a resolução do CGSN ou uma rejeição em produção sustentam sem margem. O que só a nota técnica prevê, sem rejeição, é aviso, e a nota sai como "não conferida".

| Conferência | Resultado | Início | Fonte |
|---|---|---|---|
| Falta do `IBSCBS` na nota do optante (CR001) | Erro | 01/03/2027 | Ato Conjunto nº 4/2026, art. 1º, § 1º (redação do nº 27/2026) e, no híbrido, art. 1º, I |
| Falta do `IBSCBS` na nota do híbrido (CR001) | Aviso | 01/01 a 28/02/2027 | O mesmo ato e o acordo do STF (seção 5.1) |
| Falta do `gTribSN` no Simples puro ou com excesso de sublimite, com CST que exige tributação (CR001) | Erro | 01/03/2027 | O mesmo ato; Resolução CGSN nº 140, art. 59, § 4º |
| Total `gTribSN` ausente, indevido ou diferente da soma dos itens (CR006) | Erro | 14/12/2026 | NT 2026.005 v1.01, regras W59h-10, W59h-20, W59i-10 e W59j-10 (rejeições 1275, 1276, 1277 e 1284) |
| Total `gTribSN` em nota anterior a 14/12/2026 | Aviso | – | NT 2026.005 v1.01, cronograma |
| Falta do `gTribSN` do optante pendente | Aviso | 01/03/2027 | Resolução CGSN nº 140, art. 59-A. O Ato Conjunto só cita optantes. |
| Falta do `gTribSN` com CST desconhecido, ausente ou que não exige tributação | Aviso | 01/03/2027 | NT 2026.005, item 2.3 |
| Grupo a mais, `gIBSSN` a mais ou a menos, `tpRegimeIBSCBS` que não combina com o CRT | Aviso | 01/03/2027 | NT 2026.005, itens 2.1 e 2.3 |
| CBS diferente de zero em `gIBSCBS` no excesso de sublimite (CR007) | Aviso | 01/03/2027 | NT 2026.005, item 2.3 |
| `cAtivSN` ausente, fora da lista ou informado no regime normal | Aviso | 01/03/2027 | NT 2026.005, item 2.2, e esquema PL_010i v1.03 |
| cClassTrib incompatível (`tpRBSN` = 9), sem os monofásicos | Aviso | 01/03/2027 | IT 2025.002 v1.80 |
| Base de cálculo e opção do híbrido | Aviso | 01/01/2027 | Sem orientação oficial (seção 8, item 3) |
| MEI com `IBSCBS` | Aviso | 30/10/2026 | NT 2026.005, item 2.3; desde 01/01/2027, Resolução CGSN nº 140, art. 106, § 1º, V |

Limites desta etapa:

- **Datas em lados diferentes de 01/03/2027:** se a emissão e a saída (`dhSaiEnt`) ou a previsão de entrega (`dPrevEntrega`) divergirem, a nota recebe aviso. A obrigação conta pelo fato gerador, que o XML não prova.
- **Devolução, retorno por recusa e nota complementar:** ficam fora dos erros de combinação. Os totais só são comparados quando o grupo aparece nos itens e no total.
- **Regime do emitente:** é o declarado na nota. O cadastro do Simples não é consultado.
- **Percentuais e valores do `gTribSN`:** não são recalculados. Toda nota com esse grupo sai como não conferida, assim como a do híbrido desde 01/01/2027.
- **Simples puro com `gIBSCBS`:** o conteúdo do grupo não é conferido nem entra no impacto em reais.
- **NFS-e de Simples e MEI:** não conferida.

### 7.2 Modalidade × documento × período

| Modalidade | Documento | Até 31/12/2026 | 01/01 a 28/02/2027 | Desde 01/03/2027 |
|---|---|---|---|---|
| Simples puro | NF-e | Parcial: falta não é erro | **Parcial:** só estrutura e soma | **Parcial:** presença, estrutura, código e soma. Percentual e valor do item não conferidos. |
| Simples puro | NFS-e | Não conferido: sem campo | Não conferido: campos. Falta não é erro | **Parcial**, após a Release 4: presença, base e valor. Percentual não conferido. |
| Híbrido | NF-e | Não se aplica | Não conferido: alíquota sem fonte. Falta do grupo é aviso | **Conferir** como regular. Base com aviso. |
| Híbrido | NFS-e | Não se aplica | Não conferido | **Conferir** após a Release 4. Base com aviso. |
| Excesso de sublimite | NF-e | Parcial: falta não é erro | Parcial: só estrutura e soma | **Parcial:** IBS regular e CBS zero conferidos. Percentual da CBS no Simples, não. |
| Excesso de sublimite | NFS-e | Não conferido | Não conferido | Parcial, após a Release 4 |
| Pendente | NF-e | Conferir como regular, como já é feito | Parcial: segue o tratamento do regime regular no período | **Conferir** como regular e parcial no `gTribSN` |
| Pendente | NFS-e | Não identificável | Não conferido | Parcial, após a Release 4 |
| MEI | NF-e | Falta: nada a apontar. Presença: aviso desde 30/10/2026 | Igual | Igual |
| MEI | NFS-e | Não conferido | Falta: nada a apontar. Presença: não conferido | Igual |

### 7.3 O que continua não conferido

| Item | O que falta |
|---|---|
| Percentual efetivo de IBS e CBS | RBT12, folha e, em parte, o anexo |
| Valor do item na NF-e do Simples | Fórmula ou campo de base oficial |
| Opção pelo regime regular no semestre | Consulta ao cadastro, fora do XML |
| Se o excesso de sublimite é real | Receita acumulada |
| Anexo III ou V | Fator "r" |
| Uso da 1ª faixa pelo art. 144-H | Histórico do contribuinte |
| Base do híbrido | Orientação sobre ICMS e ISS pagos no DAS |
| Valores de janeiro e fevereiro de 2027 | Ato que aplique o acordo do STF ao Simples |
| Todos os campos do Simples na NFS-e | Release 4 em produção, com esquemas e códigos de rejeição |
| cClassTrib 620001 a 620005 no Simples | Solução do conflito entre a tabela e a NT |

### 7.4 Ordem sugerida

Os itens 1 a 5 foram feitos na primeira etapa (seção 7.1).

1. **Ler os campos novos da NF-e** (`gTribSN` e `cAtivSN`), sem apontar nada.
2. **Soma e totais do `gTribSN` na NF-e.** Fonte fechada (1275, 1276, 1277 e 1284) e dado todo no XML.
3. **Combinação de regime e grupos na NF-e** (tabela da seção 4.1), a partir de 01/03/2027. É onde a autorização não barra.
4. **cClassTrib incompatível com o Simples**, pela coluna `tpRBSN`, que o projeto já importa. É uma conferência só (seção 4.3), como aviso e sem os monofásicos.
5. **MEI:** citar a dispensa do art. 106, § 1º, V, e trocar o erro da presença do grupo na NF-e por aviso.
6. **NFS-e**, só depois de a Release 4 publicar esquema e regras: ler os campos, identificar a modalidade e conferir base e valor.
7. **Híbrido na NFS-e**, reaproveitando as regras do regime regular.

Opção para depois, e só como aviso: informar quando o percentual estiver fora do intervalo possível do anexo. Em 2027 e 2028, para CRT 1 e Anexo I, a CBS iria de 0,6132% a cerca de 1,82%. É conta própria sobre as tabelas, e compra governamental, exportação, receita acima do limite e art. 144-H pedem ressalva. **Não recomendada como primeira etapa.**

### 7.5 Riscos e armadilhas

- **Tabela substituída:** os Anexos I a V da Resolução nº 190 não chegaram a valer, nem o Anexo V da nº 196.
- **Consolidado atrasado:** o Planalto não mostra a redação de 2027 da LC 123, e a base da Receita ainda não incorporou a nº 199.
- **Data desatualizada:** normas e notas técnicas ainda citam 01/01/2027, sem o acordo do STF e sem o Ato nº 27.
- **Campo fora de produção:** a NT 009 e a NT 008 (DANFSe) já descrevem campos que o esquema da NFS-e não aceita.
- **Casas decimais:** a NF-e aceita quatro e a NFS-e prevê duas. O IBS de 0,0068% não cabe em duas casas. Comparar uma nota com a outra daria erro falso.
- **Dois limites diferentes:** `regApTribSN` trata dos tributos federais e do ISS, e `regApIBSCBSSN`, do IBS e da CBS.
- **CRT 3 não é sempre regime regular:** com `tpRegimeIBSCBS` 2, 3 ou 4, é optante pendente e pode ter `gTribSN`.
- **Zero correto:** a CBS com alíquota zero é o preenchimento certo no CRT 2 sem regime regular.
- **Nota × PGDAS-D:** se divergirem, vale o PGDAS-D na apuração. Uma nota certa pode não bater com o DAS, e o contrário também.
- **Calendário apertado:** a Release 4 está prevista para 24/12/2026, oito dias antes de 01/01/2027.

## 8. O que ficou sem fonte oficial

1. Como fica a nota do Simples em janeiro e fevereiro de 2027, com o acordo do STF: os valores, em geral, e, no híbrido, também a exigência. O Comunicado Conjunto de 23/12/2026 indica o destaque, mas não é ato.
2. A fórmula do valor de IBS e CBS do Simples na NF-e.
3. A base de cálculo do híbrido, quanto a ICMS e ISS pagos no DAS.
4. O arredondamento de percentuais menores que 0,01% na NFS-e.
5. A data de produção do evento 412140.
6. Os códigos de rejeição da NFS-e para os campos do Simples ("EXXX").
7. Se a data do Ato nº 4, na redação do nº 27, para o optante pelo Simples alcança o MEI.
8. O uso do CST 620 por optante, diante do `tpRBSN` = 9.

## 9. Fontes e proveniência

Coleta em 22 e 23/12/2026. Os arquivos não foram incluídos no repositório.

### Leis

Base: `https://www.planalto.gov.br/ccivil_03/leis/lcp/`. Texto consolidado, em HTML.

| Documento | Data | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| LC 123/2006 | 14/12/2006 | `lcp123.htm` | 1.644.422 | `38ee48a6fee5d3cf17cc33057c5ce809acc0f853ba93661b02cd7db3c68725ca` |
| LC 214/2025 | 16/01/2025 | `lcp214.htm` | 5.404.163 | `be0f0fc4860650fc4c88984660b1d67fc0d6d7e00ab3285c5ced6691015d0aed` |
| LC 227/2026 | 13/01/2026 | `lcp227.htm` | 1.334.089 | `734f1e29c355976ce57501b254bc571595e2b3ef85e78bb379b3ab4272390c52` |
| LC 238/2026 | 21/10/2026, ed. extra | `lcp238.htm` | 32.861 | `83a6959a9be37ee0a372f4183bd211246db95768d76e973fc5c2397869aa3fa1` |

### Resoluções do CGSN

Endereço público: `https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/` seguido do número abaixo. O arquivo com hash é a visão vigente, em `https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/NÚMERO/visao/vigente`.

| Resolução | Número | Bytes | SHA-256 |
|---|---|---|---|
| nº 140/2018 (consolidada) | 92278 | 1.736.770 | `65a0fb7732b77baf60b5e33c407949339f5559421886151e426449281eaa9608` |
| nº 183/2025 | 147034 | 111.663 | `dd12a0ac09b2777caa5a8e87617ae0c4a80a69b98d23cd488797fc8de8a84ffd` |
| nº 186/2026 | 150653 | 27.366 | `f570c978b7af5733e155df010e46713aaf24c691446ab76a5a2bcde0b10feaf4` |
| nº 189/2026 | 150788 | 15.805 | `384298f8f6065da2ee0a8a1a35cd95506c50ab8d30255ef9dc75b045786a3fea` |
| nº 190/2026 | 152832 | 350.138 | `edef1d8b544426c98d8f7859e5fde66fa6cc746dbc6373e002bb026a3977aeee` |
| nº 191/2026 | 152781 | 22.016 | `e901ba6d5639f9e919cb140f2d96f3f1782143e6f1ba528dd5c59c63beae8ca7` |
| nº 194/2026 | 153801 | 18.422 | `77273e01268b92387fd26b3dccdeb21d0bf2f6b0560c9b1f68e339a3f3779468` |
| nº 195/2026 | 154194 | 12.003 | `f6bcf64a183ff64e5101db57d9d22e944cd9574e9fcc437884b246286b947a8e` |
| nº 196/2026 | 154694 | 156.234 | `b6e06ae2661e0e61004021c25c3aa4c76c7afd9d7df5c7e1f4141b3ae2c098f0` |
| nº 198/2026 | 154765 | 35.075 | `5b002b81a90eba7d3c00dc4daee01ea5a83678501e304c292c80384874566cb3` |
| nº 199/2026 | 155314 | 140.314 | `7800416c0f573134e5a6e3d91abf6b0e516cd61e76c342c4625e0e93ec2937ee` |

Anexos da Resolução nº 196, em `https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/154694/anexo/` seguido do número:

| Anexo | Número | Bytes | SHA-256 |
|---|---|---|---|
| I | 87477 | 179.552 | `1d5a2e01b55d1572b603db227d875cec7afd78e93bb28ccda49d8bd8114d8da3` |
| II | 87478 | 193.084 | `bbc0358064d0ab67109e77d49900dd64481885c525fa50687ba8bf6380dd0f99` |
| III | 87479 | 218.684 | `6f69ff8f9ad48b1c06aead505e0333e11859a1ca98c9bffe5e7deb19739af53a` |
| IV | 87480 | 193.568 | `f43abf935606d16a3728d91eb967e8a8266c916aa8d60baba52431d01707b84e` |
| V (substituído) | 87481 | 179.706 | `c5bad9145121eed320d1077eed135ae43cf47e5cbad46af6db83ccaf4b671538` |

Os valores fixos do MEI estão no Anexo XIII da Resolução nº 190 (ato 152832, anexo 85784; 61.418 bytes; SHA-256 `6a7e99859482d0b2d202dfb68f89aea2dd72ced2a01c4be95bdf8c086c50c1c5`).

### Atos conjuntos e STF

Os Atos Conjuntos nº 4, nº 7, nº 12 e nº 27/2026 e o Ato Técnico Conjunto nº 13/2026 já estão em [fontes-nfse.md](fontes-nfse.md#8-fontes-e-proveniência), com endereço e hash. Base: `https://www.cgibs.gov.br/upload/arquivos/`.

| Documento | Data | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| Ato Conjunto nº 9/2026 (conformidade em 2027) | 02/12/2026 | `202612/01174348-ato-conjunto-rfb-cgibs-9-01-12-docx.pdf` | 395.296 | `94caca551c33640b19e2baa68e841210e84e996c0771dde83af51cef92cd30f2` |
| Ato Técnico Conjunto nº 10/2026 (NT 2026.005 v1.00) | 30/10/2026 (arquivo) | `202610/30102301-atc-10-vf-assinado-assinado-261030-102245.pdf` | 923.644 | `75ce566980581dd4092961cabc67a19e627ba24d9d2140cb72473f54a416c966` |
| STF, ADI 8.053: homologação | 21/12/2026 | cópia local; endereço oficial a registrar | 216.490 | `fbcdf96baecdc3642f67c9746bda31b345ffddd7295cb751308f71481ef11968` |
| STF, ADIs 8.053 e 8.071: acordo | sem data preenchida | cópia local; endereço oficial a registrar | 212.653 | `4c097d40354788b598cca0a9b0d5dde9fb56962efe51e7a41a3551dcb6006c6f` |

### NF-e

Base: `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=`.

| Documento | Publicação | Código | Bytes | SHA-256 |
|---|---|---|---|---|
| NT 2026.005 v1.01 | 02/12/2026 | `zSgnErINMF8=` | 504.183 | `1fc8ba27a0aff4037aaad2a1a2af0f884f8b16d8f8ffc4d0be3b0468325ad897` |
| NT 2025.002 v1.61 | 09/12/2026 | `YtdheW9Fohk=` | 2.098.041 | `33ad7fa015878a9e0f1e7a84b93828e5cca39bdc1e87a26249726fa99f7b883f` |
| NT 2025.002 v1.62 | 24/12/2026 | `jSbrC2dPO8M=` | 2.049.381 | `31e2a73c09055732d8c7098539be674485badbe7d3d324670a52ff777b5fbc4e` |
| Esquemas PL_010i v1.03 (atual) | 21/12/2026 | `2ZYbFrRFKL8=` | 74.518 | `dcc86a2234395c6bb8ef8d45ca78adadc41bc384893c96dbf6100bafa134ce61` |
| Esquemas PL_010h v1.03 (com o evento 412140) | 13/11/2026 | `YhWikFoTxUo=` | 52.038 | `bcbf6b277f79a6983d69016dfe0430f09b8a191997a4706a24938acddc18dc81` |
| IT 2025.002 v1.71 (cClassTrib e `tpRBSN`) | 30/10/2026 | `Lt6DZCZap0g=` | 167.016 | `d104ce4df4d2fd8ea6329ce794d8d8ce03855f3adc1692b99f5446d87c4c71f8` |
| IT 2025.002 v1.80 (cClassTrib e `tpRBSN`) | 23/12/2026 | `twJ9haV4jgE=` | 127.898 | `7b6808ad24ef7fb97731cfac012cf12d486a4da4190e44269313b2ba0c4e017c` |

### NFS-e

A NT 009 v1.02, a NT 008 v1.03.01, o Anexo VI v1.04.02 e o leiaute 1.02 em produção já estão em [fontes-nfse.md](fontes-nfse.md#8-fontes-e-proveniência). Foram baixados de novo em 23/12/2026 a NT 009, a NT 008 e o Anexo VI, com o mesmo hash. O Anexo I e os esquemas de Produção Restrita são **idênticos** aos de produção, com o mesmo hash.

- [Cronograma das releases da NT 009](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009), modificado em 18/12/2026
- [Release 2 e cronograma inicial](https://www.gov.br/nfse/pt-br/noticias/cgnfs-e-informa-disponibilizado-no-ambiente-de-testes-o-release-2-das-evolucoes-da-nota-tecnica-009), 25/11/2026
- [Releases 1 a 3 em produção](https://www.gov.br/nfse/pt-br/noticias/releases-1-2-e-3-em-producao), 08/12/2026

### Manuais e comunicados (orientação, não norma)

Base dos manuais: `https://www8.receita.fazenda.gov.br/SimplesNacional/Arquivos/manual/`.

| Documento | Versão | Arquivo | Bytes | SHA-256 |
|---|---|---|---|---|
| Documentação de apoio ao PGDAS-D 2027 | 12/12/2026 | `Documentacao_de_Apoio_ao_PGDAS-D_2027.pdf` | 291.730 | `9613ff0dbc3c6df3db58fb77c86b9740b2fed84da11e2b9df669e8062e9d2800` |
| Roteiro do módulo de receitas brutas anteriores | 12/12/2026 | `Roteiro do Módulo de RB anteriores.pdf` | 1.636.658 | `a9a0c53b02620cd40d8e35230c73d6eed352bddd7ccf852e3061382f1c4481ae` |
| Manual da opção pelo regime regular | 07/10/2026 | `Manual opção regime regular IBS e CBS no Simples Nacional.pdf` | 1.760.570 | `46be3150314ece2f9ae888702a0c9f00a5a76cdfb89e80f48edc459569caec95` |
| Perguntas e respostas do Simples (item 2.27) | 09/10/2026 | `PerguntaoSN.pdf` | 1.759.275 | `08667b6c34527f12bce5db5391b377e3ed84f8dff6ba37b142427bb05a50d73f` |
| Perguntas e respostas do MEI (sem IBS e CBS) | 29/04/2025 | `PerguntaoMEI.pdf` | 472.496 | `1077686dd7a1332283a765f815e4b0e2db8f4ecc788a3ce386f50811a50aa757` |

O que acrescentam:

- O roteiro diz que os dados de receita e folha servem para o sistema **disponibilizar, a partir de janeiro de 2027, as alíquotas efetivas** necessárias à emissão das notas. Os prazos são 20/12/2026 e 20/01/2027.
- Sem manifestação, valem os dados pré-preenchidos pelo fisco, com correção posterior. Uma alíquota "oficial" na nota pode mudar depois.

Comunicado da Receita Federal com o Comitê Gestor do IBS:

- [Comunicado Conjunto RFB/CGIBS de 23/12/2026](https://www.gov.br/fazenda/pt-br/canais_atendimento/imprensa/notas-conjuntas/comite-gestor-do-IBS-e-receita-federal-emitem-comunicado-conjunto-sobre-adiamento-da-reforma-tributaria), publicado às 18h24 e atualizado às 19h40, no site do Ministério da Fazenda. O Portal da NF-e o divulgou em Avisos em 24/12/2026.
- **Não há arquivo para baixar**, só a página, que muda a cada acesso. O texto do corpo, lido em 25/12/2026, tem 9.431 caracteres e SHA-256 `7ea59034fea0ab4bce751253ac43bff0fe539868827f8505c506053f7d63c778`. O cálculo vai de "Em cumprimento ao Acordo" até "a partir de março de 2027.", sem marcação HTML, com espaços seguidos reduzidos a um, em UTF-8.

Comunicados do Portal do Simples:

- [CGSN define prazos de opção para 2027](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=c739e03c-8482-473f-8e82-f38ec3b13637), 17/04/2026
- [CGSN atualiza regras do Simples para a reforma](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=e595d010-1e04-4c3b-95d9-185fc58594b5), 12/08/2026
- [PGDAS-D é atualizado para atender à reforma](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=92a6104d-cbde-490c-9aa0-aebcca3d3310), 13/11/2026
- [Módulo de receitas anteriores entra em produção](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=b15a7f65-be25-4641-8cdd-e8477a4b5db4), 04/12/2026
- [Documentação de apoio ao PGDAS-D 2027](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=acc81bc4-b65e-4be9-8db1-c9cb3d637aa6), 11/12/2026
- [Documentação da nova API do PGDAS-D](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=3e681201-a3be-4164-8089-d48e0bbf0644), 17/12/2026
- [Orientação para o MEI desenquadrado por excesso de receita](https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/NoticiaCompleta.aspx?id=c89ad002-be81-401e-8b4f-9fdbd0879fd7), 18/12/2026

Página de notícia pode mudar sem aviso. Para virar fundamento de regra, o texto teria de ser arquivado com data.

### Limites deste levantamento

- O art. 112 dos regulamentos do IBS e da CBS foi visto só pelas remissões dos atos.
- As resoluções foram lidas na base de normas da Receita, e não na página do DOU. Edição e página são as informadas por essa base.
- O pacote de apoio ao PGDAS-D 2027 (arquivo zip com o de-para de atividades) foi localizado, mas não foi analisado.
- O manual completo do PGDAS-D 2027 não foi localizado. O manual disponível no portal é o de 2018.
- Nenhuma fonte de terceiros foi usada como prova. Buscas na internet serviram só para achar as páginas oficiais.
- A leitura jurídica é técnica e não substitui parecer.
