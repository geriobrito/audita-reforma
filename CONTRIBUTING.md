# Como contribuir

Obrigado por ajudar. Antes de propor uma mudança, leia o princípio abaixo: ele vale para código, dados, textos e revisão de regras.

## Princípio: 100% confiável

O Audita Reforma tem que ser 100% confiável. Quem confere uma nota precisa poder acreditar no resultado.

- **Sem fonte oficial, não entra.** Alíquota, CST, cClassTrib e regra só entram com fonte oficial. Dado de tabela ou de ato publicado tem a origem registrada no manifesto de `packages/dados`; número escrito na própria lei cita o artigo. Se a fonte não existe, pare e pergunte: não invente.
- **Com fonte, tem que estar certo.** Cada regra segue a lei, cita a fundamentação (LC 214/2025, Nota Técnica ou tabela oficial) e tem teste próprio.
- **Na dúvida, não conferido.** Se não dá para afirmar que algo era exigido, o resultado é `NOT_CHECKED`, com o motivo. Nunca erro, nunca um "OK" que esconde a dúvida.
- **Lei e Nota Técnica divergem? Mostre.** Não escolha um lado em silêncio: marque como não conferido e explique o que cada uma diz.
- **Contrariar a lei não é o mesmo que ser rejeitada.** A mensagem diz qual é o problema. A rejeição prevista vem à parte, com a fonte e a situação dela na data da nota: ativa, ainda não ativa, sem data ou com fontes que se contradizem. A SEFAZ pode autorizar uma nota errada, porque nem toda regra de validação está ativa.

## Incluir ou mudar uma regra

Toda conferência tem uma entrada no registro de regras, com fonte, vigência e cenário de teste. O passo a passo está em [docs/registro-de-regras.md](docs/registro-de-regras.md).

## Antes de abrir o pull request

- Use só XML sintético, em `fixtures/`. Nunca envie XML real de cliente, nem anonimizado.
- Siga o fluxo de branch, commits e verificações do [AGENTS.md](AGENTS.md).
- Falha de segurança não vai em issue pública: veja o [SECURITY.md](SECURITY.md).
