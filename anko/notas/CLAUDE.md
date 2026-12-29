# notas

Abrir (ler + renderizar) e criar notas. `servico.py`: `abrir_nota`, `criar_nota`, `links_da_nota`, `versao_texto`.

- `GET /api/notas?ordem=title|recent` · `GET /api/notas/{slug}` (404) · `POST /api/notas` (201; 400 se o nome já existe).
- A leitura não mostra os flashcards: `abrir_nota` renderiza o corpo sem as linhas dos cards (`strip_cards_map`; a seção
  Flashcards do cliente mostra os cards). `NotaDetalhe.cards` = quantos há. O `line_map` de `strip_cards_map` faz o
  `data-linha` de cada bloco apontar para a linha no corpo do editor (sem frontmatter, com os cards): a leitura
  interativa do cliente grava por ele.
- `NotaDetalhe` traz `links` (saída, sem repetir, quebrados com `nota: null`) e `backlinks`: base do rodapé (fase 5).
- Editor (`edicao.py`): `GET /api/notas/{slug}/fonte` → `{path, corpo, tags_yaml, versao}` (corpo sem o
  frontmatter) · `PUT …/fonte {corpo, versao, tags?}` → a fonte nova; **409** `{detail, atual}` se o arquivo mudou
  desde `versao` (hash do arquivo inteiro). O servidor troca as tags e o `atualizado` no YAML preservando
  comentários (`core/frontmatter.py`); nota sem frontmatter só ganha um quando passa a ter tags.
- As rotas `…/fonte` vêm antes de `/{slug:path}` no `api.py` (senão `X/fonte` casaria como slug).
- Nome é único no vault inteiro (os links são pelo nome).
