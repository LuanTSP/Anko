# Anko

Cliente web (FastAPI + Jinja2 + htmx) para aquisição e fixação de conhecimento sobre um
vault de notas markdown: explorador, notas renderizadas, grafo de links,
flashcards com FSRS. Interface e código em **português (pt-BR)**: nomes, comentários,
mensagens e commits.

## Decisões de escopo (não reabrir sem o usuário pedir)
- **Sem Obsidian.** Nada no app depende dele (nem botões, nem links `obsidian://`, nem
  configuração). Um editor de notas no próprio app vai existir, mas **só quando o usuário
  pedir**; por enquanto o app cria nota pelo template e faz edições pontuais: renomear/apagar
  tag e organizar pelo explorador (pastas = categorias, mover, renomear nota com seus links,
  lixeira). O vault markdown é a fonte da verdade.
- **Sem hierarquia entre notas.** `[[X]]` é um link simples: o grafo não tem direção, não há
  nota pai/filha, raízes nem folhas, e a nota não tem rodapé (nem links, nem atalhos de cards).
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
scripts/dev.sh                    # servidor local com recarga automática (http://127.0.0.1:8000)
scripts/dev.sh --limpar           # recria dev/vault (cópia de tests/fixtures/vault) e dev/data
DEV_VAULT=~/copia scripts/dev.sh  # outro vault: use sempre uma CÓPIA, o app grava nele
.venv/bin/python -m pytest -q     # testes (o dev.sh cria o .venv com '.[dev]')
.venv/bin/python -m pyflakes anko tests   # se instalado: pip install pyflakes
node scripts/e2e/smoke.mjs        # fumaça no navegador (Chrome headless), com o dev.sh rodando
```
- **Modo dev** (`ANKO_DEV=true`, ligado pelo `dev.sh`): uvicorn reinicia ao mudar `.py`;
  templates, CSS e JS são relidos a cada requisição e o navegador recarrega sozinho
  (`js/dev.js` consulta `/dev/versao`). Só é aceito com `ANKO_HOST=127.0.0.1`.
- Testes dentro da imagem (Python 3.12, igual à produção):
  ```bash
  docker build -t anko:latest .
  docker run --rm -u 0 -v "$PWD/tests:/app/tests:ro" --entrypoint sh anko:latest \
    -c "pip install -q pytest httpx && cd /app && python -m pytest -q tests"
  ```
- Deploy no servidor de teste (depois do push da `develop`):
  `ssh <servidor> 'cd ~/anko && git pull && docker compose up -d --build anko'`.
  O `/health` é público; o resto pede login.

## Mapa
- `anko/` – backend (ver `anko/CLAUDE.md`).
- `anko/web/` – rotas, templates, JS e CSS do cliente (ver `anko/web/CLAUDE.md`).
- `tests/` – pytest + vault de exemplo (ver `tests/CLAUDE.md`).
- `scripts/dev.sh` – servidor de desenvolvimento. `scripts/e2e/` – roteiros de navegador
  via CDP, sem dependências (Node 22+ e `google-chrome`).
- `dev/` – vault, índice e prints do desenvolvimento local (ignorado pelo git).

## Fluxo de trabalho que funciona
1. Branch a partir da `develop`.
2. `scripts/dev.sh` num terminal; editar e ver no navegador (recarga automática).
3. Testes pytest para regras do servidor; `scripts/e2e/` para comportamento no navegador
   (cliques, abas, teclado). Conferir visualmente com `foto()` do harness.
4. pytest local + na imagem Docker e commit na branch.
5. Pedir autorização; só então merge `--no-ff` na `develop`, push e deploy.

## Cuidados
- Nunca editar as notas originais do usuário por iniciativa própria; trabalhar em cópias.
- CSP estrita (`script-src 'self'`): nada de JS inline, `onclick=`, nem filtros de evento
  do htmx (`hx-trigger="x[cond]"` usa `eval`).
