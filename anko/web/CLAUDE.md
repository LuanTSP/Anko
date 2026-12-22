# Cliente web (`anko/web/`)

> **Cliente antigo.** Desde a fase 3 o cliente padrão é o React de `web/` (ver `web/CLAUDE.md`).
> Este fica atrás do cookie `anko_cliente=legado` (`GET /legado` liga, `/legado/sair` desliga)
> e sai na fase 4. Mudanças de tela vão no React; aqui, só correções que a paridade pedir.
> A seção **Visual** abaixo continua valendo para os dois (o CSS foi copiado).

Página única no estilo VS Code, com htmx (sem framework JS). `shell.html` monta:
barra de atividades (Notas, Grafo, Cards) · explorador (esquerda) · barra de abas +
**centro** · painel **direita** (tópicos da nota, filtros do grafo ou painel dos cards).

## Como uma navegação funciona
- Visita normal → `shell()` em `rotas/base.py` devolve a página inteira (`shell.html`).
- Requisição htmx com `HX-Target: centro` → só `_parcial.html`: o centro + o `#direita`
  com `hx-swap-oob="true"` + `<title>`. O servidor manda `HX-Push-Url` (percent-encoded).
- `#centro`, `#arvore` e `#direita` têm `hx-boost` com alvo `#centro`. Links que **não**
  devem ir pelo htmx levam `hx-boost="false"` (anexos, tags, páginas antigas).
- Cada tela do centro tem a raiz `div.centro-conteudo[data-modo=...]`
  (`inicio`, `nota`, `grafo`, `cards`, `nova`); o JS decide atividade e abas por ela.
- Respostas parciais dentro de uma tela usam outro `HX-Target` (ex.: `cards-lista`,
  `carta`) e atualizam pedaços do painel fora de banda (`oob=True` no contexto).
- Templates com `_` são parciais. `base.html` (+ `notas.html`, `tags.html`) é o layout
  antigo, ainda usado pelas páginas `/notas` e `/tags`.

## Rotas (em `rotas/`, um arquivo por funcionalidade; a regra fica nos serviços de `anko/<feature>/`)
`/` início · `/nota/{slug}` · `/nova` · `/grafo` + `/p/grafo-dados` (JSON do grafo.js) · `/cards` (revisar) ·
`/cards/todos` (lista; filtros `tag`, `nota`, `q`, `estado`) · `POST /cards/responder` ·
`/p/explorador` (árvore/busca; `poll=1&v=<versão>` devolve 204 se nada mudou; a versão
inclui as pastas, porque pasta vazia não mexe no índice) · `POST /org/{pasta,renomear-pasta,
renomear-nota,mover,apagar}` (JSON `{ok, erro}` + `HX-Trigger: arvore-mudou`) ·
`/tags`, `/notas`, `/arquivo/...`, `/login`, `/health`. `/revisar` redireciona para `/cards`.

## JavaScript (`static/js`, ES5, sem build)
- `shell.js` – layout (painéis redimensionáveis/recolhíveis, gavetas no celular), **abas**
  (estado em `localStorage` `anko:abas`; trocar de aba refaz o GET da URL salva e devolve a
  rolagem), atividades, tópicos com scroll-spy, âncoras. Expõe `window.AnkoAbas.abrir(url, título, modo)`.
  Links com `data-abrir-atividade="cards"` abrem/usam a aba daquela atividade.
- `grafo.js` – force-graph; `window.AnkoGrafo.init()/destroy()` chamados pelo shell.
- `rolagem.js` – barras de rolagem flutuantes (as nativas ficam ocultas por CSS). No explorador
  quem rola é o `#arvore` (cabeçalho e filtro ficam fora), com o polegar no laranja (`.rolagem-destaque`).
- `explorador.js` – menu de contexto (botão direito), diálogo (`<dialog id="dialogo">`) e
  arrastar para mover no explorador; chama `/org/*` e usa `AnkoAbas.renomear/fechar/nova`.
- `app.js` – KaTeX após cada troca e a sessão de revisão (Espaço, teclas 1–4).
- `dev.js` – só no modo dev: recarrega a página quando `/dev/versao` muda.

## Visual (GNOME / libadwaita, destaque laranja Ubuntu)
As regras completas estão no comentário do topo do `app.css`. Em resumo:
- **Cores** só por tokens (`--window-bg`, `--view-bg`, `--sidebar-bg`, `--shell-bg`,
  `--cinza-1..4` para fundos neutros, `--accent-bg #e95420`, `--accent` = laranja para
  texto). Claro/escuro segue o sistema. Nada de hex solto fora do `:root`.
- **Painéis flutuantes**: explorador, centro e direita têm raio `--r-painel` e um vão de
  5px (`--vao`) sobre `--shell-bg`; as divisórias são esse vão.
- **Densidade compacta**: texto 14px, grade de 5px (`--s1..--s5`), controles 30px
  (`--h-botao`), linhas 28px (`--h-linha`), miúdos 22px (`--h-mini`). Tamanho novo = token.
- **Raios concêntricos, só três**: `--r-painel` 13 · `--r` 8 (controles de 30px) ·
  `--r-mini` 5 (etiquetas, contagens, botões pequenos). Encostado na borda de um contêiner
  = raio do contêiner − distância.
- **Barras**: toda barra usa `.barra` (padding `--barra-pad` = 5px em todos os lados, gap
  igual, altura 40px). `.vertical` para a barra de atividades, `.continua` para uma barra
  logo abaixo de outra sem linha, `.barra-titulo` para texto, `.barra-espaco` para empurrar.
- **Atenção** (pendente, atrasado, link quebrado, alerta, contagem a revisar): laranja em
  intensidades `--atencao-1..4` (classes `.atencao-1..4`, `.atencao` para texto). Links
  comuns e etiquetas são neutros; vermelho só para erro e ação destrutiva.
- Botões: `.botao`, `.fantasma`/`.plano`, `.primario` (laranja), `.perigo`, `.pilula`
  (largo), `.pequeno`, `.icone-botao`, `.ligados`. Superfícies: `.cartao`, `.lista-caixa`,
  `.status`, `.estado-*`, `.tag`, `.chip`.
- Ícones: sprite `_icones.html` (16×16, traço 1.5, `currentColor`); `{{ icone('nome') }}`
  nos templates, `icone(nome)` no `shell.js`.
- Fonte: Inter variável embutida (`static/fonts`, licença OFL ao lado).
- Grafo: ilhas na paleta GNOME validada; o resto pelos tokens `--grafo-*` e `--accent-bg`.
- Conferir: `node scripts/e2e/fotos.mjs` (com o `dev.sh` rodando) gera prints claro/escuro,
  desktop/celular em `dev/fotos`.

## Explorador e busca
- Categorias = pastas dentro de `notas/` (a própria `notas/` não aparece; ver `anko/categorias.py`).
  Itens: `summary[data-categoria]` (pasta) e `a.arvore-item[data-path][data-slug]` (nota).
- Toda caixa de busca usa a mesma sintaxe: `#tag` e `@categoria` filtram (com filhas) e o
  resto é texto (`ler_consulta`). Explorador e grafo: tudo precisa casar. Painel dos cards:
  qualquer tag marcada e qualquer categoria marcada (parâmetros `tag` e `cat`).
- `#` e `@` são aproximados por segmento (`parecido` em `categorias.py`: igual, começo com 3+
  letras ou `fuzz.ratio` ≥ 80): `@caclulo`, `@calc` e `#calculi` funcionam. As caixas marcadas no
  painel dos cards são exatas; o digitado vira os nomes existentes parecidos (`_somar_digitados`).
- Notas têm nome único no vault (os links são pelo nome): `/nova` recusa repetidos.
- `scripts/e2e/explorador.mjs` ALTERA o vault: depois rode `scripts/dev.sh --limpar`.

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
`...TouchEvent`). Copie `smoke.mjs` como modelo. `ANKO_URL` muda o alvo; `ANKO_LEGADO=1` testa este cliente
(passa por `/legado` antes); prints em `dev/fotos`.
