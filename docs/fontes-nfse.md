# NFS-e nacional: levantamento de fontes

Situação em 22/12/2026. Este documento só levanta fontes.

**Atualização de 25/12/2026:** o Ato Conjunto RFB/CGIBS nº 27, de 22/12/2026, adiou para 01/03/2027 parte das datas de início da emissão. Mudaram as seções 1, 4, 6, 7 e 8. O Comunicado Conjunto RFB/CGIBS de 23/12/2026, que é só orientação, entrou na seção 4. O restante segue como em 22/12/2026.

## 1. Conclusões

1. Há fonte oficial para conferir a NFS-e do regime regular emitida a partir de 01/01/2026: alíquotas, CST, cClassTrib, base e valores.
2. O destaque é exigido desde **01/10/2026** para os serviços da lista da LC 116/2003 em geral. Quase todos os demais casos começam em 01/03/2027. Só os "outros serviços" da alínea "h" continuam em 01/01/2027 (seção 4).
3. Para o Simples Nacional, a conferência de valores não tem base suficiente: o leiaute em produção não tem campo para o IBS e a CBS apurados pelo Simples.
4. Há dois leiautes em produção ao mesmo tempo, 1.01 e 1.02, com campos em lugares diferentes. É preciso ler os dois.
5. O acordo do STF adia a cobrança e as alíquotas de 2027 para 01/03/2027. Ele não trata das datas de emissão da NFS-e. O Ato Conjunto nº 27/2026 mudou parte delas, mas não cita o acordo.

## 2. Base legal

| Assunto | Fonte | O que diz |
|---|---|---|
| Documento fiscal | LC 214/2025, art. 60 | Toda operação exige documento eletrônico. O valor consignado é confissão do valor devido. |
| NFS-e nacional | LC 214/2025, art. 62, §§ 1º a 6º | Desde 01/01/2026, o Município autoriza o emissor nacional ou compartilha as notas do emissor próprio. O CGNFS-e define o leiaute. Vale até 31/12/2032. |
| Base de cálculo | LC 214/2025, art. 12, § 2º | Ficam fora da base IBS, CBS, desconto incondicional, reembolsos documentados e, de 2026 a 2032, ISS, ICMS, PIS e COFINS. |
| Alíquotas de 2026 | LC 214/2025, arts. 343 e 346 | IBS estadual 0,1%; CBS 0,9%. |
| Alíquotas de 2027 e 2028 | LC 214/2025, arts. 344 e 347 | IBS 0,05% estadual e 0,05% municipal; CBS de referência menos 0,1 ponto percentual. |
| Redução em 2026 | LC 214/2025, art. 348, III, "a" | A redução se aplica às alíquotas de 2026. |
| Regimes específicos em 2026 | LC 214/2025, art. 348, III, "b" | As alíquotas de 2026 também se aplicam a eles, com as bases de cálculo próprias, exceto nos combustíveis dos arts. 172 a 180. |
| Simples em 2026 | LC 214/2025, art. 348, III, "c" | As alíquotas de 2026 **não se aplicam** às operações dos optantes pelo Simples Nacional. |
| Dispensa de recolhimento | LC 214/2025, art. 348, § 1º | Quem cumpre as obrigações acessórias fica dispensado de recolher em 2026. |
| Prazo para corrigir | LC 214/2025, art. 348, §§ 3º e 4º | Havendo autuação em 2026, há 60 dias para suprir a falta, o que extingue a penalidade. |
| Simples e MEI | LC 214/2025, art. 41 | Seguem as regras próprias. O optante pelo Simples pode escolher o regime regular do IBS e da CBS. |
| Crédito de quem compra | LC 214/2025, arts. 47 e 48 | Depende de documento idôneo e dos valores destacados, inclusive em compra de optante pelo Simples. |
| Crédito em compra do Simples | LC 123/2006, art. 23, §§ 1º-A e 2º, na redação da LC 214/2025 e da LC 227/2026 | O § 1º-A dá crédito igual ao cobrado no regime único. O § 2º manda informar no documento a alíquota aplicável ao crédito. |
| MEI | LC 123/2006, art. 18-A, § 3º, V, na redação da LC 214/2025 | IBS e CBS em valor fixo mensal, conforme o Anexo VII. |
| Regras de emissão | Ato Conjunto RFB/CGIBS nº 12/2026, arts. 23 a 40 | Define quando usar a NFS-e, a data de competência, ajustes da base, substituição e eventos. |

Três pontos do Ato Conjunto nº 12/2026 pesam na conferência:

- **Data:** o art. 27, § 1º, manda informar em "data de competência" (`dCompet`) a data do pagamento, da entrega ou do término do serviço, conforme o caso. Essa é a data que define a alíquota, e não a de emissão.
- **Emissor:** o art. 28, § 2º, obriga ao emissor nacional o MEI, a ME/EPP do Simples, as operações sem ISS e as notas de ajuste.
- **Condomínio:** o art. 40 dispensa até 31/12/2028 a NFS-e da taxa condominial para o condomínio do art. 34.

## 3. Leiaute

### 3.1 Versões

| Leiaute | Base técnica | Situação |
|---|---|---|
| 1.01 | NT 004 e NT 007 | Em produção. Data de desligamento ainda não divulgada. |
| 1.02 | NT 009, releases 1 a 3 | Em produção desde 08/12/2026, em endereços próprios. |

A NT 009 v1.02 também descreve campos que **ainda não estão** no leiaute 1.02 em produção: `opSimpNac` = 4, `regApIBSCBSSN`, `gTribSN`, notas de débito e crédito e vínculo de pagamento. O campo `indZFMALC` também não está nos esquemas 1.01 nem 1.02.

Situação do [cronograma das releases da NT 009](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009), conferida em 23/12/2026 (página modificada no mesmo dia):

| Release | Produção restrita | Produção |
|---|---|---|
| Release 1 | 20/10/2026, implantada | 08/12/2026, implantada |
| Release 2 | 24/11/2026, implantada | 08/12/2026, implantada |
| Release 3 | 07/12/2026, implantada | 08/12/2026, implantada |
| Release 4 | 24/12/2026, prevista | 24/12/2026, prevista |

A Release 4 traz as mudanças do Simples Nacional. Até ela entrar em produção e ser revisada, Simples e MEI seguem como "não conferido".

### 3.2 Onde ficam os dados

Espaço de nomes: `http://www.sped.fazenda.gov.br/nfse`. A NFS-e tem um só serviço por nota, sem itens.

| Dado | Caminho |
|---|---|
| Regime do prestador | `NFSe/infNFSe/DPS/infDPS/prest/regTrib/opSimpNac` (1 não optante, 2 MEI, 3 ME/EPP) |
| Competência | `NFSe/infNFSe/DPS/infDPS/dCompet` |
| Declarado pelo emitente | `NFSe/infNFSe/DPS/infDPS/IBSCBS` |
| CST e cClassTrib no 1.02 | `.../IBSCBS/valores/trib/CST` e `cClassTrib` |
| CST e cClassTrib no 1.01 | `.../IBSCBS/valores/trib/gIBSCBS/CST` e `cClassTrib` |
| Calculado pelo sistema | `NFSe/infNFSe/IBSCBS` |
| Base | `NFSe/infNFSe/IBSCBS/valores/vBC` |
| Alíquotas | `.../valores/uf`, `.../valores/mun` e `.../valores/fed` |
| Valores | `NFSe/infNFSe/IBSCBS/totCIBS` (`gIBS` e `gCBS`) |

### 3.3 Obrigatoriedade no arquivo

Nos dois leiautes, os grupos IBSCBS são opcionais na estrutura (ocorrência 0-1), com esta nota: "Para optantes dos Simples Nacional, os grupos IBSCBS só serão obrigatórios a partir de 2027".

No 1.02, a regra E0855 rejeita a nota sem IBS/CBS com competência a partir de 01/10/2026. Os comunicados do CGNFS-e de 07/08/2026 e 29/10/2026 dizem o contrário: a falta do grupo não gera rejeição. O de agosto limita isso a 31/12/2026 e avisa que a nota fica em desconformidade. Portanto, **nota autorizada não prova que o destaque estava dispensado**.

## 4. Calendário

Fonte: Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, III e § 1º, na redação dos Atos Conjuntos nº 7/2026 e nº 27/2026. As datas valem para fatos geradores a partir delas.

| Alínea | Operação | Regime regular | Simples sem regime regular | Redação |
|---|---|---|---|---|
| a | Plataformas digitais e serviços que intermedeiam | 01/03/2027 | 01/03/2027 | Ato nº 7 |
| b | Subitens 1.03, 1.05 e 1.09 da LC 116 | 01/03/2027 | 01/03/2027 | Ato nº 7 |
| c | Subitem 16.01 (transporte municipal) | 01/03/2027 | 01/03/2027 | Ato nº 7 |
| d | Demais serviços da lista da LC 116 | **01/10/2026** | **01/03/2027** | Ato nº 4 |
| e | Bens imateriais fora da lista e sem ICMS | **01/03/2027** | **01/03/2027** | Ato nº 27 |
| f | Taxas e outras receitas de condomínio | **01/03/2027** | **01/03/2027** | Ato nº 27 |
| g | Locação de bens móveis; locação, cessão onerosa e arrendamento de imóveis | **01/03/2027** | **01/03/2027** | Ato nº 27 |
| h | Outros serviços | 01/01/2027 | **01/03/2027** | Ato nº 7 |

A coluna "Redação" vale para o regime regular. No Simples, a data vem do § 1º, na redação do Ato nº 27.

**Pessoa física:** as datas de 2026 desta tabela não valem para ela. Os regulamentos adiam a obrigação para 01/01/2027, e o nanoempreendedor está dispensado até 31/12/2028. As fontes estão em [contexto-confirmado.md](contexto-confirmado.md#4-pessoa-física-resultado-do-estudo-d8), seção 4.

### O que o Ato Conjunto nº 27/2026 mudou

- **Publicação e vigência:** Diário Oficial da União de 23/12/2026, edição 241-C, Seção 1 - Extra C, página 4, e site do CGIBS no mesmo dia. Vigora desde a publicação (art. 2º).
- **Alíneas "e", "f" e "g":** de 01/01/2027 para 01/03/2027.
- **Alínea "h":** não foi citada. Continua em 01/01/2027, na redação do Ato nº 7.
- **Simples (§ 1º):** o adiamento para 01/03/2027 alcança os optantes "não optantes pelo regime regular da CBS e do IBS", em todos os documentos do artigo. O texto novo não traz mais os incisos I e II do Ato nº 7, que separavam 01/01/2027 e 01/03/2027.
- **Simples com regime regular:** saiu do § 1º. Pelo texto, segue a coluna do regime regular desde que a opção produza efeito, a partir de 01/01/2027. Nenhum ato diz como o acordo do STF se aplica a ele em janeiro e fevereiro de 2027. O Comunicado Conjunto de 23/12/2026 indica o destaque, sem criar obrigação ([fontes-simples.md](fontes-simples.md#51-obrigação-de-emitir), seção 5.1).
- **MEI:** não é citado.

O item 99 da lista nacional separa parte dessas alíneas: 99.02 (bens imateriais), 99.03 (imóveis), 99.04 (bens móveis) e 99.05 (condomínio). O 99.01 é residual (NT 007, item 3.a). O Anexo B em produção, porém, só lista o 99.01.01. Por isso, uma nota com 99.01 não prova que a operação é da alínea "h".

### Efeito do acordo do STF (ADIs 8.053 e 8.071)

O acordo foi homologado em 21/12/2026, com eficácia imediata, e o referendo do plenário está pendente.

**O que o texto diz:**

- A cobrança da CBS e as novas alíquotas do IBS passam de 01/01/2027 para 01/03/2027 (cláusulas 1.2 e 2.2).
- Até 28/02/2027 continua o regime de 31/12/2026, inclusive PIS, COFINS, ICMS e ISS (cláusulas 1.2, 1.4 e 1.5).
- Sobre obrigações acessórias, há só compromissos gerais de antecedência e testes (cláusula 5). Não há nova data de emissão.

**O que orienta o Comunicado Conjunto RFB/CGIBS de 23/12/2026** (endereço e hash do texto em [fontes-simples.md](fontes-simples.md#manuais-e-comunicados-orientação-não-norma)):

- O cronograma do Ato nº 4, com os Atos nº 7 e nº 27, está mantido, inclusive para o que começa em 01/01/2027.
- O destaque segue como teste até 28/02/2027, sem cobrança.
- Desde 01/01/2027, o destaque deve usar as alíquotas de 2027: CBS de 10,4% e IBS de 0,1%.
- Os atos e notas técnicas serão ajustados "nos próximos dias".

Comunicado orienta, mas não cria obrigação. Nenhuma regra da NFS-e muda com ele, porque a conferência só cobre a competência de 2026.

**Leitura proposta, a confirmar:**

- Em janeiro e fevereiro de 2027, o acordo leva a manter IBS 0,1% estadual e CBS 0,9%, e o comunicado orienta a usar as alíquotas de 2027. Na NF-e, a alíquota desses meses não é comparada.
- A data de 01/01/2027 continua escrita só para a alínea "h" no regime regular. O comunicado mantém essa data.
- O leiaute muda duas fórmulas em 01/01/2027: a da base deixa de descontar PIS e COFINS, e a do total passa a somar IBS e CBS. Pelo acordo, isso deveria ocorrer só em 01/03/2027. No caso da base, a LC 214 mantém a exclusão até 2032.

## 5. O que dá para conferir com fonte

Vale para nota do **regime regular** (`opSimpNac` = 1), nos leiautes 1.01 e 1.02.

| Conferência | Fonte | Cuidado |
|---|---|---|
| Falta do grupo IBSCBS desde 01/10/2026, serviço da alínea "d" | Atos nº 4, nº 7 e nº 27; art. 60 da LC 214 | Excluir os subitens 1.03, 1.05, 1.09 e 16.01. Plataforma digital não é identificável com segurança no arquivo. |
| CST e cClassTrib existem, combinam e estão vigentes | IT 2025.002, já em `packages/dados` | Usar `dCompet`. |
| cClassTrib permitido na NFS-e | IT 2025.002, coluna da NFS-e (73 dos 182 códigos) | Dois códigos divergem do Anexo VIII (seção 7, item 7). |
| Alíquotas de 2026: 0,10 / 0,00 / 0,90 | LC 214, arts. 343, 346 e 348, III, "b" | Estender até 28/02/2027 conforme o acordo. Diferença em cClassTrib de regime específico (010001, 010002 e 011003 na NFS-e) é aviso, porque a tabela não traz a alíquota do código. |
| Percentual de redução conforme o cClassTrib | IT 2025.002 e LC 214, art. 348, III, "a" | Compra governamental altera a alíquota. |
| Alíquota efetiva em 2026 | Anexo I (E1577, E1549 e E1554) | Todas as reduções da tabela cabem em duas casas com as alíquotas de 2026. |
| IBS e CBS = base × alíquota | LC 214, arts. 12, 343 e 346; fórmulas do Anexo I | As regras oficiais (E1568, E1572 e E1582) comparam com a Calculadora. O arquivo fala em margem de R$ 0,01. |
| Soma do IBS estadual com o municipal | Fórmula de `vIBSTot` no Anexo I | A regra oficial (E1556) também compara com a Calculadora. |
| Base em 2026 | LC 214, art. 12; Anexo I (E1530) | Só sem ajustes, com ISS, PIS e COFINS informados sem ambiguidade. |
| Total da nota em 2026 = valor líquido | Anexo I (E1555) | Não aplicar a competências de 2027 por enquanto. |
| Tributação regular presente quando o cClassTrib exige | IT 2025.002; Anexo I (E0964 e E0965) | Só os códigos 550016 e 550022 na NFS-e. |

Também há fonte para dois avisos fora do cálculo:

- NFS-e de ME/EPP com competência a partir de 01/11/2026 emitida por sistema municipal (comunicado do CGNFS-e de 29/10/2026).
- cIndOp inexistente na tabela oficial (Anexo VII ou Anexo C). A tabela ainda não está em `packages/dados`.

## 6. O que fica "não conferido"

| Situação | Motivo |
|---|---|
| Valores de ME/EPP do Simples | O leiaute em produção não tem o grupo do Simples (`gTribSN`), e o optante pelo regime regular não é identificável com segurança. |
| MEI | Recolhe valor fixo mensal. Não há fonte que diga como destacar por nota. |
| Falta do grupo em janeiro e fevereiro de 2027, na alínea "h" ou no Simples com regime regular | Efeito do acordo do STF sobre a emissão não esclarecido. |
| Base com ajustes, repasses ou reembolsos | Depende de documentos de terceiros (Ato nº 12, arts. 36 a 38). |
| Base com PIS e COFINS retidos | A NT 007 relata preenchimento errado desses campos, o que reduz a base indevidamente. |
| Imóveis (99.03) e condomínio (99.05) | Redutores e regime próprio não aparecem por completo na nota. |
| Percentual de diferimento | Sem fonte que ligue o percentual ao código. Mesmo critério já adotado na NF-e. |
| Escolha do cClassTrib | O Anexo VIII relaciona serviço e código, mas um serviço pode admitir mais de um. No máximo, aviso. |
| Local de incidência | Depende de fatos fora do arquivo. |
| Notas de ajuste (débito e crédito) | Regras tachadas no Anexo VI e campos fora de produção. |
| Zona Franca de Manaus e áreas de livre comércio | `indZFMALC` não está nos esquemas em produção. |
| Notas transcritas de leiaute municipal (`tpEmis` = 2) e XML próprio de prefeitura | A origem não segue o padrão nacional. |
| NFS-e Via e NFS-e Digi | Documentos próprios. A Digi tem leiaute preliminar e nenhum cronograma localizado. |

## 7. Dúvidas em aberto

1. **Rejeição (E0855).** O leiaute 1.02 manda rejeitar; os comunicados dizem que não. Qual regra roda em produção? E a partir de 01/01/2027?
2. **Emissão em janeiro e fevereiro de 2027.** **Respondida em parte pelo Ato nº 27:** as alíneas "e" a "g" e o Simples sem regime regular começam em 01/03/2027. Falta saber se a alínea "h" e o Simples com regime regular são exigidos antes disso, com o regime de 2026 mantido.
3. **Fórmulas de 01/01/2027.** A base e o total do leiaute serão ajustados para 01/03/2027?
4. **PIS e COFINS na base.** A LC 214 manda excluir até 2032, mas o leiaute para de descontar em 2027. Em janeiro e fevereiro essas contribuições ainda existem.
5. **Simples a partir de 2027.** Onde informar IBS e CBS se o grupo do Simples não está em produção? Vale o mesmo para quem optou pelo regime regular.
6. **MEI.** A data do Simples no Ato nº 4, na redação do nº 27, alcança o MEI? O art. 41 da LC 214 trata os dois separadamente.
7. **Planos funerários e de animais.** O Anexo VIII indica para NFS-e os códigos 011001 e 011005, que a tabela da NF-e reserva à DeRE. O Ato nº 12, art. 26, III, manda alguns emitentes, como os do Simples, usar NFS-e nesses regimes. Qual tabela prevalece?
8. **Arredondamento em 2027.** Com IBS de 0,05%, as reduções de 30%, 50% e 70% dão 0,035%, 0,025% e 0,015%, e o campo só aceita duas casas. Não há critério publicado nos documentos lidos.
9. **Fim do leiaute 1.01.** Sem data.
10. **Versões do Anexo VII.** A NT 009 v1.02 cita a v1.02.01, o ATC nº 7 aprovou a v1.02 e o portal oferece a v1.03.00.
11. **Regras que dependem da Calculadora oficial.** O Audita não pode consultá-la com dados da nota. As conferências teriam de se apoiar na lei e nas tabelas.

## 8. Fontes e proveniência

Um robô compara, de segunda a sexta, as tabelas desta seção, os comunicados e o cronograma da seção 3.1 com as páginas oficiais. Ele também acompanha a LC 214/2025 ([seção 9.5](fontes-correlacao-nfse.md#95-robô-das-fontes) das fontes de correlação). Ele lê este arquivo, por isso as linhas precisam manter o formato. Detalhes em [packages/dados/README.md](../packages/dados/README.md).

Coleta em 22/12/2026. Os arquivos não foram incluídos no repositório. A coluna "Publicação" traz a data do documento ou a do nome do arquivo quando a publicação não foi confirmada.

Base A: `https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/`. Os arquivos do portal exigem o sufixo `/@@download/file`.
Base B: `https://www.cgibs.gov.br/upload/arquivos/`.

### Atos

| Documento | Publicação | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| Ato Conjunto nº 1/2025 | 23/12/2025 | B: `202609/09104120-ato-conjunto-rfb-cgibs-n-1-de-22-de-dezembro-de-2025.pdf` | 164.068 | `ef8fd7902133b8df13adfc9bf194634f972953f0f2de891769ecbf438d042181` |
| Ato Conjunto nº 4/2026 | 31/07/2026 | B: `202607/31091735-20260730-16h30-ato-conjunto-rfb-cgibs-na-c2-ba-4-260731-090909.pdf` | 867.240 | `4a76f0afbf30655716d7488314f736dd17188c0ac7955720eb9ebf17cd771c0e` |
| Ato Conjunto nº 7/2026 | 13/11/2026 | B: `202611/13061456-ato-conjunto-7-rfb-cgibs-alteracao-ato-4.pdf` | 360.573 | `6a8c6a2605435333685af3112744eb78b6cd50e3afc10a8005db2699b72484b6` |
| Ato Conjunto nº 12/2026 | 14/12/2026 | B: `202612/14071000-ato-conjunto-rfb-cgibs-12-09-12-dou-958751507-0-1.pdf` | 1.636.608 | `8592ea31275d4a19d4a4f16a07b7fa21374081c7a800a58c370106f75e433d59` |
| Ato Técnico Conjunto nº 1/2026 (NT 008 v1.02 e NT 009 v1.0) | 01/08/2026 (arquivo) | B: `202608/01153321-am-ato-tecnico-conjunto-rfb-e-cgibs-ratificacao-nts-dfes-revisao-assinado.pdf` | 517.244 | `6fc8aecc0a362bbde5fc4551d58c931459423948cc95601113638272bd64c1a1` |
| Ato Técnico Conjunto nº 7/2026 (NT 009 v1.01) | 01/10/2026 | B: `202610/01120218-nfse-e-nfsevia-atc-rfb-sufis-cgibs-diretoria-executiva-n-7-de-28-de-setembro-de-2026.pdf` | 899.323 | `95f2427ac7f5dc81997a600850e6ac0fda4521006ccbafe70779f24f65c9ab57` |
| Ato Técnico Conjunto nº 13/2026 (NT 009 v1.02 e Anexo VI v1.04.02) | 02/12/2026 | B: `202612/01174325-ato-tecnico-conjunto-13-2026-dfes-nfse-dere.pdf` | 972.055 | `6c4d7e4ac76bda0abb8310f6fdd27deb2d18557d17ef30e65a33312ab9a50852` |
| Ato Técnico Conjunto nº 15/2026 (NT 008 v1.03) | 15/12/2026 | B: `202612/11072359-ato-tecnico-conjunto-n-15-nfse-vf.pdf` | 962.698 | `c3d03773236c51f98947ea8deb2677826b0ef3895f0dce605a384edd02284a01` |
| Ato Conjunto nº 27/2026 | 23/12/2026 | B: `202612/23212123-ato-conjunto-rfb-cgibs-27pdf-261223-212048.pdf` | 369.704 | `5f6c71e0ef0fc5740e5d5e34fc5feb6bdc30a0e47eb2ec138d6fc37e0aac38ea` |

O Ato Conjunto nº 27/2026 foi conferido em 25/12/2026. O texto do arquivo é o mesmo da [publicação no Diário Oficial da União](https://www.in.gov.br/web/dou/-/ato-conjunto-rfb/cgibs-n-27-de-22-de-dezembro-de-2026-752399106). Os avisos e achados apontam para o arquivo do CGIBS, porque não foi localizada cópia no Portal da NF-e.

Nos avisos e achados, o link do Ato Conjunto nº 12/2026 abre a cópia do Portal da NF-e (`https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=twppWb2SCpo=`, 1.005.171 bytes, SHA-256 `76f8abbe6a8333fbdf1daa49a073c06f3aa2114180e0183c402adf188e97d137`), conferida em 23/12/2026.

### Leiaute e tabelas em produção

| Documento | Publicação | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| Anexo I, leiaute e regras 1.01 | 09/02/2026 (arquivo) | A: `documentacao-atual/anexo-i-sefin-adn-dps-nfse-snnfse-v1.01-20260209.xlsx` | 215.196 | `de5bc492959eadc8bfa7540e16939995924f2188f743648eaf84d3b31e9eeb7c` |
| Anexo I, leiaute e regras 1.02 | 10/12/2026 (arquivo) | A: `documentacao-atual/anexo-i-sefin-adn-dps-nfse-snnfse-v1-02-20261210.xlsx` | 256.638 | `8cfdca673129cba16ec570a6cc87a13251b367f14947f7e6c11e6f82ca068f6a` |
| Esquemas XSD 1.01 | 09/02/2026 (arquivo) | A: `documentacao-atual/esquemas-xsd-v1.01-20260209.zip` | 65.640 | `e7935cbd9470527c6cc32984c1b2263e614183bf0139ce2733eaaed2de9a8072` |
| Esquemas XSD 1.02 | 08/12/2026 (arquivo) | A: `documentacao-atual/esquemas-xsd-v1.02-20261208.zip` | 40.174 | `1674752917cda3f7d7ba318c4550e2dd9a1c5af93009680f24f42616db4529e3` |
| Anexo B, NBS e lista de serviços v1.01 | 22/01/2026 (arquivo) | A: `documentacao-atual/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx` | 85.008 | `e74b0be8ad204e458932efb1716225a3fb5703a84e5475ce5c4c6789d1c61b1a` |
| Anexo C, cIndOp v1.01 | não informada | A: `documentacao-atual/anexo-c-indop-ibscbs-snnfse-v1.01.xlsx` | 13.746 | `f59f066c5c3584ac26cc07d9b23f9fb6713e4bc9212b5e37fededf9244f29d15` |

### Notas técnicas e anexos da Reforma

| Documento | Publicação | Endereço | Bytes | SHA-256 |
|---|---|---|---|---|
| NT 004 v1.1 | 19/08/2025 | A: `rtc/nt-004-se-cgnfse-novo-layout-rtc.pdf` | 633.860 | `2948499a5e3cb1f8e4102246bb9c231f54dd3aafb177b2163920408d02d5f30c` |
| NT 005 v1.1 | 19/11/2025 | A: `rtc/nt-005-se-cgnfse-novo-layout-rtc.pdf` | 642.527 | `c4edd43536dd69b370704532f64c1bdb2a754ac89dd5eb84b16ad9efb3d4d8fb` |
| NT 007 v1.0 | 07/02/2026 | A: `rtc/nt-007-se-cgnfse-v1-0.pdf` | 377.947 | `24e46b39fcf73d40b8241147b2c0607159893fd5934f16f63f3103343972cf05` |
| NT 008 v1.03.01 (DANFSe) | 15/12/2026 (arquivo) | A: `rtc/nt-008-se-cgnfse-danfse-20261215-v-1-03-01.pdf` | 1.745.289 | `3a40559653db1cf789497efb5498fc9f40aab5d4ec24006274128a66a4b75949` |
| NT 009 v1.02 | 23/10/2026 | A: `rtc/nt-009-se-cgnfse-v1-02.pdf` | 733.215 | `1f68683881d15ec09af01a786ed52861dad0af18d5878665d23d082a5f75a3b0` |
| NT 011 v1.0 (NFS-e Digi) | não informada | A: `rtc/nt-011-se-cgnfse-v1-0.pdf` | 471.026 | `0e196059983c4f9c882005a55021618153b802ca0a71086c76ea5bd5d8894310` |
| Anexo VI v1.04.02 | não informada | A: `rtc/anexovi-leiautesrn_rtc_ibscbs-v1-04-02-nt009.xlsx` | 297.879 | `5c585d80f6c789bd0180131ae526829ced4a4833d89c7d0c323be8965c319697` |
| Anexo VII, cIndOp v1.03.00 | não informada | A: `rtc/anexovii-indop_ibscbs_v1-03-00-nt009.xlsx` | 27.475 | `95f30a44ee94adeea57fb92f3a0337b1e62fdc106f393e73894087889be9e5aa` |
| Anexo VIII, correlação v1.02.00 | 26/10/2026 (arquivo) | A: `rtc/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx` | 151.656 | `12cc80bc92687856b47e961b98cdbaa3f8cae568c099b3ef71994e73482ac7d0` |

A NT 009 v1.02 tem dois arquivos oficiais. O assinado está no pacote do ATC nº 13 (775.358 bytes, SHA-256 `8c20bd622196cc57cb23b043514309e483968a6d8d5c998d8e103f2b9e9bb013`). Os textos não são idênticos: além de numeração e quebras de linha, o arquivo do portal acrescenta uma menção a serviço continuado (`indServCont` = 1). Nada nos campos de cálculo mudou.

### Já em `packages/dados`

CST, cClassTrib e crédito presumido (IT 2025.002) e alíquotas da CBS (IT 2026.002) já estão no manifesto, com fonte e hash.

### Comunicados do CGNFS-e

- [Prazos para destaque de IBS/CBS](https://www.gov.br/nfse/pt-br/noticias/cgnfs-e-orienta-sobre-os-prazos-para%20destaque-de-ibs-cbs-nas-notas-fiscais-de-servico), 07/08/2026
- [Leiaute em produção e preenchimento de IBS/CBS](https://www.gov.br/nfse/pt-br/noticias/nfs-e-nacional-confira-oas-rientacoes-sobre-leiaute-em-producao-regras-de-preenchimento-de-ibs-cbs-e-status-da-nota-tecnica-009), 29/10/2026
- [Emissor nacional para optantes do Simples](https://www.gov.br/nfse/pt-br/noticias/nfs-e-informa-diretrizes-sobre-a-obrigatoriedade-da-emissao-da-nfs-e-nacional-para-optantes-do-simples-nacional), 29/10/2026
- [Ato Conjunto nº 7/2026](https://www.gov.br/nfse/pt-br/noticias/cgnfs-e-informa-ato-conjunto-rfb-cgibs-no-7-2026-atualiza-o-cronograma-de-obrigatoriedade-de-emissao-da-nfs-e-para-ibs-e-cbs), 13/11/2026
- [Releases 1, 2 e 3 em produção](https://www.gov.br/nfse/pt-br/noticias/releases-1-2-e-3-em-producao), dezembro de 2026

Página de notícia pode mudar sem aviso, por isso não tem hash aqui. Para virar fundamento de regra, o texto teria de ser arquivado com data.

### Limites deste levantamento

- Os arts. 112 e 115 dos regulamentos (Decreto nº 12.955/2026 e Resolução CGIBS nº 6/2026) foram lidos no texto próprio em 27/12/2026, depois deste levantamento ([contexto-confirmado.md](contexto-confirmado.md)).
- A resolução do CGSN sobre o emissor nacional foi vista só pelo comunicado do portal.
- Os Atos Conjuntos nº 19 a 23, publicados em 22/12/2026, foram checados pela ementa e por busca de termos. Nenhum muda o calendário da NFS-e. O nº 27, publicado no dia seguinte, muda (seção 4).
- O texto do acordo do STF foi lido em cópia PDF sem data preenchida (212.653 bytes, SHA-256 `4c097d40354788b598cca0a9b0d5dde9fb56962efe51e7a41a3551dcb6006c6f`). O endereço oficial da cópia ainda precisa ser registrado.
- A leitura do acordo do STF é técnica e não substitui parecer jurídico.
