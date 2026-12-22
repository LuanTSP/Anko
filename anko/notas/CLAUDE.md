# notas

Abrir (ler + renderizar) e criar notas. `servico.py`: `abrir_nota`, `criar_nota`, `links_da_nota`, `versao_texto`.

- `GET /api/notas?ordem=title|recent` · `GET /api/notas/{slug}` (404) · `POST /api/notas` (201; 400 se o nome já existe).
- `NotaDetalhe` traz `links` (saída, sem repetir, quebrados com `nota: null`) e `backlinks`: base do rodapé (fase 5).
- `versao` = hash do texto lido; o `PUT` do editor (fase 6) vai usá-lo para responder 409 em conflito.
- Nome é único no vault inteiro (os links são pelo nome).
