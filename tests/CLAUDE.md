# Testes

- `pytest -q` na raiz. `conftest.py` copia `fixtures/vault` para um diretório temporário
  a cada teste (fixtures `vault_dir`, `vault`, `index`, `settings`); nunca altere a fixture
  durante um teste.
- `test_api.py` cobre a API JSON (`/api/*`): entra por `POST /api/auth/entrar` e confere
  status, formato e erros (400/404/422). O gerador do SSE (`eventos.fluxo`) tem `limite=` e `duracao=` (o fluxo encerra
  sozinho; o `EventSource` reconecta).
- `test_web.py` usa `TestClient(create_app(settings))` com login (`senha-de-teste`).
  Para simular o htmx: `headers={"HX-Request": "true", "HX-Target": "centro"}` (ou o alvo
  parcial, ex.: `cards-lista`). Com a fixture `com_cliente` (um `web/dist` falso), confere que as
  telas entregam o `index.html` do React e que o cookie `anko_cliente=legado` volta ao htmx.
- Datas nos testes de cards são fixas (`T0`); passe `now=` às funções de `cards/servico.py`.
- Regra nova se testa no serviço da fatia (`anko/<feature>/servico.py`), sem HTTP, como em
  `test_servicos.py`; o `test_web.py` cobre só o que a rota acrescenta.

## O que há no vault de exemplo (`fixtures/vault`)
- 7 notas: Álgebra Linear, Cálculo, Farinha, Isolada, Matemática, Receitas,
  Transformada de Fourier. O grafo → 7 nós e 4 links (sem direção); `Cálculo` tem `[[Limites]]` quebrado.
- 3 cards: 2 em Cálculo (`O que é uma derivada? :: ...` e um multilinha com `?`) e 1 em
  Transformada de Fourier (tag `sinais`). O `x :: y` dentro de bloco de código não conta.
- Tags com hierarquia (`mat`, `mat/calculo`), um comentário no YAML de Cálculo (deve ser
  preservado em edições) e o anexo `anexos/espectro.png`.

Mudou a fixture? Ajuste os números acima e os testes que dependem deles.
Comportamento no navegador vai em `scripts/e2e/` (ver `anko/web/CLAUDE.md`).
O cliente React tem testes unitários próprios (vitest, `web/src/**/*.test.ts`; ver `web/CLAUDE.md`).
