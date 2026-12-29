# Backend (`anko/`)

Organizado em **fatias por funcionalidade** (ver `docs/arquitetura.md`): cada pasta tem
`servico.py` (regra pura, sem HTTP, testada direto no pytest), `esquemas.py` (Pydantic) e
`api.py` (APIRouter fino em `/api/<feature>`), mais um `CLAUDE.md` curto. O cliente é o React de
`web/` na raiz do repositório; fora da API, o servidor só tem `/health`, `/arquivo/*` (anexos,
`anexos/api.py`) e as telas do cliente.

| Onde | Papel |
|---|---|
| `app.py` | `create_app()`: indexa o vault, monta o `AppState` (settings, vault, index, store, renderer, auth, grafo em cache), middleware de auth/CSP/cache, `/health`; entrega o `index.html` do build do React (`Settings.cliente`, `ANKO_CLIENTE`) em toda tela e `/assets` (sem build: 503 com a instrução) |
| `estado.py`, `esquemas.py` | `AppState` e a dependência `Estado` (`def rota(st: Estado)`); esquemas comuns (`Erro`, `NotaRef`, `NotaResumo`, `ERROS`) |
| `eventos.py` | SSE `GET /api/eventos`: evento `vault` com a versão a cada mudança (índice ou pastas); cada fluxo dura até `DURACAO` (5 min), senão travaria o reload e o desligamento do uvicorn |
| `config.py` | `Settings` a partir de `ANKO_*` (VAULT, DATA, DEVICE, HOST, PORT, AUTH, DEV, …); `validate()` falha cedo |
| `__main__.py`, `hashpw.py` | `python -m anko` (uvicorn; `reload` no modo dev); `python -m anko.hashpw` define a senha |
| `core/vault.py` | acesso ao vault (layout, leitura, escrita atômica, conflitos do Syncthing, criar nota pelo template) |
| `core/parser.py` | frontmatter, links `[[X]]`, tags, flashcards (`Card.line`/`end`, `strip_cards` para a leitura), `card_id` (hash do texto da frente) |
| `core/index.py` | índice SQLite **descartável** (`data/cache.db`): notas, links, tags, cards, FTS5; `version` muda a cada alteração. Esquema e `NoteRow` em `core/index_schema.py` (mudou o esquema? suba `SCHEMA_VERSION`) |
| `core/watcher.py` | watchdog + varredura periódica que mantêm o índice em dia |
| `core/render.py` | markdown-it → HTML: wikilinks, `#tags`, LaTeX, ids nos cabeçalhos (`render_note` devolve os tópicos e põe `data-linha` nos blocos, para a leitura editar a linha certa); checkboxes habilitadas |
| `notas/` | abrir nota (ler + renderizar), criar pelo template com nome único no vault; `edicao.py`: texto do editor (ler/gravar, 409) |
| `anexos/` | `/arquivo/*` e `/api/anexos` (listar e receber imagens) |
| `core/frontmatter.py` | editar o YAML preservando comentários (tags e `atualizado`) |
| `explorador/` | árvore de categorias e notas (`montar_arvore`) e a versão dela (muda com pastas vazias) |
| `inicio/` | resumo do painel inicial (estatísticas, fila do dia, recentes, conflitos) |
| `categorias/` | categoria = pasta dentro de `notas/`; `ler_consulta` (`#tag @categoria texto`), comparação aproximada |
| `busca/` | busca de notas (título aproximado com `casa_texto` + FTS5 no texto, filtros de tag e categoria) |
| `organizar/` | criar/renomear pasta, mover, lixeira (`.trash/`), renomear nota reescrevendo `[[links]]` |
| `tags/` | renomear/apagar tag em massa (YAML preservado com ruamel) |
| `grafo/` | grafo dos links (com direção na API; ilhas e estatísticas sem direção), notas isoladas; `visoes/` registra as visões (notas, categorias) |
| `cards/` | `revisoes.py`: histórico por dispositivo e FSRS (`ReviewStore`); `servico.py`: fila; `lista.py`: lista e previsão; `filtros.py` |
| `auth/` | login (argon2 + cookie assinado), limite de tentativas; `/api/auth/*` é público |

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
