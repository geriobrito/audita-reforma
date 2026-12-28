[English](README.en.md)

# Audita Reforma

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/geriobrito/audita-reforma/badge)](https://scorecard.dev/viewer/?uri=github.com/geriobrito/audita-reforma)
[![Fontes oficiais da NF-e](https://github.com/geriobrito/audita-reforma/actions/workflows/atualiza-tabelas.yml/badge.svg?branch=main)](https://github.com/geriobrito/audita-reforma/actions/workflows/atualiza-tabelas.yml)

Auditor open source de XML fiscal da reforma tributária do consumo. Confere em lote os valores de IBS e CBS destacados em documentos fiscais eletrônicos, aponta divergências item a item com fundamentação legal e processa tudo localmente — nenhum XML sai do computador do usuário.

> Status: em desenvolvimento, com versões públicas `0.x` no [site](https://auditareforma.com.br/) e no [npm](https://www.npmjs.com/package/@audita-reforma/cli). O que mudou em cada uma está no [CHANGELOG](CHANGELOG.md).
>
> Este README descreve o código da branch `main`, que pode estar à frente da última versão publicada. A página do pacote no npm mostra a versão disponível e o que ela confere.

## O que confere

- **NF-e (modelo 55):** regras `CR001` a `CR007`. No Simples Nacional, confere os grupos e os totais, mas não os percentuais, que dependem da receita de 12 meses. As fontes estão em [docs/fontes-simples.md](docs/fontes-simples.md).
- **NFS-e do padrão nacional (leiautes 1.01 e 1.02):** regras `CR101` a `CR109`, para prestador do regime regular e competência até 31/12/2026. A ligação entre a NBS e o `cClassTrib` só é conferida em dois códigos, `200029` (saúde) e `200041` (educação desportiva), e gera aviso, não erro. Simples Nacional, MEI, casos especiais e competência de 2027 em diante saem como "não conferido". As fontes estão em [docs/fontes-nfse.md](docs/fontes-nfse.md).

As regras estão descritas no [README do núcleo](packages/core/README.md).

## Confirmar informações

Algumas notas saem como "não conferido" porque o XML não traz um dado, como o regime do emitente ou se houve plataforma digital. Você pode responder a essas dúvidas no painel "Confirmar informações" do site ou, na linha de comando, com a [opção `--contexto`](packages/cli/README.md#contexto-confirmado). Hoje, isso faz diferença principalmente na NFS-e com competência de outubro a dezembro de 2026.

- **Vale o que está na nota.** A resposta nunca retira um erro e pode revelar uma divergência. Se contradiz a nota, sai um aviso.
- **O relatório identifica a resposta.** Ela aparece como "Confirmado por você" no site e "Confirmado pelo usuário" na CLI.
- **Dá para desfazer.** No site, sem as respostas, o resultado volta a ser o original.
- **Nada sai do computador.** No site, as respostas ficam só na memória da página: não são gravadas, enviadas nem colocadas no endereço.

As perguntas, as fontes e as decisões estão em [docs/contexto-confirmado.md](docs/contexto-confirmado.md).

## Calculadora IBS/CBS

A página `#calculadora` do site simula o IBS e a CBS de uma operação sem XML, com a base, as alíquotas, a redução, os valores e as fontes de cada resultado. Tudo roda no navegador: o que é digitado não é gravado, enviado nem colocado no endereço.

- **É uma simulação.** Não substitui a nota fiscal, a apuração nem a calculadora oficial da Receita Federal.
- **Datas:** 2026 e 2027. Janeiro e fevereiro de 2027 saem como estimativa.
- **Simples Nacional e MEI:** só explicação. A exceção é o optante com IBS e CBS no regime regular, calculado desde 2027.
- **Sem fonte clara, sem valor:** o código que não dá para calcular sai com o motivo.

As fontes, as decisões e as diferenças em relação à Receita estão em [docs/fontes-calculadora.md](docs/fontes-calculadora.md).

## Por que existe

A calculadora oficial da Receita Federal é uma API voltada a sistemas emissores. Escritórios de contabilidade e desenvolvedores de sistemas menores não têm uma forma aberta, local e auditável de conferir notas já emitidas durante a transição da reforma (2027–2033). O Audita Reforma preenche esse espaço.

## Notas de janeiro e fevereiro de 2027 (texto provisório)

O calendário de 2027 está em discussão no STF, nas ADIs 8.053 e 8.071. Um acordo homologado em 21/12/2026 adia o início da cobrança para 01/03/2027, mas ainda depende de referendo do plenário. Para esses dois meses, o [Comunicado Conjunto RFB/CGIBS de 23/12/2026](https://www.gov.br/fazenda/pt-br/canais_atendimento/imprensa/notas-conjuntas/comite-gestor-do-IBS-e-receita-federal-emitem-comunicado-conjunto-sobre-adiamento-da-reforma-tributaria) orienta destacar 10,4% de CBS e 0,1% de IBS e diz que o cronograma de emissão está mantido. Comunicado orienta, mas não cria obrigação, e a alíquota ainda aguarda ato da Receita Federal e do CGIBS.

Até que esse ato saia, a ferramenta não compara a alíquota das notas desse bimestre e, na dúvida sobre a obrigação, marca "não conferido" em vez de erro. As demais conferências continuam. Acompanhe na [issue #43](https://github.com/geriobrito/audita-reforma/issues/43).

## O que está sendo construído

- Biblioteca TypeScript de conferência de XML (NF-e e NFS-e nacional; NFC-e depois)
- Pacote de dados oficiais versionados (CST, cClassTrib, alíquotas), com fonte, data e hash
- Site onde o contador arrasta os XMLs e baixa o relatório de divergências
- CLI para conferir uma pasta inteira de XMLs no fechamento do mês
- Testes de paridade contra a calculadora oficial da Receita Federal

## Deploy do site (Firebase Hosting)

O site estático em `apps/web/dist` é hospedado no **Firebase Hosting** (`firebase.json` na raiz) para servir cabeçalhos HTTP próprios de segurança (incluindo `Content-Security-Policy` com `connect-src 'none'` e `frame-ancestors 'none'`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` e `Cross-Origin-Opener-Policy`). O `firebase-tools` **não** é instalado como dependência do repositório.

Passos manuais de deploy:

```bash
# 1. Autenticar no Firebase CLI (fora do repositório, via npx ou instalação global)
npx firebase-tools login

# 2. Gerar o build de produção de todos os pacotes e do site (apps/web/dist)
npm run build

# 3. Publicar somente o Hosting
npx firebase-tools deploy --only hosting

# 4. Conferir os cabeçalhos HTTP de segurança e cache após a publicação
curl -I https://auditareforma.com.br/
```

## Como contribuir

Contadores contribuem com casos descritos em exemplos sintéticos e com a revisão de regras; desenvolvedores, com código e testes. Comece pelo [CONTRIBUTING](CONTRIBUTING.md), que traz o princípio de confiabilidade do projeto, e veja as issues marcadas como `good first issue` e `help wanted`.

## Aviso

Ferramenta de conferência. Não substitui a análise de um contador nem a legislação vigente.

## Licença

MIT
