# Anko

Aquisição e fixação de conhecimento sobre um vault de notas markdown.

- **Tudo no cliente web do Anko:** explorador com pastas (categorias), notas renderizadas, grafo interativo, busca, tags em massa, criação de notas pelo template e revisão de flashcards com FSRS. Um editor de notas no próprio app está planejado; até lá, os arquivos `.md` podem ser editados com qualquer editor de texto.

O vault (markdown puro) é a única fonte da verdade, e o Syncthing o sincroniza entre servidor, PC e celular. O Anko só lê o vault e mantém um índice SQLite descartável. As únicas escritas que ele faz no vault são criar nota, renomear ou apagar tag, organizar pastas e notas pelo explorador e registrar revisões.

```
Ubuntu Server (docker compose)                      PC (opcional, offline)
┌──────────────────────────────────────────┐        ┌──────────────────────────┐
│ syncthing ◄─► ./vault ◄─► anko :8080     │ ◄────► │ Syncthing ◄─► vault      │
│                           └► ./data/     │  sync  │ anko (127.0.0.1:8080)    │
└──────────────────────────────────────────┘        └──────────────────────────┘
      ▲ Tailscale → navegador (celular / PC)
```

## Instalação no servidor

Pré-requisitos: Docker com o plugin compose. O acesso remoto é feito pelo Tailscale que já roda no servidor.

```bash
git clone <este repositório> anko && cd anko
mkdir -p vault data syncthing          # crie antes, para não ficarem com dono root
cp .env.example .env                   # ajuste PUID/PGID (id -u / id -g), TZ e portas
docker compose build
docker compose run --rm anko python -m anko.hashpw   # define a senha do cliente web
docker compose up -d
```

- Cliente web: `http://<ip-tailscale-do-servidor>:8080`
- Syncthing: `http://<ip-tailscale-do-servidor>:8384`. **Defina usuário e senha da GUI na primeira vez.**

Para aceitar conexões só pelo Tailscale, defina `ANKO_BIND` e `SYNCTHING_GUI_BIND` no `.env` com o IP do servidor no Tailscale (`tailscale ip -4`).

### Sincronização com o Syncthing

1. Na GUI do Syncthing do servidor, adicione a pasta `/var/syncthing/vault`. Ela é a mesma `./vault` que o Anko usa.
2. Instale o Syncthing no PC e no celular (no Android, use o app Syncthing-Fork) e conecte os dispositivos pelo ID.
3. Compartilhe a pasta com os dispositivos.

O Anko percebe as mudanças em segundos (watchdog). Ele também faz uma varredura completa a cada 5 minutos, por segurança.

## Modo local no PC (opcional, offline)

O mesmo app, sem login, escutando só em `127.0.0.1`, sobre a pasta do vault que o Syncthing do PC já sincroniza:

```bash
ANKO_VAULT_PATH=~/caminho/do/vault docker compose -f docker-compose.local.yml up -d --build
# http://127.0.0.1:8080
```

Sem Docker:

```bash
pip install .
ANKO_VAULT=~/caminho/do/vault ANKO_DATA=./data-local ANKO_DEVICE=pc ANKO_AUTH=false ANKO_HOST=127.0.0.1 python -m anko
```

Cada instância grava as revisões no seu próprio arquivo, `vault/.anko/reviews/<dispositivo>.jsonl`. O estado dos cartões vem da junção de todos esses arquivos. Por isso dá para revisar no servidor e no PC sem conflitos no Syncthing. **Use um `ANKO_DEVICE` diferente em cada instância.**

## Convenções do vault

```
vault/
├── notas/                # todas as notas (nome do arquivo = título da nota)
├── anexos/               # imagens
├── templates/nota.md     # cabeçalho das notas novas ({{id}}, {{titulo}}, {{data}}, {{tags}})
└── .anko/reviews/        # histórico de revisões (um arquivo por dispositivo)
```

| O quê | Sintaxe |
|---|---|
| Link | `[[Nota]]`, `[[Nota\|texto]]`, `[[Nota#seção]]`. Liga as duas notas no grafo (sem hierarquia) |
| Imagem | `![[figura.png]]`, `![[figura.png\|300]]` |
| Tags | `tags: [a, b]` no frontmatter ou `#tag` / `#area/subarea` no texto |
| Flashcard de uma linha | `Pergunta :: Resposta` (com espaço dos dois lados de `::`) |
| Flashcard multilinha | linhas da frente, uma linha só com `?`, linhas do verso até a próxima linha em branco |
| LaTeX | `$...$` e `$$...$$` |

Tudo dentro de blocos de código é ignorado. Cada cartão herda as tags da nota, e a revisão pode ser filtrada por elas. O id de um cartão vem do texto da frente: editar só o verso mantém o histórico, mas mudar a frente cria um cartão novo.

## Configuração (variáveis `ANKO_*`)

| Variável | Padrão | Descrição |
|---|---|---|
| `ANKO_VAULT` | `/vault` | pasta do vault |
| `ANKO_DATA` | `/data` | índice, chave de sessão e hash da senha |
| `ANKO_DEVICE` | `servidor` | nome deste dispositivo no histórico de revisões |
| `ANKO_HOST` / `ANKO_PORT` | `0.0.0.0` / `8080` | onde o servidor escuta |
| `ANKO_AUTH` | `true` | `false` só é aceito com `ANKO_HOST=127.0.0.1` |
| `ANKO_PASSWORD_HASH` | — | alternativa ao arquivo `data/password.hash` |
| `ANKO_COOKIE_SECURE` | `false` | `true` se o acesso for por HTTPS |
| `ANKO_NEW_CARDS_PER_DAY` | `20` | limite diário de cartões novos |
| `ANKO_RESCAN_SECONDS` | `300` | intervalo da varredura completa de segurança |

## Desenvolvimento

```bash
scripts/dev.sh                 # cria o .venv, instala o cliente e sobe :8000 (servidor) e :5173 (Vite)
.venv/bin/python -m pytest -q  # testes
node scripts/e2e/smoke.mjs     # fumaça no navegador (com o dev.sh rodando; Node 22+ e Chrome)
```

O `dev.sh` usa um vault de exemplo em `dev/vault` (cópia de `tests/fixtures/vault`; `--limpar`
recria) ou `DEV_VAULT=<cópia do seu vault>`. Mudanças em Python reiniciam o servidor; no
cliente, use o :5173, que recarrega ao vivo. Notas para agentes e detalhes da arquitetura:
`CLAUDE.md` (raiz, `anko/`, `web/` e `tests/`) e `docs/arquitetura.md`.

Estrutura do código: `anko/` é o servidor (FastAPI, API JSON em `/api/*`, uma pasta por funcionalidade; `anko/core` tem vault, parser, índice, watcher e renderização) e `web/` é o cliente (React + TypeScript + Vite; o build em `web/dist` é servido pelo FastAPI e entra na imagem Docker).
