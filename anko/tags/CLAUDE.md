# tags

Renomear e apagar tag em massa, editando o YAML no lugar (ruamel: comentários e indentação preservados).

- `GET /api/tags` · `GET /api/tags/afetadas?tag&acao=renomear|apagar` (prévia) · `POST /api/tags/{renomear, apagar}` → `{alteradas}`.
- Tags **não têm hierarquia** (decisão do usuário): `/` é só um caractere, `mat/calculo` é uma tag própria.
  Renomear e apagar mexem só na tag exata. A busca (`#mat` acha `mat/calculo`) é fuzzy de texto, não hierarquia.
