# grafo

Grafo dos `[[links]]` (`servico.py`): `directed` guarda as arestas com direção (quem cita → citada), que vão
para a API; `edges` (sem direção) serve às ilhas e estatísticas. Notas isoladas e estatísticas também ali.

- `GET /api/grafo?visao=notas&q=#tag @categoria&isoladas=true` → `Grafo{visao, nos, arestas}`; visão desconhecida → 400.
- Visões (`visoes/`):
  - `notas`: nós = notas; arestas `link` com direção; `grupo` = ilha.
  - `categorias`: nós = categorias (id `cat:A/B`, inclusive vazias quando não há filtro) e notas;
    arestas `subcategoria` (filha → mãe) e `contem` (nota → a pasta onde está). `grupo` = ramo de
    primeiro nível (0 = o com mais notas). Notas da raiz de notas/ ficam soltas (`isoladas=false` as esconde).
- **Visão nova:** um arquivo em `visoes/` com `def visao_x(st, consulta, isoladas) -> Grafo` e uma linha em
  `visoes/__init__.py` (`VISOES`).
- O texto livre da busca não filtra nós: o cliente usa para destacar.
