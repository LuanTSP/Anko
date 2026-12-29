# Cliente React (`web/`)

React 19 + TypeScript + Vite: o único cliente do Anko (o htmx saiu na fase 4 de
`docs/arquitetura.md`). Fala com o servidor **só pela API JSON** (`/api/*`), mais `/arquivo/*`
para anexos e o SSE `/api/eventos`. Página única no estilo VS Code: barra de atividades (Notas,
Grafo, Cards) · explorador (esquerda) · barra de abas + **centro** · painel **direita**: na nota, a
**Navegação** (títulos # a ###### em árvore; o atual na cor de destaque); no grafo, **busca e ilhas**
(`features/grafo/PainelGrafo.tsx`); nas outras telas fica em branco por decisão do usuário (nada novo
ali sem ele pedir).

## Comandos (dentro de `web/`)
```bash
npm ci                 # dependências (o scripts/dev.sh sobe o Vite se node_modules existir)
npm run dev            # Vite em :5173, proxy de /api, /arquivo e /health para ANKO_SERVIDOR (:8000)
npm run build          # tsc + build em web/dist (o servidor e a imagem Docker servem este)
npm run gen:api        # web/openapi.json -> src/api/tipos.gen.ts (depois do scripts/openapi.py)
npm run typecheck | lint | test -- --run   # o scripts/check.sh roda os três e o gen:api:check
```

## Estrutura (`src/`)
- `main.tsx` – CSS global, restaura as abas (`iniciarAbas`) e monta o `BrowserRouter`.
- `api/` – `cliente.ts` (openapi-fetch tipado; `dados()` lança `ErroApi`), `consultas.ts`
  (QueryClient: 401 invalida a sessão e mostra o login), `eventos.ts` (SSE: cada evento
  `vault` invalida o cache inteiro; fecha no `pagehide`), `tipos.gen.ts` (gerado, não editar).
- `app/` – `App.tsx` (sessão → login ou shell), `layout/Shell.tsx` (painéis, gavetas, rolagem,
  título), `rotas.tsx` (o que vai no centro e na direita para cada URL), `Atividades.tsx`.
  - `abas/modelo.ts` – regras puras das abas (testadas); `abas/store.ts` – zustand, salvo em
    `localStorage` `anko:abas`; `abas/BarraAbas.tsx`.
  - `navegacao.ts` – **toda navegação passa por aqui** (`navegar`, `abrirNovaAba`,
    `abrirNaAtividade`, `renomearUrl`, `fecharUrls`…); `links.ts` – interceptador global de
    cliques: qualquer `<a href="/...">` ganha a semântica de abas (meio/Ctrl = nova aba;
    `data-abrir-atividade="cards"` abre na aba da atividade). Não use `<Link>` do router.
- `ui/` – `Icone` (sprite copiado do `_icones.html`), `abrirDialogo`/`avisar`, `abrirMenu` (com submenus),
  `useRolagem` (barras flutuantes), `Markdown` (HTML do servidor + KaTeX), `useCampo`/`useAtrasado`.
- `features/<feature>/` – `consultas.ts` (useQuery/useMutation), componentes e o CSS da tela:
  explorador, notas (leitura, navegação, nova), inicio, grafo, cards, tags, auth.
- `estilos/` – `tokens.css` (o `:root` do app antigo), `base.css`, `paginas.css`, `fontes/`.

## Receita: tela nova
1. Rota e esquema no servidor (receita em `docs/arquitetura.md`), `scripts/openapi.py`, `npm run gen:api`.
2. `features/<x>/consultas.ts` com a chave da consulta; mutações invalidam o que mudam (o SSE
   cobre mudanças no vault feitas por fora).
3. Componente em `features/<x>/`, registrado em `app/rotas.tsx` (centro e, se houver, direita);
   o modo/atividade da URL fica em `app/abas/modelo.ts` (`modoDe`, `atividadeDe`).
4. Título da aba com `useTitulo`; estados de filtro **na URL** (`useSearchParams`), não em estado local.
5. Roteiro em `scripts/e2e/` e regra pura com teste vitest ao lado (`*.test.ts`).

## Regras
- **Seletores estáveis para o e2e** (`#centro`, `#direita`, `#explorador`, `#abas .aba`,
  `.arvore-item[data-slug][data-path]`, `summary[data-categoria]`, `#dialogo`, `#menu-contexto`,
  `div.centro-conteudo[data-modo]`): os roteiros de `scripts/e2e/` dependem deles. Mudou um? Ajuste o roteiro.
- CSS só por tokens (seção Visual abaixo); cada tela importa o seu CSS.
- CSP estrita (`script-src 'self'`): nada de `eval`, nada de script inline no `index.html`.
- Links internos são `<a href>` comuns (o interceptador cuida); botões que navegam chamam `navegacao.ts`.
- URLs de nota: `urlNota(slug)` (percent-encoded). Âncoras acentuadas: o Shell rola por conta própria.
- Mexeu no visual? `node scripts/e2e/fotos.mjs` (com o `dev.sh` rodando) gera prints claro/escuro,
  desktop/celular em `dev/fotos`; confira com `Read` antes de commitar.

## Visual (GNOME / libadwaita, destaque laranja Ubuntu)
As regras completas estão no comentário do topo de `estilos/tokens.css`. Em resumo:
- **Cores** só por tokens (`--window-bg`, `--view-bg`, `--sidebar-bg`, `--shell-bg`,
  `--cinza-1..4` para fundos neutros, `--accent-bg #e95420`, `--accent` = laranja para
  texto). Claro/escuro segue o sistema. Nada de hex solto fora do `:root`.
- **Painéis flutuantes**: explorador, centro e direita têm raio `--r-painel` e um vão de
  5px (`--vao`) sobre `--shell-bg`; as divisórias são esse vão.
  Contorno fino dos painéis: `--borda-painel` (escuro no tema claro, claro no escuro). A coluna das
  atividades mede `--w-atividades` (50px), com botões de `--h-atividade` (36px).
- Abas: a ativa tem superfície `--aba-ativa-bg`, contorno `--borda-painel`, traço embaixo e ícone na cor de
  destaque; as inativas não têm fundo nem separador (só o hover).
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
- **Botão ligado** (`.icone-botao[aria-pressed="true"]`, ex.: painel aberto): só fundo `--cinza-2`, sem
  cor de destaque nem contorno (o usuário achou o laranja distrativo ali). Modos exclusivos (Ler/Editar, Revisar/Todos) vão num `.alternador` (grupo com contorno
  `--borda-painel`; o ativo por `aria-pressed`, `aria-current="page"` ou `.ativo`).
  Barra do centro: `BotaoPainel` (explorador à esquerda, painel direito à direita, sempre visíveis)
  e a categoria da nota como etiqueta `.trilha-categoria` (clicar filtra o explorador por `@categoria`).
- Ícones: `<Icone nome="..." />` (`ui/Icone.tsx`, sprite 16×16, traço 1.5, `currentColor`).
  Só traço (nada preenchido), cantos arredondados. **Todo item de menu e de lista do explorador/navegação
  tem ícone** (`ItemMenu.icone` é obrigatório). Títulos: `titulo` (#) e `h1`…`h6` (# com o nível, até onde o markdown vai);
  nota `nota`, pasta `pasta`/`pasta-aberta`, cards `cards` (flashcard frente/verso, não confundir com `copiar`).
  Ícone novo: desenhe no mesmo traço e confira ampliado ao lado dos outros antes de usar.
- Fonte: Inter variável embutida (`estilos/fontes`, licença OFL ao lado).
- Barras de rolagem: flutuantes (`useRolagem`; as nativas ficam ocultas por CSS). Aparecem **só ao rolar**
  (passar o mouse na borda não mostra, a pedido do usuário); visíveis, podem ser arrastadas. No explorador
  quem rola é a árvore (cabeçalho e filtro ficam fora), com o polegar laranja (`.rolagem-destaque`).
  O polegar se move só por `transform` (a medida fica guardada e o ResizeObserver a renova); o hover usa `scale`. Ao arrastar,
  nada de classe no `<body>` (recalcularia o estilo da página toda): a seleção é barrada no `selectstart`.
- Grafo (`features/grafo/`, regras puras em `modelo.ts`): visões Notas | Categorias | Tags no `.alternador`
  do topo (`?visao=`, padrão notas). Linguagem comum: **ponto cheio = nota, anel = categoria ou tag**
  (`ehAnel`); cor = ilha (notas, tags) ou ramo de primeiro nível (categorias), só 3 cores (paleta GNOME
  validada, `cores.ts`) + cinza para o resto; nas visões por categorias e por tags toda nota é cinza.
  Ligações de pertencer (nota → categoria `contem`, nota → tag `marcada`) não têm seta. Setas: `--grafo-seta`; linhas `--grafo-link`; links mútuos curvam.
  Laranja (`--accent-bg`) só para o que o usuário aponta: mouse (nó + vizinhos, o resto apaga) e busca.
  Forças: colisão pelo raio + folga (perto sem encostar), puxão leve ao centro e esfriamento lento.
  Clicar numa nota abre em outra aba; numa categoria ou tag, filtra o explorador (`@cat` / `#tag`).
  Painel direito: a busca (`?q=`, mesma sintaxe `#tag @categoria texto`, tudo precisa casar; `casa()` em
  `modelo.ts`) **só destaca** (anel laranja, o resto apaga, enquadra os achados); o servidor não filtra.
  Ilhas = componentes ligados da visão atual (`ilhas()`), do maior para o menor, com "Notas soltas" no
  fim; clicar dá o zoom (`enquadrar`, limitado). Centro e painel conversam por `grafo/estado.ts` (zustand).

## Editor (`features/editor/`, carregado sob demanda)
- Modo por aba na URL: `/nota/X?modo=editar` (`chave()` ignora o `modo`, então Ler/Editar é a mesma
  aba). Ctrl+E alterna; a nota nova abre já em edição.
- `sessao.ts` (`useEdicao`): texto + tags, gravação ~1 s depois de parar de digitar, no Ctrl+S, ao
  sair (keepalive) e ao desmontar; 409 abre o diálogo "Manter a minha / Usar a do disco".
  O `Editor` nasce com `corpoAtual()` (nunca o texto da primeira carga) e só troca o texto quando
  `externo.n` muda, sem entrar no desfazer.
- `markdown.ts` (sintaxe: `[[wikilink]]`, `$…$`/`$$…$$`, `#tag`), `tema.ts` (classes de destaque e frases
  pt-BR), `completar.ts` (`[[` notas, `![[` imagens, `#` tags), `imagens.ts` (colar/arrastar envia para
  `/api/anexos` pelo `ui/anexos.ts`), `EtiquetasTags.tsx` (campo de tags: digitar acrescenta com Enter/Tab/vírgula/espaço, sugestões
  aproximadas ↑↓, Backspace vazio tira a última, sair do campo não cria tag; as #tags do texto só aparecem).
- Cabeçalho da nota (`notas/CabecalhoNota.tsx`, nos dois modos): cartão à parte acima do texto com o título e as
  propriedades (Tags, Criada, Modificada, Ligações, Flashcards). Na leitura, o `# título` do começo do texto fica escondido
  (`.nota-corpo.com-titulo`), mas continua na Navegação; na edição ele aparece, porque é texto.
- Rodapé da nota (`notas/RodapeNota.tsx`, `#ligacoes`, nos dois modos): cartão igual ao do cabeçalho com
  **Liga para** (links; quebrados riscados, "não existe" e Criar) e **Ligada por** (backlinks), vindos do índice
  (`NotaDetalhe.links`/`backlinks`). A propriedade Ligações do cabeçalho leva até ele.
- Flashcards da nota (`notas/FlashcardsNota.tsx`, `#flashcards`, nos dois modos, entre o texto e o rodapé): lista os
  cards do texto da sessão (`cards/texto.ts`: `acharCards` é cópia da regra do `core/parser.py`, com os mesmos casos de
  teste; mudou uma, mude a outra) com o estado vindo de `/api/cards?nota=` (casado pela frente, `chaveFrente`).
  Novo/editar/apagar reescrevem o texto e passam por `useEdicao().trocarCorpo` (o editor recebe o texto novo e grava
  já). O card novo vai para o fim da nota (`frente :: verso`, ou o bloco com `?` se tiver várias linhas). Imagens: colar,
  arrastar ou o botão do campo enviam para `anexos/` (`ui/anexos.ts`, o mesmo envio do editor) e põem `![[nome]]` no
  cursor; o campo mostra miniaturas com × para tirar. A leitura
  não mostra os cards (o servidor os tira do HTML, `strip_cards`); o cabeçalho tem a propriedade Flashcards.
  A aba Cards é só o Revisar (`?nota=` mostra a etiqueta "Só <nota> ×"); `/cards/todos` redireciona para `/cards`.
- Revisar (`cards/Revisar.tsx`, celular primeiro): a tela ocupa a altura do centro — barra de progresso do dia
  (`fila.ts`: feitas / feitas + o que falta), o card crescendo no meio (tocar em qualquer lugar mostra a resposta; a
  frente encolhe e o verso entra embaixo) e a **doca** grudada embaixo, ao alcance do polegar ("Mostrar resposta" ou
  as 4 respostas com o intervalo). No computador (≥ 900px) é a mesma coluna centrada na altura, sem doca grudada.
  Dicas por aparelho: `.so-toque` / `.so-teclado` (`hover: hover` e `pointer: fine`; o Chrome headless não tem mouse
  nem emula, então os prints forçam por CSS). Espaço/Enter mostra, 1–4 respondem (com o número no botão).
- `previaLatex.ts`: com o cursor numa fórmula (`$…$`, `$$…$$`, bloco `$$`), a fórmula desenhada pelo KaTeX aparece
  logo abaixo (widget de bloco de um StateField; uma só, a do cursor). O código continua visível (nada de WYSIWYG).
  Erro de LaTeX: "Fórmula com erro perto de “…”" (a mensagem do KaTeX é em inglês; usa só a posição). `formulaNoCursor`
  é testada. Fórmula sem o `$` de fechar não é fórmula (nem na leitura): não há prévia.
- `comandos.ts`: formatação como **funções puras** (texto + seleção → texto + seleção, com testes);
  `menu.ts` monta o menu de botão direito / botão "Aa" e os atalhos Ctrl+B/I/K, aplicando só o trecho
  que mudou. Comando novo: função em `comandos.ts` + teste + item em `itensDoMenu`.
- Navegação (`features/notas/Navegacao.tsx`, `arvore.ts` testado): todos os níveis (# a ######); o atual é o último título
  que passou do topo do centro (no fim da rolagem, o último visível); títulos recolhidos não contam.
  Ramos recolhíveis: seta em quem tem subtópicos; estado na sessão (`anko:navegacao:<slug>`), chaveado pelo
  caminho dos textos (`chaveDe`), então vale na leitura e na edição. Atual escondido num ramo recolhido:
  marca o ramo (`marcado`). Desempenho (notas com centenas de títulos): o atual vem de um IntersectionObserver (nada é
  medido a cada quadro), atualiza no máximo a cada 120 ms, a árvore é memorizada (`Ramo`) e os ramos de cima fora da vista
  têm `content-visibility: auto`; cada troca do destaque custa um quadro com a página inteira.
  Na edição, o editor (`editor/navegacao.ts`) tira os títulos do texto ao vivo (`titulosDoTexto`) e os
  publica em `notas/navegacaoEdicao.ts` (zustand, sem CodeMirror); ali os itens são botões (sem `href`,
  senão o interceptador de links trata como âncora) que rolam o editor e põem o cursor no título.
- Leitura: `ui/dobras.ts` recolhe seções (títulos) e sublistas sobre o HTML do servidor; estado em
  `sessionStorage` `anko:dobras:<slug>`. O Shell manda `anko:revelar` antes de rolar até uma âncora.
- **Leitura interativa** (`notas/leituraDom.ts`, ligado pelo `ligar` do `Markdown`; regras puras e testadas em
  `notas/leitura.ts`): o servidor põe `data-linha` em cada bloco (linha no corpo sem frontmatter, já descontados os
  cards); o que grava reescreve aquela linha pela sessão (`trocarCorpo`) e **confere a linha antes** (não confere:
  avisa e não grava). Grava: checkboxes (`alternarTarefa`), célula de tabela (clique duplo, `trocarCelula`), título do
  cabeçalho (clicar renomeia, `notas/acoes.ts`, o mesmo do explorador). Só na tela: Copiar nos blocos de código, clicar
  na fórmula copia o LaTeX, ícone no título copia o link da seção (`ui/copiar.ts`, com recado `ui/recado.ts`; fora de
  contexto seguro usa `execCommand`), clicar na imagem amplia, prévia ao parar o mouse num `[[link]]` ou nota de
  rodapé (só `pointerType` mouse), clicar no `th` ordena (`compararCelulas`: pt-BR, `1.200` é milhar). Clique duplo no
  texto abre o editor com a palavra clicada selecionada (`posicaoNoTexto` → `Editor selecao`). Cabeçalho: Tarefas
  ("2 de 4 feitas", `contarTarefas`). Sem `ligar` (cards), as checkboxes ficam desabilitadas.
- `scripts/e2e/leitura.mjs` ALTERA o vault (cria a nota Leitura e um anexo, grava e renomeia): só numa cópia.
- `scripts/e2e/editor.mjs` ALTERA o vault (Receitas, anexos colados): depois rode `scripts/dev.sh --limpar`.

## Explorador e busca
- Categorias = pastas dentro de `notas/` (a própria `notas/` não aparece). Pastas começam
  fechadas e lembram o estado na sessão do navegador (`sessionStorage` `anko:pastas-abertas`).
- Toda caixa de busca usa a mesma sintaxe: `#tag` e `@categoria` filtram (com filhas) e o
  resto é texto (`ler_consulta` no servidor). Explorador (filtra no cliente, `filtrarExplorador`)
  e grafo (pela URL `?q=`, só destaca): tudo precisa casar. Cards (só a revisão): os filtros vêm da URL (`?tag=`, `?cat=`, `?nota=`).
- **Tudo é aproximado (fuzzy)**, nas três caixas (explorador, cards, painel do grafo): `#` e `@` por
  segmento (`parecido`/`casa_sequencia` em `anko/categorias/servico.py`) e o texto palavra a palavra
  (`casa_texto`): igual, começo (3+ letras), parecido (4+, limiar 80) ou trecho do meio. `@caclulo`,
  `@calc`, `#calculi` e `transfromada` funcionam. O grafo casa no cliente com `ui/fuzzy.ts`, cópia da
  mesma regra (com os mesmos casos de teste): mudou uma, mude a outra.
- Notas têm nome único no vault (os links são pelo nome): a nova nota recusa repetidos.
- `scripts/e2e/explorador.mjs` ALTERA o vault: depois rode `scripts/dev.sh --limpar`.

## Armadilhas já encontradas
- Leitura com `content-visibility: auto` em cada bloco de `.nota-corpo .markdown` (notas grandes rolam leves). Isso prende a
  pintura à caixa do bloco (`overflow-clip-margin` deixa as setas das dobras aparecerem) e não deixa as margens de dentro
  escaparem (as do primeiro/último item das listas são zeradas em `nota.css`). Algo novo que desenhe fora do bloco precisa caber
  nessa margem.
- `npx tsc -p .` na raiz do `web/` não confere nada (o tsconfig só tem referências): use `npm run typecheck` (`tsc -b`).
- `offsetLeft` é relativo ao `offsetParent`: contêineres medidos assim precisam de `position: relative`.
- Uma `EventSource` aberta por página no cache de voltar/avançar segura uma conexão: por isso
  `eventos.ts` fecha no `pagehide`. O servidor também encerra cada fluxo (`DURACAO`).
- Depois de mudar esquemas da API, `npm run gen:api`: o `check.sh` falha se `tipos.gen.ts` ficou velho.
- `/login` é tela de passagem: nunca vira aba (`iniciarAbas`/`sincronizarAbaAtiva`); com sessão, segue
  para o `next` (`features/auth/destino.ts`, só caminhos deste site).
- 401 só reconsulta a sessão se havia uma aberta (`api/consultas.ts`): na tela de login, reconsultar
  desmontaria o formulário e apagaria o erro.

## Testar no navegador
`scripts/e2e/h.mjs` abre um Chrome headless via CDP (`abrir()`), com helpers `ir`, `ev`,
`check`, `abas`, `foto` e `send` (eventos reais: `Input.dispatchMouseEvent`, `...KeyEvent`,
`...TouchEvent`). Copie `smoke.mjs` como modelo. `ANKO_URL` muda o alvo (padrão :8000, que serve
o build; `ANKO_URL=http://127.0.0.1:5173` testa o Vite); prints em `dev/fotos`. O `login.mjs` sobe
sozinho uma instância com senha (o dev.sh roda sem login) para testar a tela de entrar e o `?next=`.
