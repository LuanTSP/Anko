# explorador

Árvore de categorias (pastas em `notas/`) e notas. `servico.py`: `montar_arvore`, `arvore`, `versao_arvore`.

- `GET /api/explorador` → `{versao, itens}`; itens são `pasta` (com `filhos`) ou `nota`.
- `versao` muda com o índice **e** com pastas (pasta vazia não mexe no índice); o SSE `/api/eventos` avisa.
- Mudanças na árvore passam por `organizar/`.
