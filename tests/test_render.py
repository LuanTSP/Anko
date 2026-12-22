from anko.core.render import Renderer, heading_slug


def test_heading_slug():
    assert heading_slug("Série de Taylor") == "série-de-taylor"
    assert heading_slug("  O que é? (parte 2)  ") == "o-que-é-parte-2"
    assert heading_slug("!!!") == "secao"


def test_outline_ids_unique_and_ordered():
    html, outline = Renderer().render_note("# Cálculo\n\n## Derivada\n\n### Regra da cadeia\n\n## Derivada\n")
    assert outline == [
        (1, "Cálculo", "cálculo"),
        (2, "Derivada", "derivada"),
        (3, "Regra da cadeia", "regra-da-cadeia"),
        (2, "Derivada", "derivada-2"),
    ]
    assert '<h1 id="cálculo">' in html and '<h2 id="derivada-2">' in html


def test_outline_uses_plain_text_of_inline_markup():
    _, outline = Renderer().render_note("## A *integral* de `f` e $x^2$\n")
    assert outline[0][1].startswith("A integral de f e")


def test_section_links():
    resolve = {"Fourier": "Fourier"}.get
    html = Renderer().render("[[#Série de Taylor]] e [[Fourier#Série de Taylor|taylor]] e [[Fantasma#X]]", resolve)
    assert 'class="wikilink secao" href="#s%C3%A9rie-de-taylor"' in html
    assert 'href="/nota/Fourier#s%C3%A9rie-de-taylor"' in html and ">taylor</a>" in html
    assert "quebrado" in html


def test_hashtag_vira_link_de_tag():
    html = Renderer().render("texto #mat/calculo")
    assert 'class="tag"' in html and 'data-tag="mat/calculo"' in html and "hx-" not in html


def test_imagem_online_sem_referrer_e_local_por_arquivo():
    html = Renderer().render("![a](https://exemplo.com/x.png) ![b](foto.png)")
    assert 'src="https://exemplo.com/x.png"' in html and 'referrerpolicy="no-referrer"' in html
    assert 'src="/arquivo/foto.png"' in html and html.count("referrerpolicy") == 1
