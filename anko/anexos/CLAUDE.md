# anexos

Imagens e outros arquivos do vault. `servico.py`: `listar_imagens`, `nome_seguro`, `salvar_imagem`.

- `GET /arquivo/{nome}` (fora de `/api`, sem OpenAPI): serve o anexo citado no HTML das notas; só tipos de
  anexo (`is_attachment`), procurado em `anexos/` e depois no vault (`Vault.find_attachment`).
- `GET /api/anexos` → nomes das imagens de `anexos/` (autocompletar de `![[` no editor).
- `POST /api/anexos?nome=x.png` com a imagem no **corpo cru** (sem multipart) → 201 `{nome}`.
  Só extensões de imagem (`IMAGE_EXTS`), até 20 MB (413), nome limpo e único (`x-1.png`), gravação atômica.
- Imagens online (`![](https://…)`) não passam por aqui: a CSP libera `img-src https:` e o renderizador
  põe `referrerpolicy="no-referrer"`.
