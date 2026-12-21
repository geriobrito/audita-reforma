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
- Commits e tags do mantenedor são sempre assinados (SSH/GPG).
- Antes do push, rode build, typecheck, lint e testes.
- Faça push da branch e abra um pull request preenchendo o template (`.github/PULL_REQUEST_TEMPLATE.md`).
- O merge só acontece com os checks de CI e CodeQL verdes.
- Depois do merge, apague a branch (no GitHub e na cópia local).
- Push direto na main só em emergência declarada, registrando o motivo no commit ou num pull request posterior.

## Segurança

- Trate todo XML e todo arquivo ZIP como entrada hostil: nunca confie na estrutura, no tamanho declarado nem no conteúdo.
- Defina e aplique limites explícitos de tamanho por arquivo individual e de lote (quantidade de arquivos e volume total).
- Ao descompactar ZIP, imponha limite de tamanho descomprimido, razão máxima de compressão (proteção contra *zip bomb*) e bloqueio de travessia de diretório (*zip slip*).
- É proibido resolver entidades externas (XXE) ou carregar DTDs externos ao fazer parse de XML.
- É proibido usar `eval`, `new Function`, `innerHTML` ou `dangerouslySetInnerHTML` com qualquer dado originado de XML.
- Nenhum dado de nota fiscal sai do navegador ou da máquina do usuário: sem telemetria, sem upload silencioso e sem chamadas de rede com conteúdo fiscal.
- Não adicione dependência nova sem justificativa em uma frase e revisão prévia de manutenção e segurança (atividade do mantenedor, histórico de vulnerabilidades e árvore transitiva).
