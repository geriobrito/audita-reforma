# Correlação tributária da NFS-e: fontes e escopo da Fase 4

Situação em 25/12/2026. Este documento levanta fontes e desenha o escopo. As decisões C1 a C4 foram aprovadas, e a primeira entrega (F1, F2 e listas parciais) está implementada na regra `CR109` e no aviso `cNBS`.

Complementa [fontes-nfse.md](fontes-nfse.md), que trata do leiaute, das alíquotas e do calendário, e [fontes-simples.md](fontes-simples.md).

Palavras usadas aqui:

- **Correlação:** a ligação entre o serviço (cTribNac, NBS) e o tratamento do IBS e da CBS (CST, cClassTrib, cIndOp).
- **Correlação fechada:** a fonte oficial e o XML bastam para concluir, sem depender de fato que a nota não mostra.
- **Lista fechada:** relação da lei em que todos os itens têm código NBS.

## 1. Conclusões

1. **Nenhuma fonte com força de regra diz qual cClassTrib cada serviço deve usar.** A única tabela oficial que liga serviço, NBS, cIndOp e cClassTrib é o Anexo VIII da NFS-e. O próprio portal avisa que ele é "apenas um trabalho inicial" e que não há regra de negócio baseada nele.
2. **O que a lei prova é o contrário: quais NBS um cClassTrib de redução admite.** Isso fecha só para **200029** (saúde, Anexo III da LC 214) e **200041** (educação desportiva, art. 141, I).
3. **Outros cinco códigos têm lista parcial:** 200028, 200038, 200039, 200043 e 200044. Os anexos deles têm itens sem NBS, e um serviço fora da lista pode estar certo.
4. **Não há como afirmar o cClassTrib "esperado" de um serviço comum só com o XML.** Até o par com um único código no Anexo VIII pode receber outro, como exportação, imunidade ou operação não onerosa.
5. **O sistema da NFS-e quase não barra correlação errada.** Nenhuma rejeição publicada cruza cTribNac com NBS, nem NBS com cClassTrib. Nota autorizada não prova classificação correta.
6. **As fontes oficiais se contradizem** em cIndOp, em NBS de saúde e em imóveis (seção 10). Nesses pontos, o resultado tem de ser "não conferido".
7. **Escopo proposto:** a Fase 4 começa por apontar incompatibilidade provada pela lei, e não por sugerir o código certo.

## 2. Fontes oficiais e o que cada uma prova

Endereços, tamanhos e hashes estão na seção 12.

| Fonte | Versão e vigência | O que prova | O que não prova |
|---|---|---|---|
| LC 214/2025, com a LC 227/2026 | Texto consolidado do Planalto | Reduções, imunidades, regimes e local da operação. Nos Anexos II, III, IX, X e XI, a NBS dos serviços reduzidos | Qual cClassTrib usar, salvo quando a tabela oficial remete ao anexo |
| LC 214, art. 492, II e § 2º | Vigente | A NBS da lei é a da Portaria Conjunta nº 2.000/2018. Mudança futura da NBS não altera as listas | |
| Decreto nº 12.955/2026 e Resolução CGIBS nº 6/2026 | 30/04/2026, com alterações posteriores | Regulamentam a CBS e o IBS. O art. 12 repete a regra do local da operação | Não trazem tabela de serviço por cClassTrib |
| IT 2025.002 | v1.80, publicada em 23/12/2026, já em `packages/dados` | CST e cClassTrib existentes, vigência, redução e documento permitido. São 73 códigos aceitos na NFS-e | Qual serviço usa cada código |
| LC 116/2003, lista anexa | Vigente | Os subitens de serviço do ISS | Nada sobre IBS e CBS |
| Anexo B da NFS-e | v1.01, em produção | Os 338 cTribNac e as 918 NBS que o sistema aceita | Ligação entre os dois: são duas listas separadas |
| NBS 2.0 (Portaria Conjunta RFB/SCS nº 2.000/2018) | Vigente | Códigos e descrições oficiais: 920 códigos completos | Tratamento tributário |
| NEBS 2.0 | Notas explicativas da NBS | Ajuda a interpretar o alcance de cada código | Não substitui solução de consulta |
| Anexo C (cIndOp) | v1.01, na pasta "documentação atual" | cIndOp aceitos no leiaute 1.01, com o local da operação | Qual serviço usa cada cIndOp |
| Anexo VII (cIndOp) | v1.03.00, com vigência indicada a partir de 01/11/2026 na produção restrita | O mesmo, com códigos novos e a coluna da NFS-e | Se já vale em produção (seção 10) |
| **Anexo VIII (correlação)** | v1.02.00, 26/10/2026 | O entendimento preliminar da equipe da NFS-e | **Obrigação ou erro.** Nenhuma nota técnica, Anexo I ou ato conjunto lido o cita |
| Anexo I (leiaute e regras) | 1.01 e 1.02 | Campos e rejeições | Mérito da classificação |
| Atos Conjuntos nº 4, 7, 12 e 27 | Ver seção 6 | Início da obrigação e conteúdo da nota | Classificação por serviço |

### Por que o Anexo VIII não sustenta erro

- **Aviso oficial**, na [página da RTC](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc): "O Anexo VIII é apenas um trabalho inicial, ainda em desenvolvimento. Não há regras de negócio baseadas nele nos ambientes do Piloto RTC e de Produção."
- **Sem ratificação.** O Ato Técnico Conjunto nº 7 ratifica os Anexos VI e VII, não o VIII.
- **Instável.** Teve três versões em 13 meses:

| Versão | Publicação | Pares serviço + NBS | Pares que mudaram de cClassTrib | Pares que mudaram de cIndOp |
|---|---|---:|---:|---:|
| 1.00 | 24/09/2025 | 895 | | |
| 1.01 | 02/04/2026 | 980 | | |
| 1.02 | 26/10/2026 | 997 | 107 desde a 1.00; 23 desde a 1.01 | 362 desde a 1.00; 88 desde a 1.01 |

- **Contradiz a lei** em pelo menos dois pares de saúde (seção 10).

## 3. Campos do XML

`D` é `NFSe/infNFSe/DPS/infDPS`. Onde os leiautes diferem, os dois caminhos aparecem.

| Campo | Caminho | Papel na correlação |
|---|---|---|
| cTribNac | `D/serv/cServ/cTribNac` | Serviço com seis dígitos. O Anexo VIII usa os quatro primeiros, salvo nos códigos 99 |
| cNBS | `D/serv/cServ/cNBS` | Nove dígitos, opcional na estrutura. É a ponte com os anexos da LC 214 |
| xDescServ | `D/serv/cServ/xDescServ` | Texto livre. Não serve para concluir nada |
| CST e cClassTrib | 1.01: `D/IBSCBS/valores/trib/gIBSCBS/`; 1.02: `D/IBSCBS/valores/trib/` | Tratamento declarado |
| cIndOp | `D/IBSCBS/cIndOp`; obrigatório no grupo no 1.01, opcional no 1.02 | Tipo da operação e local dela |
| Município de incidência | `NFSe/infNFSe/IBSCBS/cLocalidadeIncid` | Resultado do cIndOp. Não confundir com `cLocIncid`, do ISS |
| Local da prestação | `D/serv/locPrest` | Declarado pelo emitente. Vale para alguns cIndOp |
| Regime do prestador | `D/prest/regTrib/opSimpNac` | Define se a nota entra no escopo |
| Regime especial municipal | `D/prest/regTrib/regEspTrib` | O valor 5 (autônomo) é do ISS. Não prova o autônomo do IBS e da CBS |
| Tomador | `D/toma` | Endereço e tipo de pessoa. Não mostra se é contribuinte, imune ou órgão público |
| Destinatário | 1.01: `D/IBSCBS/indDest` e `dest`; 1.02: `D/indDest` e `D/dest` | Define o local em alguns cIndOp |
| Compra governamental | `D/IBSCBS/tpEnteGov` e `tpOper` | Redutor próprio. Já é "não conferido" |
| Imóvel | `D/IBSCBS/imovel` | Localização e redutores |
| Evento | `D/serv/atvEvento` | Local do evento |
| Comércio exterior | `D/serv/comExt` e `locPrest/cPaisPrestacao` | Indício de exportação, sem prova do consumo no exterior |
| ISS | `D/valores/trib/tribMun/tribISSQN` e `tpImunidade` | Exportação e imunidade **do ISS**. Não provam as do IBS e da CBS |
| Retenções | `tribMun/tpRetISSQN` e, em `tribFed`, `vRetCP`, `vRetIRRF`, `vRetCSLL` e `piscofins/tpRetPisCofins` | Só mostram o que foi declarado. Não mostram o que era devido |
| Diferimento | `D/IBSCBS/valores/trib/gIBSCBS/gDif` | Percentual declarado. Falta fonte que ligue percentual e código |
| Benefício municipal | `D/valores/trib/tribMun/BM/nBM` | Só do ISS |
| Zona Franca | `indZFMALC` | Só na NT 009. Fora dos esquemas 1.01 e 1.02 |

O Audita já lê cTribNac, cNBS, CST e cClassTrib. **Ainda não guarda cIndOp.**

## 4. O que o XML permite concluir

### 4.1 Correlação fechada

| # | Conferência | Fonte | Leiaute |
|---|---|---|---|
| F1 | cClassTrib **200029** exige NBS do Anexo III: `1.2301.xx.xx`, `1.2302.xx.xx` ou `1.2603.00.00` (23 códigos completos) | LC 214, art. 130 e Anexo III; IT 2025.002 | Ambos |
| F2 | cClassTrib **200041** exige a NBS `1.2205.12.00` | LC 214, art. 141, I; IT 2025.002 | Ambos |
| F3 | Grupo IBSCBS presente exige cNBS | Anexo I, E0322 | Ambos |
| F4 | cNBS precisa existir na lista | Anexo I, E0316; Anexo B | Ambos |
| F5 | cTribNac precisa existir na lista | Anexo I, E0310; Anexo B | Ambos |
| F6 | cIndOp que não está em nenhuma tabela oficial publicada é inválido | Anexos C e VII; E0901 | Ambos |
| F7 | cTribNac 99.03 exige cIndOp iniciado por `02` | Anexo I, E0902 | 1.02 |
| F8 | Prestação em águas marítimas exige cIndOp de `100101` a `100601` | Anexo I, E0915 | 1.02 |

F1 e F2 mostram que **o par é incompatível**, mas não dizem qual dos dois códigos está errado: pode ser o cClassTrib ou a NBS.

O Anexo VIII indica 200029 para duas NBS fora do Anexo III, `1.2201.11.00` e `1.2303.00.00` (seção 10). Elas saem como "não conferido": o Anexo VIII não é fonte de regra, mas não dá para afirmar incompatibilidade onde uma tabela oficial sugere o par.

F3 a F5 já são barradas na emissão. F7 cai em nota que hoje já é "não conferida" (imóveis). O ganho prático está em F1, F2 e, em parte, F6.

### 4.2 Lista parcial: não fecha

| cClassTrib | Lista | Por que não fecha |
|---|---|---|
| 200028 | Anexo II, educação | O item 9 (educação especial) não tem NBS e pode ser prestado "de modo isolado" |
| 200038 | Anexo IX, insumos agropecuários | O item 34 (melhoramento genético e biotecnologia) não tem código |
| 200039 | Anexo X, cultura | Os itens 49 a 54 (direitos de obras teatrais) não têm NBS, e o art. 139 exige produção nacional |
| 200043 e 200044 | Anexo XI, segurança | Há itens "pendente de classificação". O 200043 exige órgão público; o 200044, sócio brasileiro com 20% do capital |

### 4.3 O caminho inverso: da NBS para o cClassTrib

Uma nota com NBS do Anexo III e cClassTrib 000001 (tributação integral) sugere redução não aplicada. Há base na lei, mas o caso é mais fraco que F1:

- O nome da NBS pode ser mais amplo que o da lei. `1.2205.12.00` é "educação desportiva **e recreacional**", e a lei reduz só a desportiva. `1.2205.13.00` é "línguas **estrangeiras** e de sinais", e a lei reduz a língua de sinais e as línguas de povos originários.
- `1.2301.99.00` é um código residual. `1.2603.00.00` também aparece no Anexo VIII com tributação integral.
- As fontes lidas não dizem se o contribuinte pode deixar de aplicar a redução.

As 17 NBS de `1.2301.11.00` a `1.2301.98.00` têm a mesma descrição na NBS e no Anexo III. Para elas, o sinal é forte e pode entrar numa etapa posterior, no máximo como aviso.

### 4.4 O que depende de fatos fora do XML

| Fato | Exemplos de código |
|---|---|
| Requisitos do prestador | 200052 (18 profissões; a pessoa jurídica cumpre cinco requisitos do art. 127), 200016 (instituição de pesquisa), 200042 (clube filiado), 200044 (sócio brasileiro) |
| Natureza do adquirente | 200040 e 200043 (órgão público), compra governamental |
| Autônomo | 000006, 200055, 200056 |
| Consumo no exterior | 410004, 410027 |
| Operação sem pagamento | 410001, 410003, 410026, 410999 |
| Imunidade ou nanoempreendedor | 410005 a 410010, 410035 |
| Localização e lei municipal | 200026 e 200045 (reabilitação urbana), Zona Franca e áreas de livre comércio |
| Contrato e destino do imóvel | 200027, 200046, 221001 |
| Uso e destino do insumo | 200038, 515001 (diferimento) |
| Suspensão | 550016, 550022 |
| Local da operação | Prestação presencial ou à distância, compra centralizada pela matriz, domicílio cadastral (LC 214, art. 11, §§ 3º a 5º) |
| Retenção devida | Contrato, regime do tomador e lei municipal |

A tabela da NFS-e aceita 43 códigos que o Anexo VIII não traz, e vários servem a qualquer serviço, como exportação, imunidade e operação não onerosa. Por isso, a ausência de um código no Anexo VIII também não prova erro.

## 5. Onde há ambiguidade

### Números do Anexo VIII v1.02

| Medida | Resultado |
|---|---:|
| Subitens de serviço | 208 |
| Subitens com mais de uma NBS | 126 (máximo de 75, no 16.02) |
| NBS distintas | 731 |
| NBS com mais de um cClassTrib | 193 |
| Pares serviço + NBS | 997 |
| Pares com um só cClassTrib | 789 (79%) |
| Pares com um só cClassTrib e um só cIndOp | 545 (55%) |
| Pares só com 000001 | 522 (52%) |

Dos 789 pares com código único, 267 apontam código que depende de requisito, regime ou documento próprio, e não 000001.

### Por tema

| Tema | O que o Anexo VIII indica | Por que é ambíguo |
|---|---|---|
| Tecnologia (1) | 000001; em parte, 200043 e 200044 | Depende do adquirente ou da composição societária |
| Pesquisa (2) | 000001 ou 200016 | Só instituição de pesquisa sem fins lucrativos tem o benefício |
| Saúde (4) | 200029; planos em 820001 | Redução pela lista da lei. Plano de saúde segue regime próprio |
| Veterinária (5) | 000001, 200038, 200052, 011005, 820003 | Animal de produção, profissão, serviço comum ou plano |
| Engenharia e arquitetura (7.01, 7.03, 7.19) | 000001, 200038, 200045, 200052 | Requisitos da sociedade e destino do serviço |
| Construção (7.02, 7.05) | 200045 e 200046 (200038 em um par de cada), nunca 000001 | Obra em zona de reabilitação e redutores do regime de imóveis |
| Educação (8) | 200028, 200025, 000001 | Etapa de ensino, vínculo com o Prouni ou curso livre |
| Intermediação (10) | 000001, 200046, 820007, 010002, 011003 | O código depende do que é intermediado |
| Eventos e cultura (12, 13) | 000001 ou 200039 | Produção nacional e autoria brasileira |
| Financeiros (15) | 820007 na maior parte | Tributação por outro documento (DeRE) |
| Transporte municipal (16.01) | 000001, 200021, 400001 | Meio de transporte e caráter público coletivo |
| Outros transportes (16.02) | 000001 em 75 NBS | cClassTrib estável, mas o cIndOp muda entre carga e passageiro |
| Profissões (17.14, 17.19) | 200052 | Escritório que não cumpre o art. 127 usa tributação integral |
| Funerários (25) | 000001, 200029, 011001, 820002 | A mesma NBS serve a serviço, plano e cemitério |
| Bens imateriais (99.02) | 000001, 200038, 200039 | Natureza do direito e produção nacional |
| Locação e cessão de imóveis (99.03) | 200027, 221001, 200026, 200048 | Prazo, opção pelo regime de transição e tipo de hospedagem |
| Locação de bens móveis (99.04) | 000001, com 4 cIndOp por NBS | O local depende da retirada ou da entrega |
| Serviço misto | A nota tem um só cTribNac e uma só NBS | O XML não mostra as partes do serviço |

## 6. Vigência

| Ponto | Situação | Efeito na correlação |
|---|---|---|
| Data que vale | `dCompet`, conforme o Ato Conjunto nº 12, art. 27, § 1º | A tabela aplicada é a da competência, não a da emissão |
| cClassTrib da NFS-e | Os 73 códigos começam em 01/01/2026, sem data final | Existência estável em 2026. Seis linhas foram atualizadas em 01/12/2026 |
| LC 227/2026 | Mudou os arts. 11, X, e 142, II | O texto consolidado mostra as duas redações. Os Anexos II e III não têm marca de alteração |
| Anexo IX | Pode ganhar itens por ato conjunto a cada 120 dias (art. 138, § 10) | A lista precisa de data inicial e final |
| Leiaute 1.01 e 1.02 | Os dois em produção | Mudam os caminhos e as rejeições. F1 e F2 não dependem do leiaute |
| cIndOp | O Anexo I 1.02 separa "até DD/MM/AAAA" e "a partir de DD/MM/AAAA", sem preencher a data | Não se sabe quando o código muda de significado em produção |
| Release 4 (Simples) | "Em desenvolvimento". O cronograma mostra 15/01/**2026**, provável erro de digitação | Simples continua "não conferido". Não presumir a data |
| Janeiro e fevereiro de 2027 | O acordo do STF mantém o regime de 2026 até 28/02/2027 | Muda alíquota e cobrança. Não muda as listas de NBS |
| Início da emissão | O **Ato Conjunto nº 27/2026** passou para 01/03/2027 as alíneas "e" (bens imateriais), "f" (condomínio) e "g" (locações) e o Simples não optante pelo regime regular | Falta de grupo antes disso não é erro. A alínea "h" (outros serviços) não foi citada e segue em 01/01/2027 |
| Competência a partir de 2027 | O Audita confere NFS-e com competência até 31/12/2026 | A Fase 4 não amplia esse limite |

O Ato nº 27 é posterior ao levantamento de [fontes-nfse.md](fontes-nfse.md) e responde em parte à dúvida 2 da seção 7 dele. Aquele documento já traz a nova redação, com a proveniência.

## 7. O que o sistema já rejeita

Regras do Anexo I. Pelas colunas dele, as rejeições E0310, E0316 e E0322 valem tanto na emissão nacional quanto na recepção de notas dos municípios, mas não em nota emitida por decisão judicial ou administrativa.

| Rejeição | O que barra | Leiaute |
|---|---|---|
| E0310, E0316 | cTribNac ou NBS inexistente | Ambos |
| E0318, E0320, E0322 | Falta de NBS em exportação, importação ou nota com IBS e CBS | Ambos |
| E0901 | cIndOp inexistente ou não aceito na NFS-e | Ambos |
| E0859, E0860 | cIndOp proibido ou obrigatório conforme o CST | 1.02 |
| E0902 | 99.03 com cIndOp fora do grupo `02` | 1.02 |
| E0915 | Águas marítimas com cIndOp incompatível | 1.02 |
| E0928 | Grupo de imóvel em serviço que não é de imóvel | Ambos |
| E0944 | Redutor social fora da locação residencial (NBS 1.1002.10.00) | 1.02 |
| E0958, E0959 | cClassTrib não aceito na NFS-e ou de outro CST | Ambos |
| E0964, E0965 | Tributação regular indevida ou ausente | Ambos |
| E1550 a E1552 | Redução da CBS indevida, ausente ou diferente da prevista para o cClassTrib | Ambos |

**Nenhuma barra:**

- cTribNac que não combina com a NBS;
- NBS que não combina com o cClassTrib, inclusive 200029 com NBS fora da saúde;
- cIndOp que não combina com o serviço, fora dos casos acima;
- redução sem o requisito do prestador ou do adquirente;
- tributação integral em serviço com redução;
- exportação ou imunidade sem fundamento.

Esses erros só apareceriam depois. O valor destacado na nota é confissão do valor devido (LC 214, art. 60, § 1º). A apuração assistida parte dos documentos fiscais e, se o contribuinte não se manifestar, presume-se correta (art. 46, §§ 1º e 4º). O fisco ainda pode lançar diferenças depois (art. 46, § 7º). Nenhuma fonte lida diz que a apuração assistida revisará a classificação do serviço.

Regra publicada também não prova regra em execução: a E0855 está no leiaute 1.02, e os comunicados dizem que a falta do grupo não gera rejeição.

## 8. Escopo proposto da Fase 4

**Princípio:** só há achado quando a lei e o XML bastam. Fonte preliminar, fonte em conflito ou fato fora da nota não geram erro.

| Resultado | Quando | O que o usuário vê |
|---|---|---|
| Incompatível | F1 ou F2 falha | "A regra aceita: NBS relacionada no Anexo III", a NBS encontrada, a base legal e a orientação de conferir **os dois** códigos |
| Não conferido | cClassTrib de lista parcial (4.2) com NBS fora da lista, ou conflito entre fontes | O motivo e a informação que falta |
| Sem manifestação | Demais notas | Nada na nota. O limite fica descrito na documentação e no site |

O achado não informa cClassTrib "esperado" nem diferença em reais, porque não se sabe qual dos dois códigos está errado.

### Dentro da primeira entrega

- Prestador do regime regular (`opSimpNac` = 1), nota regular, leiautes 1.01 e 1.02, com os mesmos limites de escopo já aplicados às regras CR101 a CR108.
- Competência de 01/01/2026 a 31/12/2026.
- Conferências F1 e F2.

### Fora, como "não conferido"

- Simples Nacional, MEI, nanoempreendedor e autônomo;
- Zona Franca de Manaus, áreas de livre comércio e outras áreas especiais;
- retenções, compra governamental, imóveis, condomínio e notas de ajuste;
- exportação, imunidade, suspensão e diferimento;
- local da operação e escolha do cIndOp;
- escolha do cClassTrib em serviço comum.

### Quando o cenário esperado poderá existir

Só se o Anexo VIII, ou outra tabela, for ratificado por ato conjunto ou virar regra de rejeição em produção. Até lá, um "cClassTrib esperado" seria invenção.

## 9. Implementação futura

### 9.1 Ordem

| Etapa | Conteúdo | Depende de |
|---|---|---|
| 0 | Atualizar `fontes-nfse.md` com o Ato nº 27, em PR próprio | Feita em 25/12/2026 |
| 1 | Pacote de dados com as listas de NBS da LC 214 | Feita |
| 2 | Leitura de `cNBS`, sem regra nova | Feita |
| 3 | Regra F1 e F2, com entrada no registro de regras | Feita: `CR109` |
| 4 | "Não conferido" das listas parciais | Feita: aviso `cNBS`, que também cobre a contradição 1 da seção 10 |
| 5 | Vigilância das fontes novas pelo robô | Feita para a LC 214 e o aviso do Anexo VIII (9.5) |
| 6 | cIndOp inexistente (F6) | Decisão C5 |
| 7 | Redução possivelmente não aplicada (4.3) | Decisão C6 |

### 9.2 Pacotes de dados

| Conjunto | Origem | Usar agora? |
|---|---|---|
| Listas de NBS por anexo da LC 214 | Planalto | **Sim** |
| NBS 2.0, códigos e descrições | Portaria nº 2.000/2018 e Anexo B | Sim, só para validar as listas e abrir as posições, como `1.2302` |
| cIndOp | Anexos C e VII | Depois da decisão C5 |
| Correlação do Anexo VIII | Portal da NFS-e | **Não.** Preliminar e instável |

Antes de copiar qualquer arquivo para o pacote MIT, confirmar as condições de uso da fonte. O texto de lei e de ato oficial não tem proteção autoral (Lei nº 9.610/1998, art. 8º, IV). As planilhas técnicas do portal precisam dessa análise.

### 9.3 Proveniência

Cada linha da lista precisa apontar o dispositivo e guardar o texto como está na lei. Formato sugerido:

```json
{
  "cClassTrib": "200029",
  "nbs": "1.2302",
  "match": "prefix",
  "listStatus": "closed",
  "legalText": "Serviços de cuidado e assistência a idosos e pessoas com deficiência em unidades de acolhimento",
  "legalBasis": "LC 214/2025, art. 130 e Anexo III, item 27",
  "validFrom": "2026-01-01",
  "validTo": null
}
```

- `listStatus` é `closed` ou `partial`. Lista parcial nunca gera achado.
- Item sem NBS também entra, com `nbs` nulo. É ele que torna a lista parcial.
- O manifesto guarda endereço, data da coleta, SHA-256 **do trecho normalizado** e SHA-256 do conjunto gerado. A página do Planalto muda de hash a cada acesso, por um script de segurança, mesmo com o texto igual.
- Erro de digitação da lei fica registrado, e não corrigido em silêncio: o Anexo III, item 29, traz `1.2301.99.0`, com um dígito a menos.

### 9.4 Testes

- Toda NBS da lista existe na NBS 2.0 e no Anexo B.
- Total fixo por anexo: 13 códigos completos no II e 23 no III.
- 200029 com cada NBS do Anexo III não gera achado; com NBS vizinha, gera.
- `1.2201.11.00` e `1.2303.00.00` com 200029 dão "não conferido", e não achado.
- Lista parcial nunca gera achado, em nenhuma combinação.
- Os 997 pares do Anexo VIII, rodados fora do pacote, não geram achado. É a melhor prova contra falso positivo.
- Mesmos casos nos leiautes 1.01 e 1.02, e nas datas 31/12/2025, 01/01/2026, 31/12/2026 e 01/01/2027.
- cNBS ausente, malformada ou com pontuação.
- As fixtures atuais mantêm o resultado. Qualquer mudança é listada no PR.
- Só XML sintético.

### 9.5 Robô das fontes

O robô da NFS-e roda de segunda a sexta e só avisa: nenhuma lista ou regra muda sozinha. Os Anexos B, C, I, VII e VIII já eram vigiados, porque estão registrados em [fontes-nfse.md](fontes-nfse.md). O robô **não lê este documento**.

| Fonte da CR109 | O que o robô compara | O que gera aviso |
|---|---|---|
| [LC 214/2025 no Planalto](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm) | Os seis trechos registrados em `packages/dados/src/nbs-lists.ts`: Anexos II, III, IX, X e XI e art. 141, I. O texto é normalizado e o hash é o do pacote | Trecho diferente, com as linhas que entraram e saíram |
| [Dados abertos do Senado](https://legis.senado.leg.br/dadosabertos/legislacao/40180341) | Normas e decisões que atingiram a lei, por dispositivo | Norma nova nos arts. 129, 130, 138, 139, 141 ou 142, ou nesses anexos, com nome e data |
| [Página da RTC](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc) | O texto que declara o Anexo VIII preliminar | Texto alterado ou retirado. **Nesse caso, reabrir a decisão C3**, da qual dependem as NBS `1.2201.11.00` e `1.2303.00.00` |

- **Fora da CR109:** as outras alterações da LC 214 aparecem só no resumo da execução.
- **Vigência:** o robô não a interpreta. Quem lê a norma e decide é o mantenedor.
- **Duas fontes, porque nenhuma basta:** o Planalto mostra o texto atual, mas não diz qual norma o mudou. O Senado diz a norma, mas pode demorar a registrá-la.
- **Na dúvida, avisa:** alteração sem dispositivo informado pelo Senado conta como ligada à CR109. Trecho não encontrado ou lista incompleta é falha de leitura, e não "sem mudança".
- **Página do Planalto:** ela muda a cada acesso, por um script de segurança. Por isso o hash é o de cada trecho, nunca o da página.

Continuam fora do robô:

| Fonte | Como seria comparada |
|---|---|
| LC 214, art. 492 | Texto do artigo |
| Decreto nº 12.955 e resoluções do CGIBS que o acompanham | Texto dos artigos citados e listagem de atos novos |
| Página da NBS no MDIC e resoluções do comitê gestor | Listagem de arquivos novos |
| Atos do CGIBS | Listagem de atos novos. Hoje só aparecem se o portal da NFS-e noticiar |

## 10. Contradições e lacunas

### Contradições entre fontes oficiais

| # | Ponto | Fontes | Tratamento |
|---|---|---|---|
| 1 | O Anexo VIII indica 200029 para `1.2201.11.00` (creche) e `1.2303.00.00` (vulnerabilidade social), no subitem 4.17. O Anexo III não traz nenhuma das duas | LC 214 × Anexo VIII | "Não conferido". O Anexo VIII não é fonte de regra (C3), mas o contribuinte pode ter seguido o guia oficial. Exceção registrada em `NFSE.disputedNbs`, só para esses dois pares |
| 2 | `030102` e `050102` indicam o endereço do adquirente no Anexo C e o local da prestação no Anexo VII v1.03 | Anexo C × Anexo VII | Não conferir o local |
| 3 | O Anexo C tem `030103`, `030104`, `050103` e `050104`, que não estão no Anexo VII v1.03. O VII traz, para a NFS-e, sete códigos que não estão no C | Anexo C × Anexo VII | Só apontar código ausente das duas tabelas |
| 4 | O Anexo VIII indica cIndOp `030101` e cClassTrib 200048 em 99.03.01, mas a E0902 exige cIndOp `02` | Anexo VIII × Anexo I | Imóvel já é "não conferido" |
| 5 | O Anexo VIII usa `080101`, `130101` e `130201`, que o Anexo VII não marca para a NFS-e | Anexo VIII × Anexo VII | Não usar |
| 6 | 011001 e 011005 estão no Anexo VIII, e a IT 2025.002 os reserva à DeRE | Anexo VIII × IT 2025.002 | Já é "não conferido" |
| 7 | O Anexo VIII liga 200038 a `1.0102.35.20`, `1.1404.49.00`, `1.1415.00.00` e `1.1105.60.00`, fora do Anexo IX. A lei cita `1.1404.41.00`, que o Anexo VIII não liga | LC 214 × Anexo VIII | A lista já é parcial |
| 8 | O Anexo VIII liga 200039 a `1.0105.50.00`. A lei cita `1.0105.70.00` | LC 214 × Anexo VIII | A lista já é parcial |
| 9 | O Anexo B não tem `1.0402.29.00`, `1.0403.29.00` e `1.0904.40.00`, que estão na NBS, e tem `9.9999.99.99`, que não está | NBS × Anexo B | Para o documento, vale o Anexo B. Para a lei, a NBS |
| 10 | A LC 214 chama a portaria da NBS de "RFB/**SECEX**". O ato é "RFB/**SCS**", como diz o Decreto nº 12.955 | LC 214 × Decreto | Citar o nome correto e registrar a diferença |

### Lacunas sem fonte

1. Tabela com força de regra que ligue serviço a cClassTrib.
2. Data em que o Anexo VII v1.03 passa a valer em produção.
3. Data da Release 4.
4. Regra para o contribuinte que não aplica a redução a que tem direito.
5. Percentual de diferimento por cClassTrib.
6. Campo para Zona Franca e áreas de livre comércio nos esquemas publicados.
7. Tabela nacional de retenções por serviço para IBS e CBS.
8. Anúncio de que a apuração assistida revisará a classificação.

## 11. Decisões do mantenedor

| # | Decisão | Recomendação |
|---|---|---|
| C1 | Começar só por F1 e F2? | **Aprovada.** São as únicas correlações fechadas pela lei. A cobertura é pequena, mas defensável |
| C2 | Gravidade de F1 e F2 | **Aprovada: aviso.** A incompatibilidade é certa, mas não se sabe qual código está errado |
| C3 | Usar o Anexo VIII? | **Aprovada: não**, nem como sugestão na tela, até ser ratificado. Usar só em testes contra falso positivo |
| C4 | Mostrar "não conferido" em toda nota? | **Aprovada: não.** Só quando o cClassTrib for de lista parcial com NBS fora dela. Um aviso em toda nota esconderia os que importam |
| C5 | Qual tabela de cIndOp vale? | **A união dos Anexos C e VII**, só para código inexistente, até haver data oficial de produção |
| C6 | Apontar redução possivelmente não aplicada? | **Depois**, só nas 17 NBS da seção 4.3, como aviso e sem valor em reais |
| C7 | Ampliar o robô para Planalto, MDIC e atos do CGIBS? | **Sim**, em PR próprio, junto com o pacote de dados ou antes dele |
| C8 | Atualizar `fontes-nfse.md` com o Ato nº 27? | **Aprovada e feita** em 25/12/2026, em PR próprio |
| C9 | Informar as contradições ao canal oficial do Anexo VIII? | **Sim**, se o mantenedor quiser. O portal pede sugestões por e-mail |

C1 a C4 definiram a primeira entrega e foram aprovadas em 25/12/2026. C5, C6, C7 e C9 seguem em aberto.

## 12. Fontes e proveniência

Coleta em 25/12/2026. Nenhum arquivo foi incluído no repositório. Os documentos já registrados em [fontes-nfse.md](fontes-nfse.md) (Atos nº 4, 7 e 12, Anexos I, B, C, VI, VII e VIII v1.02 e notas técnicas) não se repetem aqui. Eles foram conferidos de novo em 25/12/2026, e nenhum mudou.

Base A: `https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/`, com o sufixo `/@@download/file`.
Base B: `https://www.cgibs.gov.br/upload/arquivos/`.
Base C: `https://www.gov.br/mdic/pt-br/`.

### Leis e regulamentos

| Documento | Endereço | Bytes | SHA-256 |
|---|---|---|---|
| LC 214/2025 consolidada | <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm> | 5.404.163 | `840f653c4ea69630950529266ec151fb530bb144ea234fd4cf17e401384fe3e3` (muda a cada acesso) |
| LC 116/2003 | <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm> | 104.392 | `29871c47fa4f88411c24ffd826e538445e1532d41795adfd851f8ae44d14677f` |
| Decreto nº 12.955/2026 | <https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm> | 3.410.281 | `835caebf2c1f327a71f548beaf8c2b8c193e2418afa39065f4fcbbc60736f41e` |
| Resolução CGIBS nº 6/2026 | B: `202604/30084927-res-cgibs-n-6-30-abr-2026-regulamenta-o-ibs.pdf` | 2.896.452 | `9ed7032ef9c25bbee51bdb5e90f60e1ad01a2bf56cb41a28221c3db7f61d419a` |
| Resolução CGIBS nº 13/2026 | B: `202607/22121010-resolucao-cgibs-n-13-de-22-de-julho-de-2026.pdf` | 481.153 | `527f5b01b2c8effd984c0334ab1c3068d3926f4f77f90d023211758ee67f7222` |
| Resolução CGIBS nº 23/2026 | B: `202612/02165956-resolucao-cgibs-n-23-2026.pdf` | 603.349 | `abf4727cd372eb3bc665b61ea7edb39256320ae6917323433e0e18fd72803894` |
| Ato Conjunto RFB/CGIBS nº 27/2026 | B: `202612/23212123-ato-conjunto-rfb-cgibs-27pdf-261223-212048.pdf` | 369.704 | `5f6c71e0ef0fc5740e5d5e34fc5feb6bdc30a0e47eb2ec138d6fc37e0aac38ea` |

### NBS

| Documento | Endereço | Bytes | SHA-256 |
|---|---|---|---|
| NBS 2.0, Anexo I, cópia da Receita Federal | <https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/documentos-e-arquivos/anexo_i-nbs.pdf> | 1.064.908 | `999682b0608feb42563b10549828b77fa42b62961d853b5118634674c2dee1d9` |
| NBS 2.0, cópia do MDIC | C: `images/REPOSITORIO/scs/decos/NBS/Anexoa_Ia_NBSa_2.0.pdf` | 982.275 | `031baf344820f69ba1b4c74f9b6809656c11fac6f59d1e1ef7d46a88e41c6e09` |
| NEBS 2.0 | C: `images/REPOSITORIO/scs/decos/NBS/Anexoa_IIa_NEBSa_2.0.pdf` | 2.800.492 | `4025421078b76c79a8493dce72dce2cbda8593034586fec6d736389095cd79c6` |
| Portaria Interministerial MDIC/MF nº 163/2026 (comitê gestor) | C: `assuntos/sdic/comercio-e-servicos/nbs-nomenclatura-brasileira-de-servicos/normativo/2026-01-22-portaria-interministerial-163-institui-cgnbs.pdf` | 112.088 | `ce842129d06048f458b77faba282ad5e14a2b77c60e405a6283a089143df8554` |

- **Usar a cópia da Receita.** Ela informa a atualização pela Portaria nº 2.000/2018. A do MDIC ainda traz `1.0402.11.11` e `1.0402.11.19`, em vez de `1.0402.11.10` e `1.0402.11.90`.
- Portaria no Diário Oficial: [Portaria Conjunta nº 2.000/2018](https://www.in.gov.br/materia/-/asset_publisher/Kujrw0TZC2Mb/content/id/56129065/do1-2018-12-20-portaria-conjunta-n-2-000-de-18-de-dezembro-de-2018-56128787).
- As Resoluções nº 1 a 3 do comitê gestor, de 22/09/2026, tratam de regimento e de pedidos de alteração. Não mudam códigos.

### Versões anteriores dos anexos da NFS-e

| Documento | Endereço | Bytes | SHA-256 |
|---|---|---|---|
| Anexo VIII v1.00 | A: `rtc/anexoviii-correlacaoitemnbsindopcclasstrib_ibscbs_v1-00-00.xlsx` | 144.594 | `86c3e30fef9186472a4b4eabae79d471aaa62699497d200f478c7fa95ef326bf` |
| Anexo VIII v1.01 | A: `rtc/anexoviii-correlacaoitemnbsindopcclasstrib_ibscbs_v1-01-00.xlsx` | 142.315 | `a21be0e86b7ae2c0c1cfec4ef0d398b96520345790b50f79e4c5b7d1dfe32fb3` |
| Anexo VII v1.02 | A: `rtc/anexovii-indop_ibscbs_v1-02-00.xlsx` | 26.750 | `b75305109d26f106216a8372d5f9ef589dda78804da5128b34c7712d72740675` |

### Já em `packages/dados`

CST e cClassTrib (IT 2025.002 v1.80), crédito presumido (IT 2025.002 v1.70), alíquotas da CBS (IT 2026.002) e redutor (IT 2026.005), com fonte e hash no manifesto.

### Limites deste levantamento

- Os números do Anexo VIII saíram de leitura por programa de uma planilha com 2.309 células mescladas. Foram conferidos por amostra, não linha a linha.
- O texto da Portaria nº 2.000 no Diário Oficial não foi extraído. A versão da NBS foi confirmada pela cópia da Receita.
- Nos regulamentos, foram lidos os artigos sobre NBS, local da operação e correção de documento, e não o texto inteiro.
- As retenções foram levantadas só como campos do XML. Suas regras não foram pesquisadas.
- Leis municipais, soluções de consulta e a Calculadora oficial não foram consultadas.
- Nenhuma fonte paga ou de terceiro foi usada.
- A leitura da lei é técnica e não substitui parecer jurídico.
