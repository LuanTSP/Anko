from anko.core.parser import card_id, mask_code, parse_note, split_frontmatter, strip_cards, strip_cards_map


def test_frontmatter_and_title():
    text = "---\ntitulo: Título X\ntags: [A, b]\n---\n# Outro\ncorpo\n"
    fm, body, offset = split_frontmatter(text)
    assert "titulo" in fm and body.startswith("# Outro") and offset == 4
    note = parse_note(text, "arquivo")
    assert note.title == "Título X"
    assert note.tags == ["a", "b"]


def test_title_falls_back_to_heading_then_stem():
    assert parse_note("# Cabeçalho\n", "x").title == "Cabeçalho"
    assert parse_note("sem título\n", "nome-do-arquivo").title == "nome-do-arquivo"


def test_invalid_frontmatter_is_reported_not_raised():
    note = parse_note("---\ntags: [a\n---\ntexto\n", "x")
    assert note.error and note.meta == {}


def test_links_embeds_and_attachments():
    note = parse_note(
        "Ver [[Nyquist]], [[pasta/Séries#def|séries]], [[Nyquist]] de novo, "
        "![[Outra]] e ![[img.png|300]] e [[#seção local]]\n",
        "x",
    )
    assert [(lk.target, lk.embed) for lk in note.links] == [
        ("Nyquist", False),
        ("pasta/Séries", False),
        ("Outra", True),
    ]
    assert note.attachments == ["img.png"]


def test_inline_tags_skip_code_headings_links_and_numbers():
    text = "# Título\n#tag1 texto #área/sub e #123 e http://x.com/#frag\n`#codigo` [[nota#seção]]\n```\n#dentro\n```\n"
    assert parse_note(text, "x").tags == ["tag1", "área/sub"]


def test_single_line_cards():
    text = "- Pergunta 1? :: Resposta 1\ncampo:: valor dataview\nsem::espaço\n`a :: b`\n"
    cards = parse_note(text, "x").cards
    assert [(c.front, c.back) for c in cards] == [("Pergunta 1?", "Resposta 1")]
    assert cards[0].line == 1 and cards[0].end == 1


def test_multiline_card_and_line_numbers():
    text = "---\nt: 1\n---\nIntro\n\nFrente linha 1\nlinha 2\n?\nVerso\n![[img.png]]\n\nfim\n"
    cards = parse_note(text, "x").cards
    assert len(cards) == 1
    assert cards[0].front == "Frente linha 1\nlinha 2"
    assert cards[0].back == "Verso\n![[img.png]]"
    assert cards[0].line == 6 and cards[0].end == 10


def test_cards_in_code_blocks_are_ignored():
    text = "```\na :: b\nfrente\n?\nverso\n```\n"
    assert parse_note(text, "x").cards == []


def test_card_id_ignores_whitespace_and_case():
    assert card_id("O que é  X?") == card_id("o que é x?")
    assert card_id("a") != card_id("b")


def test_mask_code_keeps_length():
    text = "a `b` c\n```\ncode\n```\nd\n"
    assert len(mask_code(text)) == len(text)


def test_strip_cards_tira_so_os_cards():
    body = "# T\n\nIntro\n\n- P? :: R\n\nFrente\n?\nVerso\n\n```\na :: b\n```\nfim\n"
    assert strip_cards(body) == "# T\n\nIntro\n\n\n\n```\na :: b\n```\nfim\n"
    assert strip_cards("sem cards\n") == "sem cards\n"
    texto, linhas = strip_cards_map(body)
    assert texto == strip_cards(body) and linhas == [0, 1, 2, 3, 5, 9, 10, 11, 12, 13]
