# Anko

Cliente web (FastAPI + React + TypeScript; o cliente antigo em Jinja2 + htmx sai na fase 4, ver
`docs/arquitetura.md`) para aquisição e fixação de conhecimento sobre um
vault de notas markdown: explorador, notas renderizadas, grafo de links,
flashcards com FSRS. Interface e código em **português (pt-BR)**: nomes, comentários,
mensagens e commits.

## Decisões de escopo (não reabrir sem o usuário pedir)
- **Sem Obsidian.** Nada no app depende dele (nem botões, nem links `obsidian://`, nem
  configuração). O vault markdown é a fonte da verdade.
- **Editor próprio planejado** (fase 6 de `docs/arquitetura.md`), **só quando o usuário pedir**.
  Até lá, o app cria nota pelo template e faz edições pontuais: renomear/apagar tag e organizar
  pelo explorador (pastas = categorias, mover, renomear nota com seus links, lixeira).
- **Sem hierarquia entre notas.** `[[X]]` é um link simples: o grafo não tem direção e não há
  nota pai/filha, raízes nem folhas.
- **Rodapé da nota (fase 5):** automático e não editável, só **Links** (para onde a nota liga)
  e **Backlinks** (quem liga para ela). Hoje a nota não tem rodapé.
- **Grafo (fase 5):** visão por notas (atual) e por categorias.
- Sem site público e sem CLI por enquanto: toda a gestão é pelo cliente web.
- Deploy híbrido: Docker no servidor (com login) e, opcionalmente, instância local no PC
  (sem login, só 127.0.0.1). Sincronização do vault pelo Syncthing.

## Git (regra do usuário)
- Desenvolver na `develop`. Cada feature ou bugfix é uma branch da `develop`
  (`feature/<nome>`, `bugfix/<nome>`), mergeada de volta com `--no-ff`.
- **Merge na `develop` e push no GitHub só com autorização explícita do usuário, a cada vez.**
  Criar a branch e commitar nela pode; depois, parar e perguntar.
- **A `master` é sagrada: nunca commitar, mergear nem dar push nela.**
- O servidor de teste roda a `develop` (puxada do GitHub): sem push autorizado, sem deploy.

## Comandos
```bash
scripts/dev.sh                    # uvicorn (:8000, serve o web/dist) + Vite (:5173, React com HMR)
scripts/dev.sh --limpar           # recria dev/vault (cópia de tests/fixtures/vault) e dev/data
DEV_VAULT=~/copia scripts/dev.sh  # outro vault: use sempre uma CÓPIA, o app grava nele
scripts/check.sh                  # ruff, pytest, contrato da API, tsc, eslint, vitest; --docker também na imagem
(cd web && npm ci)                # dependências do cliente (o dev.sh só sobe o Vite se existirem)
(cd web && npm run build)         # regrava web/dist, o que o :8000 e a imagem servem
.venv/bin/python scripts/openapi.py  # regrava web/openapi.json depois de mudar esquemas/rotas da API
(cd web && npm run gen:api)       # e regera web/src/api/tipos.gen.ts a partir dele
.venv/bin/python -m pytest -q     # só os testes (o dev.sh cria o .venv com '.[dev]')
.venv/bin/ruff format anko tests  # formata (o check.sh só confere)
node scripts/e2e/smoke.mjs        # fumaça no navegador (Chrome headless), com o dev.sh rodando
ANKO_URL=http://127.0.0.1:5173 node scripts/e2e/smoke.mjs  # o mesmo no Vite; ANKO_LEGADO=1 no cliente antigo
```
- **Modo dev** (`ANKO_DEV=true`, ligado pelo `dev.sh`): uvicorn reinicia ao mudar `.py`; no React,
  use o :5173 (o :8000 serve o último `npm run build`). No cliente antigo, templates, CSS e JS são relidos a cada requisição e o navegador recarrega sozinho
  (`js/dev.js` consulta `/dev/versao`). Só é aceito com `ANKO_HOST=127.0.0.1`.
- Testes dentro da imagem (Python 3.12, igual à produção): `scripts/check.sh --docker`.
- Deploy no servidor de teste (depois do push da `develop`):
  `ssh <servidor> 'cd ~/anko && git pull && docker compose up -d --build anko'`.
  O `/health` é público; o resto pede login.

## Mapa
- `docs/arquitetura.md` – arquitetura alvo, **refatoração em fases (estado atual)** e a receita
  para criar uma funcionalidade. Leia antes de mexer na estrutura.
- `anko/` – backend (ver `anko/CLAUDE.md`); API JSON em `/api/*`, uma fatia por pasta com seu `CLAUDE.md`.
- `web/` – cliente React + TypeScript + Vite (ver `web/CLAUDE.md`); `web/openapi.json` é o
  contrato da API (gerado), do qual saem os tipos do cliente.
- `anko/web/` – cliente antigo (htmx), atrás de `/legado` até a fase 4 (ver `anko/web/CLAUDE.md`;
  a seção Visual vale para os dois).
- `tests/` – pytest + vault de exemplo (ver `tests/CLAUDE.md`).
- `scripts/dev.sh` – servidor de desenvolvimento. `scripts/e2e/` – roteiros de navegador
  via CDP, sem dependências (Node 22+ e `google-chrome`).
- `dev/` – vault, índice e prints do desenvolvimento local (ignorado pelo git).

## Fluxo de trabalho que funciona
1. Branch a partir da `develop`.
2. `scripts/dev.sh` num terminal; editar e ver no navegador (recarga automática).
3. Testes pytest para regras do servidor; `scripts/e2e/` para comportamento no navegador
   (cliques, abas, teclado). Conferir visualmente com `foto()` do harness.
4. `scripts/check.sh --docker` verde e commit na branch.
5. Pedir autorização; só então merge `--no-ff` na `develop`, push e deploy.

## Cuidados
- Nunca editar as notas originais do usuário por iniciativa própria; trabalhar em cópias.
- CSP estrita (`script-src 'self'`): nada de JS inline, `onclick=`, nem filtros de evento
  do htmx (`hx-trigger="x[cond]"` usa `eval`).
