#!/usr/bin/env bash
# Verificação única do projeto: rode antes de cada commit.
#   scripts/check.sh            # lint, formatação e testes (servidor; cliente quando existir web/)
#   scripts/check.sh --docker   # + pytest dentro da imagem Docker (Python 3.12, igual à produção)
# O e2e no navegador fica à parte (precisa do dev.sh rodando): node scripts/e2e/smoke.mjs
set -euo pipefail
cd "$(dirname "$0")/.."

PY=.venv/bin/python
if [[ ! -x $PY ]]; then
  echo "Crie o ambiente antes: scripts/dev.sh (ou python3 -m venv .venv && .venv/bin/pip install -e '.[dev]')" >&2
  exit 1
fi

passo() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

passo "ruff (lint)"
$PY -m ruff check anko tests scripts
passo "ruff (formatação)"
$PY -m ruff format --check anko tests scripts
passo "pytest"
$PY -m pytest -q
passo "contrato da API em dia (web/openapi.json)"
$PY scripts/openapi.py --check

# Cliente (React + TypeScript), a partir da fase 3 da refatoração.
if [[ -f web/package.json ]]; then
  passo "cliente: tipos da API em dia"
  (cd web && npm run --silent gen:api:check)
  passo "cliente: tsc"
  (cd web && npm run --silent typecheck)
  passo "cliente: eslint"
  (cd web && npm run --silent lint)
  passo "cliente: vitest"
  (cd web && npm run --silent test -- --run)
fi

if [[ "${1:-}" == "--docker" ]]; then
  passo "pytest na imagem Docker"
  docker build -q -t anko:latest . >/dev/null
  docker run --rm -u 0 -v "$PWD/tests:/app/tests:ro" --entrypoint sh anko:latest \
    -c "pip install -q pytest httpx && cd /app && python -m pytest -q tests"
fi

printf '\n\033[1;32mtudo certo\033[0m\n'
