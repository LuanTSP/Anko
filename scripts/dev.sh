#!/usr/bin/env bash
# Servidor local de desenvolvimento, com recarga automática:
#   - http://127.0.0.1:5173  cliente React pelo Vite (recarga ao vivo; /api vai para o 8000);
#   - http://127.0.0.1:8000  servidor Python (reinicia ao mudar .py); serve o build de web/dist
#     (npm run build) ou, sem build, o cliente antigo; /legado liga o antigo neste navegador.
# Sem login, só em 127.0.0.1. Nunca aponte DEV_VAULT para o vault real: use uma cópia.
#
#   scripts/dev.sh                          # vault de exemplo (cópia de tests/fixtures/vault)
#   DEV_VAULT=~/copia-do-vault scripts/dev.sh
#   ANKO_PORT=8001 scripts/dev.sh
#   scripts/dev.sh --limpar                 # recria dev/vault e dev/data a partir da fixture
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "--limpar" ]]; then
  rm -rf dev/vault dev/data
fi

if [[ ! -x .venv/bin/python ]]; then
  echo "Criando .venv e instalando o Anko (modo editável) + dependências de teste…"
  python3 -m venv .venv
  .venv/bin/pip install -q -e '.[dev]'
fi

VAULT="${DEV_VAULT:-dev/vault}"
if [[ -z "${DEV_VAULT:-}" && ! -d dev/vault ]]; then
  mkdir -p dev
  cp -r tests/fixtures/vault dev/vault
  echo "dev/vault criado a partir de tests/fixtures/vault."
fi
mkdir -p dev/data

export ANKO_VAULT="$VAULT"
export ANKO_DATA="dev/data"
export ANKO_DEVICE="dev"
export ANKO_AUTH=false
export ANKO_HOST=127.0.0.1
export ANKO_PORT="${ANKO_PORT:-8000}"
export ANKO_DEV=true
if [[ -d web/node_modules ]]; then
  (cd web && ANKO_SERVIDOR="http://127.0.0.1:${ANKO_PORT}" exec npx vite --clearScreen false) &
  VITE_PID=$!
  trap 'kill $VITE_PID 2>/dev/null' EXIT INT TERM
  echo "Anko (dev): cliente http://127.0.0.1:5173  ·  servidor http://127.0.0.1:${ANKO_PORT}  ·  vault: ${VAULT}"
else
  echo "Anko (dev) em http://127.0.0.1:${ANKO_PORT}  ·  vault: ${VAULT}  (cliente React: cd web && npm install)"
fi
.venv/bin/python -m anko
