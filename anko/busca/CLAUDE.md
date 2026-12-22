# busca

Busca de notas: rapidfuzz no título + FTS5 no texto, filtros `#tag` e `@categoria` (de `categorias/`).

- `GET /api/busca?q=` → `{consulta: {texto, tags, categorias}, resultados: [{nota, trecho, por_titulo}]}`.
- A sintaxe da consulta é a mesma de todas as caixas de busca (`ler_consulta`).
