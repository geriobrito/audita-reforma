# Segurança e Modelo de Ameaças — Audita Reforma

Este documento resume o que o projeto protege, quais controles já estão ativos e o que permanece sob responsabilidade de quem utiliza a ferramenta.

## O que protegemos

1. **XML fiscal de cliente**: notas fiscais contêm dados sensíveis de empresas, operações comerciais, valores e chaves de acesso. Nenhum XML real pode vazar por rede, log ou commit acidental.
2. **Credenciais e certificados**: arquivos `.env`, tokens de API, chaves privadas e certificados digitais (incluindo e-CPF/e-CNPJ `.pfx`/`.p12`) não podem entrar no repositório nem nos artefatos publicados.
3. **Cadeia de suprimentos**: dependências npm, GitHub Actions e o código publicado precisam de rastreabilidade, revisão obrigatória e bloqueio automático contra vulnerabilidades conhecidas.

## O que já está ativo

- **Arquitetura 100% local**: `@audita-reforma/core` é TypeScript puro, sem dependência de framework nem de rede. Site e CLI são apenas cascas locais.
- **Proteção contra commit acidental de dados sensíveis**:
  - `.gitignore` bloqueia `*.xml` (com exceção exclusiva de `!fixtures/**/*.xml` para fixtures sintéticas), `*.zip`, planilhas, dumps, pastas locais/clientes, arquivos `.env*` (exceto `.env.example`), certificados e credenciais.
  - Hook local `.githooks/pre-commit` (`scripts/check-secrets.mjs`, configurado via `npm run prepare` e coberto por testes automatizados em `scripts/check-secrets.test.mjs`) examina o diff staged e bloqueia chaves privadas, tokens e senhas hardcoded.
- **CI/CD e cadeia de suprimentos endurecidos**:
  - Fluxo obrigatório de branch + pull request com `CODEOWNERS` cobrindo o repositório e reforçando `.github/workflows/`, `package.json`, `package-lock.json` e `SECURITY.md`.
  - CI em matriz Node 20 e 22 rodando `npm ci`, `npm audit --audit-level=moderate`, `build`, `typecheck`, `lint` e `test`.
  - CodeQL (SAST para JavaScript/TypeScript), Dependency Review (bloqueia PR com vulnerabilidade moderada ou pior), OpenSSF Scorecard (com publicação de resultados e SARIF) e Dependabot semanal limitado a atualizações `minor` e `patch`.
  - Todas as GitHub Actions fixadas por SHA completo do commit, com `permissions` mínimas, `persist-credentials: false`, `concurrency` e `timeout-minutes` em todos os jobs.
- **Robôs das fontes oficiais** (`atualiza-tabelas.yml` e `atualiza-fontes-nfse.yml`, com a leitura comum em `le-fontes.yml`):
  - Tratam página e arquivo baixados como entrada hostil: só abrem endereços oficiais em lista fixa, inclusive nos redirecionamentos, com limite de tamanho e de tempo.
  - Leem com permissão somente de leitura. No robô da NF-e, a importação e os testes também rodam sem permissão de escrita, e só arquivos de uma lista fixa chegam ao job que abre o pull request.
  - Escrevem em issue ou pull request só a partir da `main`, com o `GITHUB_TOKEN` da execução, sem PAT nem segredo adicional. Nada entra na `main` sem revisão e merge do mantenedor.
- **Divulgação coordenada**: política documentada em [SECURITY.md](../SECURITY.md) com canal privado no GitHub.

## O que é responsabilidade do usuário

- **Ambiente local**: manter o sistema operacional, o navegador e o Node.js atualizados e protegidos na máquina onde os XMLs são conferidos.
- **Guarda de documentos e certificados**: nunca anexar XML real de cliente, chaves privadas ou certificados digitais em issues públicas, pull requests ou relatos de bug — usar apenas exemplos sintéticos.
- **Procedência**: baixar o site, a CLI e os pacotes apenas dos canais oficiais do projeto.
- **Validação contábil e fiscal**: o Audita Reforma é uma ferramenta de conferência de apoio e não substitui a análise de um contador nem a legislação vigente.
