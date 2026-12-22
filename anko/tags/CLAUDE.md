# tags

Renomear e apagar tag em massa, editando o YAML no lugar (ruamel: comentários e indentação preservados).

- `GET /api/tags` · `GET /api/tags/afetadas?tag&acao=renomear|apagar` (prévia) · `POST /api/tags/{renomear, apagar}` → `{alteradas}`.
- Tags têm hierarquia (`mat/calculo`): renomear `mat` leva as filhas junto.
