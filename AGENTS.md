# Confere Reforma — regras do projeto

- Responda e documente em português brasileiro. Código em inglês técnico simples; textos para o usuário em português claro de contador.
- TypeScript estrito. Nunca use float para dinheiro: centavos inteiros ou decimal exato.
- O pacote core não depende de framework nem de rede. Site e CLI são cascas.
- Toda regra de conferência tem código (CR001...), teste próprio e fundamentação legal citada (LC 214/2025, NT, tabela oficial).
- Nunca invente alíquota, CST ou cClassTrib. Se o dado não estiver em packages/dados com fonte no manifesto, pare e pergunte.
- Nunca use XML real de cliente. Só fixtures sintéticas em fixtures/.
- Antes de concluir qualquer tarefa: rodar testes e typecheck. Se falhar, a tarefa não terminou.
- Não instale dependência nova sem justificar em uma frase por que ela é necessária.
- Commits pequenos, um assunto por commit: feat/fix/docs/test(escopo): descrição.
