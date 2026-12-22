# Backend (`anko/`)

Organizado em **fatias por funcionalidade** (ver `docs/arquitetura.md`): cada pasta tem
`servico.py` (regra pura, sem HTTP, testada direto no pytest), `esquemas.py` (Pydantic) e
`api.py` (APIRouter fino em `/api/<feature>`), mais um `CLAUDE.md` curto. As rotas HTML do
cliente antigo ficam em `web/rotas/<feature>.py` e também só chamam os serviços.

| Onde | Papel |
|---|---|
| `app.py` | `create_app()`: indexa o vault, monta o `AppState` (settings, vault, index, store, renderer, auth, grafo em cache), middleware de auth/CSP/cache, estáticos, `/dev/versao`; entrega o build do React (`Settings.cliente`, `ANKO_CLIENTE`) nas telas e em `/assets`, ou o cliente antigo com o cookie `anko_cliente=legado` |
| `estado.py`, `esquemas.py` | `AppState` e a dependência `Estado` (`def rota(st: Estado)`); esquemas comuns (`Erro`, `NotaRef`, `NotaResumo`, `ERROS`) |
| `eventos.py` | SSE `GET /api/eventos`: evento `vault` com a versão a cada mudança (índice ou pastas); cada fluxo dura até `DURACAO` (5 min), senão travaria o reload e o desligamento do uvicorn |
| `config.py` | `Settings` a partir de `ANKO_*` (VAULT, DATA, DEVICE, HOST, PORT, AUTH, DEV, …); `validate()` falha cedo |
| `__main__.py`, `hashpw.py` | `python -m anko` (uvicorn; `reload` no modo dev); `python -m anko.hashpw` define a senha |
| `core/vault.py` | acesso ao vault (layout, leitura, escrita atômica, conflitos do Syncthing, criar nota pelo template) |
| `core/parser.py` | frontmatter, links `[[X]]`, tags, flashcards, `card_id` (hash do texto da frente) |
| `core/index.py` | índice SQLite **descartável** (`data/cache.db`): notas, links, tags, cards, FTS5; `version` muda a cada alteração |
| `core/watcher.py` | watchdog + varredura periódica que mantêm o índice em dia |
| `core/render.py` | markdown-it → HTML: wikilinks, `#tags`, LaTeX, ids nos cabeçalhos (`render_note` devolve os tópicos) |
| `notas/` | abrir nota (ler + renderizar), criar pelo template com nome único no vault |
| `explorador/` | árvore de categorias e notas (`montar_arvore`) e a versão dela (muda com pastas vazias) |
| `inicio/` | resumo do painel inicial (estatísticas, fila do dia, recentes, conflitos) |
| `categorias/` | categoria = pasta dentro de `notas/`; `ler_consulta` (`#tag @categoria texto`), comparação aproximada |
| `busca/` | busca de notas (rapidfuzz no título + FTS5 no texto, filtros de tag e categoria) |
| `organizar/` | criar/renomear pasta, mover, lixeira (`.trash/`), renomear nota reescrevendo `[[links]]` |
| `tags/` | renomear/apagar tag em massa (YAML preservado com ruamel) |
| `grafo/` | grafo sem direção (links), ilhas, notas isoladas, estatísticas; `visoes/` registra as visões da API |
| `cards/` | `revisoes.py`: histórico por dispositivo e FSRS (`ReviewStore`); `servico.py`: fila, lista, previsão, filtros |
| `auth/` | login (argon2 + cookie assinado), limite de tentativas; `/api/auth/*` é público |
| `web/` | cliente antigo (htmx + Jinja): `rotas/`, `templates/`, `static/` (ver `web/CLAUDE.md`); sai na fase 4 |

## Regras que não podem quebrar
- **O vault é a fonte da verdade.** O app só escreve nele para: criar nota (template),
  renomear/apagar tag, registrar revisões e organizar pelo explorador (pastas, mover,
  renomear nota com seus links, mandar para `.trash/`). Apagar nunca remove do disco.
  Ao reescrever YAML, preservar comentários e indentação (ruamel, edição no lugar).
- **Revisões por dispositivo:** cada instância só anexa em `vault/.anko/reviews/<ANKO_DEVICE>.jsonl`.
  O estado dos cards é reconstruído reproduzindo todos os arquivos em ordem de horário
  (por isso o `Scheduler` usa `enable_fuzzing=False`). Nada de banco para revisões:
  assim o Syncthing nunca gera conflito.
- `card_id` vem do texto da frente: mudar a pergunta cria um card novo.
- O índice pode ser apagado a qualquer momento (`/reindexar` ou apagar `data/`).

## Formato do vault
`notas/` (nome do arquivo = slug), `anexos/`, `templates/nota.md`, `.anko/reviews/`.
Frontmatter: `id`, `titulo`, `criado`, `atualizado`, `tags`. `[[X]]` = link para X (sem hierarquia).
Cards: `frente :: verso` numa linha, ou frente, linha só com `?`, verso até a linha em branco.
Cards dentro de blocos de código são ignorados.
