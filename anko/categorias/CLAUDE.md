# categorias

Categoria = caminho da pasta dentro de `notas/` (a própria `notas/` não conta). Também lê a consulta
`#tag @categoria texto` (`ler_consulta`) e compara nomes de forma aproximada (`parecido`).

- `GET /api/categorias` → lista de caminhos (`"Matemática/Cálculo"`).
- Usada por busca, grafo, explorador e cards: mudar `parecido` muda todas as buscas.
