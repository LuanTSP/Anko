#!/usr/bin/env bash
# Servidor local de desenvolvimento, com recarga automática:
#   - http://127.0.0.1:5173  cliente React pelo Vite (recarga ao vivo; /api vai para o 8000);
#   - http://127.0.0.1:8000  servidor Python (reinicia ao mudar .py); serve o último build de
#     web/dist (cd web && npm run build), feito aqui só se ainda não existir.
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
if [[ ! -d web/node_modules ]]; then
  echo "Instalando as dependências do cliente (npm ci)…"
  (cd web && npm ci --no-audit --no-fund)
fi
if [[ ! -f web/dist/index.html ]]; then
  echo "Gerando web/dist (npm run build)…"
  (cd web && npm run --silent build)
fi
(cd web && ANKO_SERVIDOR="http://127.0.0.1:${ANKO_PORT}" exec npx vite --clearScreen false) &
VITE_PID=$!
trap 'kill $VITE_PID 2>/dev/null' EXIT INT TERM
echo "Anko (dev): cliente http://127.0.0.1:5173  ·  servidor http://127.0.0.1:${ANKO_PORT}  ·  vault: ${VAULT}"
.venv/bin/python -m anko
