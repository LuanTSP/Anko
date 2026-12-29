# Anko

Cliente web (FastAPI com API JSON + React + TypeScript, ver `docs/arquitetura.md`) para aquisição e fixação de conhecimento sobre um
vault de notas markdown: explorador, notas renderizadas, grafo de links,
flashcards com FSRS. **Tudo o que o usuário vê é em português (pt-BR)**: interface, mensagens e
erros da API. Nomes e comentários no código podem ser em inglês ou português (não renomear só
para traduzir). Commits em pt-BR.

## Decisões de escopo (não reabrir sem o usuário pedir)
- **Sem Obsidian.** Nada no app depende dele (nem botões, nem links `obsidian://`, nem
  configuração). O vault markdown é a fonte da verdade.
- **Editor próprio** (fase 6, feita): markdown **estilizado** no CodeMirror (o LaTeX e os sinais
  ficam visíveis; nada de WYSIWYG; com o cursor numa fórmula, a prévia desenhada aparece logo abaixo do código) e leitura pelo HTML do servidor. O YAML fica fora do editor:
  as tags são etiquetas no topo e o servidor regrava o cabeçalho. Gravação automática, com aviso
  de conflito (409) quando o arquivo muda por fora. Organizar continua pelo explorador.
- **Sem hierarquia entre notas.** `[[X]]` é um link simples: não há nota pai/filha, raízes nem
  folhas. O grafo mostra a direção do link (seta de quem cita para a citada), a pedido do usuário.
- **Rodapé da nota (feito):** automático e não editável, só **Liga para** (links da nota, quebrados
  marcados) e **Ligada por** (backlinks), num cartão como o do cabeçalho.
- **Flashcards na nota (feito):** os cards continuam escritos no `.md` (`frente :: verso` ou o bloco com `?`),
  mas a **leitura não os mostra**: cada nota tem a seção **Flashcards** (listar, criar, editar, apagar, sem
  precisar da sintaxe) e a contagem no cabeçalho. A aba **Cards é só para estudar** (Revisar; `?nota=` revisa
  uma nota). Não há mais a lista "Todos os cards".
- **Leitura interativa (feito):** sem abrir o editor dá para marcar checkboxes, editar célula de tabela (clique duplo),
  renomear pelo título do cabeçalho, copiar código/fórmula/link da seção, ampliar imagem, ver prévia de `[[link]]` e
  nota de rodapé e ordenar tabela (só na tela). Clique duplo no texto abre o editor na palavra clicada. Toda escrita
  reescreve a linha do `.md` (o servidor marca `data-linha` nos blocos) e confere a linha antes de gravar.
- **Grafo:** três visões (`?visao=`): por **notas** (setas entre notas, cor = ilha), por **categorias**
  (categorias como anéis, seta da filha para a mãe; notas em cinza ligadas à pasta onde estão) e por
  **tags** (tags como anéis, notas em cinza ligadas a cada tag delas).
- **Tags sem hierarquia.** `/` é só um caractere: `mat/calculo` é uma tag própria, sem relação com `mat`
  (filtrar por tag, renomear e apagar mexem só na tag exata). A busca continua aproximada: `#mat` acha
  `mat/calculo` por texto, não por hierarquia.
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
ANKO_URL=http://127.0.0.1:5173 node scripts/e2e/smoke.mjs  # o mesmo no Vite
node scripts/e2e/editor.mjs       # editor (ALTERA o vault: depois scripts/dev.sh --limpar)
ANKO_URL=… ANKO_VAULT_DIR=<cópia> node scripts/e2e/flashcards.mjs  # seção Flashcards (ALTERA o vault: só numa instância com cópia)
ANKO_URL=… ANKO_VAULT_DIR=<cópia> node scripts/e2e/leitura.mjs     # leitura interativa (idem)
node scripts/e2e/login.mjs        # login com senha: sobe a própria instância (:8097), não precisa do dev.sh
```
- **Modo dev** (`ANKO_DEV=true`, ligado pelo `dev.sh`): uvicorn reinicia ao mudar `.py`; no React,
  use o :5173 (o :8000 serve o último `npm run build`; os roteiros e2e usam o :8000 por padrão,
  então refaça o build antes deles). Só é aceito com `ANKO_HOST=127.0.0.1`.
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
- CSP estrita (`script-src 'self'`): nada de JS inline nem `eval` (o build do Vite já obedece).
