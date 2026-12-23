# Arquitetura do Anko e refatoração em fases

Documento de referência para quem (pessoa ou agente) for mexer na estrutura do projeto.
A refatoração foi aprovada pelo usuário em 2026-12-22. Ela deixa o código pronto para três
funcionalidades grandes: **editor próprio** (escreve em markdown, lê formatado), **rodapé
automático Links / Backlinks** e **grafo com visões por notas e por categorias**.

## Estado das fases

Cada fase é uma branch `feature/…` a partir da `develop`. Merge e push só acontecem com a
autorização do usuário.

| Fase | O quê | Estado |
|---|---|---|
| 0 | ruff, `scripts/check.sh` e este documento | feita |
| 1 | backend em fatias por feature, **sem mudar comportamento** | feita |
| 2 | API JSON (`/api/*`, Pydantic), SSE `/api/eventos`, contrato `web/openapi.json` | feita |
| 3 | cliente React + TypeScript + Vite com **paridade** total, em `/` (antigo em `/legado`) | feita |
| 4 | remover Jinja, htmx, `static/js` e `vendor/` antigos | feita |
| 4b | limpeza: formatos do cliente antigo fora, código morto, arquivos grandes divididos | feita |
| 5 | rodapé Liga para / Ligada por; grafo por categorias (e por tags) | feita |
| 6 | editor: modos Ler/Editar (CodeMirror), gravação automática, tags, imagens, menu, dobras | feita |

Ao terminar uma fase, atualize a tabela no mesmo commit.

## Princípios

1. **Fatias por funcionalidade.** Cada feature mora num lugar só, com o mesmo nome no
   servidor e no cliente: `notas`, `grafo`, `cards`, `explorador`, `busca`, `tags`,
   `organizar`, `categorias`, `auth`.
2. **Contrato tipado de ponta a ponta.**
   - Os esquemas Pydantic geram o OpenAPI (`scripts/openapi.py` → `web/openapi.json`), e o
     OpenAPI gera `web/src/api/tipos.gen.ts` com `openapi-typescript` (fase 3).
   - Os dois arquivos são versionados, e o `check.sh` falha se estiverem desatualizados.
3. **Camadas finas.**
   - `api.py` só cuida de HTTP; `servico.py` não sabe nada de HTTP e é testado direto.
   - No cliente, componentes não fazem `fetch`: usam hooks da feature, que usam o cliente
     tipado.
4. **Arquivos pequenos** (até ~300 linhas). Cada feature tem um `CLAUDE.md` curto (o que é,
   rotas, regras) em `anko/<feature>/`.
5. **Uma fonte da verdade por regra.**
   - Markdown, wikilinks, cards e tags ficam só no Python (`anko/core/parser.py`,
     `anko/core/render.py`).
   - O cliente nunca reimplementa o parser: a pré-visualização do editor usa o renderizador
     do servidor. Exceções pequenas, com os mesmos casos de teste dos dois lados: a busca
     aproximada (`web/src/ui/fuzzy.ts`) e a localização dos flashcards no texto, para a seção
     Flashcards da nota editar no lugar (`web/src/features/cards/texto.ts`).
6. **Um comando verifica tudo:** `scripts/check.sh`. O e2e no navegador roda à parte.

## Estrutura alvo

### Servidor
```
anko/
  app.py          create_app: routers, estáticos do cliente (web/dist), CSP, auth
  config.py
  core/           vault, parser, index, watcher, render
  estado.py       AppState e a dependência Estado das rotas
  esquemas.py     esquemas comuns (Erro, NotaRef, NotaResumo, TagContagem)
  eventos.py      SSE /api/eventos: evento `vault` com a versão (caminhos alterados: quando o editor pedir)
  <feature>/
    esquemas.py   Pydantic (entrada e saída)
    servico.py    regra pura (o código atual, só movido)
    api.py        APIRouter fino em /api/<feature>
```
**API (fase 2, pronta):**
- Tudo em `/api/*`, com 401 em JSON (`{"detail": "Não autenticado."}`) sem sessão; `/api/auth/*`
  é público. Erros de regra: 400/404 com `{"detail": "..."}`; corpo inválido: 422.
- O cliente antigo segue nas rotas HTML (fora do OpenAPI); o JSON do `grafo.js` antigo mudou
  para `/p/grafo-dados`, liberando `/api/grafo` para o formato novo.
- `GET /api/openapi.json` serve o contrato (com login); `scripts/openapi.py` grava a cópia
  versionada em `web/openapi.json`.

Contratos para as fases 5 e 6:

- **Nota (já na API):** `GET /api/notas/{slug}` devolve `html`, `topicos`, `links`, `backlinks`
  e `versao` (hash do texto).
  - `links` vem de `index.outgoing`, sem repetições; quebrados têm `nota: null`.
  - `backlinks` vem de `index.incoming`.
  - O rodapé é calculado do índice, nunca gravado no arquivo.
- **Gravação:** `PUT /api/notas/{path}` recebe `{texto, versao}`, em que `versao` é o hash
  lido. Se o arquivo mudou no disco (Syncthing), responde 409 com o texto atual. Usa
  `Vault.atomic_write` e `index.update_paths`.
- **Grafo:** `GET /api/grafo?visao=notas|categorias&q=…`. O esquema é comum às visões:
  `{nos: [{id, tipo, rotulo, grupo, slug?}], arestas: [{origem, destino, tipo}]}`.
  - Cada visão é um arquivo em `anko/grafo/visoes/`, registrado em `VISOES` (`notas`, `categorias`, `tags`).
  - Na visão `tags`, as tags são nós (sem hierarquia) e as arestas `marcada` vão de cada nota para cada tag dela.
  - Na visão `notas`, as arestas `link` têm direção (quem cita → citada).
  - Na visão `categorias`, as categorias são nós coloridos pelo ramo de primeiro nível, e as arestas
    vão da subcategoria para a mãe (`subcategoria`) e da nota para a sua categoria direta (`contem`).

### Cliente (`web/`)
```
web/src/
  main.tsx, app/      roteador, shell (painéis, gavetas, atividades), abas (zustand), links
  api/                cliente tipado (openapi-fetch), tipos.gen.ts, useEventos (SSE)
  ui/                 Icone, Dialogo, Menu, Rolagem, Markdown (HTML + KaTeX), campos
  features/<feature>/ componentes + consultas (react-query) + CSS da tela
  estilos/            tokens.css (o :root do app.css antigo), base.css, paginas.css, fontes
```
Detalhes e regras em `web/CLAUDE.md`.
**Dependências:**
- base: react, react-router, @tanstack/react-query, zustand;
- contrato: openapi-typescript e openapi-fetch;
- grafo e matemática: force-graph e katex;
- editor: @codemirror/* (carregado sob demanda, fora do bundle inicial);
- testes e lint: vitest e eslint. O e2e é o harness CDP de `scripts/e2e/` (sem Playwright):
  o cliente React mantém os ids e classes do antigo, então os mesmos roteiros testam os dois.

Sem kit de UI: os componentes seguem o visual do GNOME (ver `web/CLAUDE.md`, seção Visual).

**Servidor e cliente:** o servidor entrega o `index.html` do build nas telas (`/`, `/nota/*`,
`/grafo`, `/cards*`, `/nova`, `/tags`, `/login`), sem login (o app mostra a tela de entrar).
Fora da API só restam `/health` e `/arquivo/*`. O cliente htmx conviveu atrás de `/legado`
durante a fase 3 e saiu na fase 4 (Jinja2 e python-multipart deixaram as dependências).

**Entrega:** o `Dockerfile` passa a ter duas etapas. O `node:22` faz o build do `web/dist`, que
é copiado para a imagem Python, então não há Node no runtime. No dev, o `scripts/dev.sh` sobe o
uvicorn e o Vite (com proxy de `/api`). A CSP fica estrita em produção.

## Receita: nova funcionalidade (a partir da fase 2)

1. **Esquema:** `anko/<feature>/esquemas.py`, com os modelos Pydantic de entrada e saída.
2. **Regra:** `anko/<feature>/servico.py`, uma função pura que recebe o índice e o vault, com
   teste em `tests/test_<feature>.py`.
3. **Rota:** `anko/<feature>/api.py` chama o serviço, com teste de API (status e erros).
4. **Contrato:** `.venv/bin/python scripts/openapi.py` atualiza `web/openapi.json` e
   `cd web && npm run gen:api` atualiza `tipos.gen.ts` (a partir da fase 3).
5. **Hook:** `web/src/features/<feature>/consultas.ts`, com useQuery ou useMutation; o SSE
   invalida o cache inteiro a cada mudança do vault.
6. **Tela:** componentes em `web/src/features/<feature>/`, usando os componentes de `ui/`, sem
   CSS solto fora dos tokens.
7. **Navegador:** roteiro em `scripts/e2e/` (harness CDP) para o comportamento.
8. **Fechamento:** `scripts/check.sh` verde, atualizar o `CLAUDE.md` da feature e commitar na
   branch.
