# organizar

Edições estruturais pelo explorador: criar/renomear pasta, mover, renomear nota reescrevendo `[[links]]`, lixeira.

- `POST /api/organizar/{pasta, renomear-pasta, renomear-nota, mover, apagar}` com corpo JSON; erro de regra → 400.
- Apagar só move para `.trash/` (nunca remove do disco); a resposta lista os slugs para o cliente fechar as abas.
- Depois de mexer, a rota reindexa os caminhos alterados (`_aplicar`).
