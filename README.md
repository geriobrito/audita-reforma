# Audita Reforma

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/geriobrito/audita-reforma/badge)](https://scorecard.dev/viewer/?uri=github.com/geriobrito/audita-reforma)

[English](README.en.md)

Auditor open source de XML fiscal da reforma tributária do consumo. Confere em lote os valores de IBS e CBS destacados em documentos fiscais eletrônicos, aponta divergências item a item com fundamentação legal e processa tudo localmente — nenhum XML sai do computador do usuário.

> Status: em construção. Primeira versão prevista para janeiro de 2027.

## Por que existe

A calculadora oficial da Receita Federal é uma API voltada a sistemas emissores. Escritórios de contabilidade e desenvolvedores de sistemas menores não têm uma forma aberta, local e auditável de conferir notas já emitidas durante a transição da reforma (2027–2033). O Audita Reforma preenche esse espaço.

## O que está sendo construído

- Biblioteca TypeScript de conferência de XML (NF-e primeiro; NFS-e e NFC-e depois)
- Pacote de dados oficiais versionados (CST, cClassTrib, alíquotas), com fonte, data e hash
- Site onde o contador arrasta os XMLs e baixa o relatório de divergências
- CLI para conferir uma pasta inteira de XMLs no fechamento do mês
- Testes de paridade contra a calculadora oficial da Receita Federal

## Como contribuir

Contadores contribuem com casos reais anonimizados e revisão de regras; desenvolvedores, com código e testes. Veja as issues marcadas como `good first issue` e `help wanted`.

## Aviso

Ferramenta de conferência. Não substitui a análise de um contador nem a legislação vigente.

## Licença

MIT
