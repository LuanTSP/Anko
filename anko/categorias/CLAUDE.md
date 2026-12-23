# categorias

Categoria = caminho da pasta dentro de `notas/` (a própria `notas/` não conta). Também lê a consulta
`#tag @categoria texto` (`ler_consulta`) e compara de forma aproximada: nomes de tag/categoria por
segmento (`parecido`, `casa_sequencia`) e texto livre palavra a palavra (`casa_texto`).

- `GET /api/categorias` → lista de caminhos (`"Matemática/Cálculo"`).
- Usada por busca, grafo, explorador e cards: mudar `parecido`/`casa_texto` muda todas as buscas.
  O cliente tem uma cópia da regra em `web/src/ui/fuzzy.ts` (busca do grafo): mantenha as duas iguais.
