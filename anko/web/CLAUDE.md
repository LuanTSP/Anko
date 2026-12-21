# Cliente web (`anko/web/`)

Página única no estilo VS Code, com htmx (sem framework JS). `shell.html` monta:
barra de atividades (Notas, Grafo, Cards) · explorador (esquerda) · barra de abas +
**centro** · painel **direita** (tópicos da nota, filtros do grafo ou painel dos cards).

## Como uma navegação funciona
- Visita normal → `shell()` em `routes.py` devolve a página inteira (`shell.html`).
- Requisição htmx com `HX-Target: centro` → só `_parcial.html`: o centro + o `#direita`
  com `hx-swap-oob="true"` + `<title>`. O servidor manda `HX-Push-Url` (percent-encoded).
- `#centro`, `#arvore` e `#direita` têm `hx-boost` com alvo `#centro`. Links que **não**
  devem ir pelo htmx levam `hx-boost="false"` (anexos, Obsidian, tags, páginas antigas).
- Cada tela do centro tem a raiz `div.centro-conteudo[data-modo=...]`
  (`inicio`, `nota`, `grafo`, `cards`, `nova`); o JS decide atividade e abas por ela.
- Respostas parciais dentro de uma tela usam outro `HX-Target` (ex.: `cards-lista`,
  `carta`) e atualizam pedaços do painel fora de banda (`oob=True` no contexto).
- Templates com `_` são parciais. `base.html` (+ `notas.html`, `tags.html`) é o layout
  antigo, ainda usado pelas páginas `/notas` e `/tags`.

## Rotas (em `routes.py`)
`/` início · `/nota/{slug}` · `/nova` · `/grafo` + `/api/grafo` · `/cards` (revisar) ·
`/cards/todos` (lista; filtros `tag`, `nota`, `q`, `estado`) · `POST /cards/responder` ·
`/p/explorador` (árvore/busca; `poll=1&v=<versão>` devolve 204 se nada mudou) ·
`/tags`, `/notas`, `/arquivo/...`, `/login`, `/health`. `/revisar` redireciona para `/cards`.

## JavaScript (`static/js`, ES5, sem build)
- `shell.js` – layout (painéis redimensionáveis/recolhíveis, gavetas no celular), **abas**
  (estado em `localStorage` `anko:abas`; trocar de aba refaz o GET da URL salva e devolve a
  rolagem), atividades, tópicos com scroll-spy, âncoras. Expõe `window.AnkoAbas.abrir(url, título, modo)`.
  Links com `data-abrir-atividade="cards"` abrem/usam a aba daquela atividade.
- `grafo.js` – force-graph; `window.AnkoGrafo.init()/destroy()` chamados pelo shell.
- `rolagem.js` – barras de rolagem flutuantes (as nativas ficam ocultas por CSS).
- `app.js` – KaTeX após cada troca e a sessão de revisão (Espaço, teclas 1–4).
- `dev.js` – só no modo dev: recarrega a página quando `/dev/versao` muda.

## Visual (GNOME / libadwaita, destaque laranja Ubuntu)
- Tokens no topo do `app.css`, com os nomes da libadwaita 1.10 (`--window-bg`, `--view-bg`,
  `--headerbar-*`, `--sidebar-bg`, `--card-*`, `--accent-bg #e95420`, `--accent` = laranja
  para texto, `--destructive`, `--success`, `--warning`). Claro/escuro segue o sistema.
  **Nada de hex nem raio solto fora do `:root`.**
- Grade de 6px (`--s1`..`--s5`). Raios: `--r-check` 6 · `--r` 9 (botões, entradas, linhas,
  abas) · `--r-card` 12 · `--r-popover` 15 · `--r-pilula`. Botão/entrada 34px, headerbar 47px.
- Botões: `.botao` (cinza 10%), `.fantasma`/`.plano` (flat), `.primario` (suggested,
  laranja), `.perigo`/`.destrutivo`, `.pilula`, `.pequeno`; `.icone-botao` (34×34, flat);
  `.ligados` (linked). Superfícies: `.cartao`, `.lista-caixa` (boxed list), `.status`
  (status page), `.estado-*` (pílulas de estado dos cards), `.tag`, `.chip`.
- Ícones: sprite em `_icones.html` (incluído no `shell.html` e no `base.html`), desenhados
  no estilo simbólico (16×16, traço 1.5, `currentColor`). Nos templates `{{ icone('nome') }}`;
  no JS, `icone(nome)` do `shell.js`. Novo ícone = novo `<symbol id="i-nome">`.
- Fonte: Inter variável embutida (`static/fonts`, subset Latin, licença OFL ao lado).
- Grafo: cores das ilhas da paleta GNOME, validadas (dataviz) em claro/escuro; o resto vem
  dos tokens `--grafo-texto`, `--grafo-link`, `--accent-bg`.

## Armadilhas já encontradas
- Âncoras acentuadas (`#s%C3%A9rie`) quebram o `querySelector` do htmx: o shell tira a
  âncora da URL pedida e rola por conta própria (depois do `scroll:top` do htmx).
- `hx-trigger="... from:#id"` prende o elemento da hora da carga; se ele for trocado fora
  de banda, ouça o evento no pai.
- `hx-include` é herdado pelos filhos; o shell remove parâmetros vazios dos GETs.
- `offsetLeft` é relativo ao `offsetParent`: contêineres medidos assim precisam de
  `position: relative`.
- Estáticos são versionados (`asset('js/x.js')` → `?v=hash`); sempre use `asset()` nos templates.
- Cores do grafo: só 3 ilhas coloridas (paleta validada) + "Outras ilhas" em cinza.

## Testar no navegador
`scripts/e2e/h.mjs` abre um Chrome headless via CDP (`abrir()`), com helpers `ir`, `ev`,
`check`, `abas`, `foto` e `send` (eventos reais: `Input.dispatchMouseEvent`, `...KeyEvent`,
`...TouchEvent`). Copie `smoke.mjs` como modelo. `ANKO_URL` muda o alvo; prints em `dev/fotos`.
