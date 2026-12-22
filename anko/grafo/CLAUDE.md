# grafo

Grafo sem direção dos `[[links]]`, ilhas, notas isoladas e estatísticas (`servico.py`).

- `GET /api/grafo?visao=notas&q=#tag @categoria&isoladas=true` → `Grafo{visao, nos, arestas}`; visão desconhecida → 400.
- **Visão nova:** um arquivo em `visoes/` com `def visao_x(st, consulta, isoladas) -> Grafo` e uma linha em
  `visoes/__init__.py` (`VISOES`). A visão por categorias (fase 5) entra assim.
- O texto livre da busca não filtra nós: o cliente usa para destacar.
- O JSON antigo do `grafo.js` (`/p/grafo-dados`) sai na fase 4.
