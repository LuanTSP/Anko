# Backend (`anko/`)

| Módulo | Papel |
|---|---|
| `config.py` | `Settings` a partir de `ANKO_*` (VAULT, DATA, DEVICE, HOST, PORT, AUTH, DEV, …); `validate()` falha cedo |
| `main.py` | `create_app()`: indexa o vault, monta estado (`AppState`), middleware de auth/CSP/cache, estáticos, `/dev/versao` |
| `__main__.py` | `python -m anko` (uvicorn; `reload` no modo dev) |
| `core/vault.py` | acesso ao vault (layout, leitura, escrita atômica, conflitos do Syncthing) |
| `core/parser.py` | frontmatter, links `[[X]]`, tags, flashcards, `card_id` (hash do texto da frente) |
| `core/index.py` | índice SQLite **descartável** (`data/cache.db`): notas, links, tags, cards, FTS5; `version` muda a cada alteração |
| `core/watcher.py` | watchdog + varredura periódica que mantêm o índice em dia |
| `render.py` | markdown-it → HTML: wikilinks, `#tags`, LaTeX, ids nos cabeçalhos (`render_note` devolve os tópicos) |
| `graph.py` | grafo sem direção (links), ilhas, notas isoladas, estatísticas |
| `cards.py` | revisões e FSRS: `ReviewStore`, `build_queue`, `list_cards`, `forecast`, `due_label` |
| `tags.py`, `search.py` | renomear/apagar tag em massa; busca (rapidfuzz + FTS, filtros de tag e categoria) |
| `categorias.py` | categoria = pasta dentro de `notas/`; `ler_consulta` (`#tag @categoria texto`), comparação aproximada |
| `organizar.py` | criar/renomear pasta, mover, lixeira (`.trash/`), renomear nota reescrevendo `[[links]]` |
| `auth.py`, `hashpw.py` | login (argon2 + cookie assinado), limite de tentativas |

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
