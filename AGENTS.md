# Audita Reforma — regras do projeto

- Responda e documente em português brasileiro. Código em inglês técnico simples; textos para o usuário em português claro de contador.
- TypeScript estrito. Nunca use float para dinheiro: centavos inteiros ou decimal exato.
- O pacote core não depende de framework nem de rede. Site e CLI são cascas.
- Toda regra de conferência tem código (CR001...), teste próprio e fundamentação legal citada (LC 214/2025, NT, tabela oficial).
- Nunca invente alíquota, CST ou cClassTrib. Se o dado não estiver em packages/dados com fonte no manifesto, pare e pergunte.
- Nunca use XML real de cliente. Só fixtures sintéticas em fixtures/.
- Antes de concluir qualquer tarefa: rodar testes e typecheck. Se falhar, a tarefa não terminou.
- Não instale dependência nova sem justificar em uma frase por que ela é necessária.
- Commits pequenos, um assunto por commit: feat/fix/docs/test(escopo): descrição.

## Fluxo de trabalho

- Toda mudança entra por uma branch criada a partir da main atualizada, com nome no padrão `tipo/descricao-curta`, sendo o tipo um destes: `feat`, `fix`, `docs`, `chore` ou `test` (exemplo: `docs/fluxo-branch-pr`).
- Na branch, faça commits pequenos, um assunto por commit, no padrão acima.
- Antes do push, rode build, typecheck, lint e testes.
- Faça push da branch e abra um pull request preenchendo o template (`.github/PULL_REQUEST_TEMPLATE.md`).
- O merge só acontece com os checks de CI e CodeQL verdes.
- Depois do merge, apague a branch (no GitHub e na cópia local).
- Push direto na main só em emergência declarada, registrando o motivo no commit ou num pull request posterior.
