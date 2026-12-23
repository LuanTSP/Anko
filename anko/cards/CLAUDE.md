# cards

Flashcards com FSRS. `revisoes.py`: histórico por dispositivo (`ReviewStore`, só anexa). `servico.py`: fila do dia (`build_queue`); `lista.py`: lista e previsão; `filtros.py`: quais notas entram e o digitado.

- `GET /api/cards/fila` → `{resumo, carta|null}` · `GET /api/cards?nota&q&estado` → `{cards, contagem}` (cada card com `frente`/`verso` crus e o HTML; a seção Flashcards da nota usa com `?nota=`) ·
  `GET /api/cards/previsao` · `POST /api/cards/responder {card_id, nota 1–4, ms}` → 204 (404 se o card não existe).
- Filtros comuns: `tag` e `cat` repetíveis (qualquer um casa) e `nota` (slug ou caminho).
- No `q` da lista, `#tag`/`@categoria` digitados viram os nomes existentes parecidos (`somar_digitados`).
- `card_id` = hash da frente: mudar a pergunta cria um card novo.
