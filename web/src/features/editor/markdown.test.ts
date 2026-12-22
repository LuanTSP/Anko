import { GFM, parser } from "@lezer/markdown";
import { describe, expect, it } from "vitest";
import { sintaxeAnko } from "./markdown";

const p = parser.configure([GFM, sintaxeAnko]);

/** Nós com nome e o texto de cada um. */
function nos(texto: string, nomes: string[]): [string, string][] {
  const out: [string, string][] = [];
  p.parse(texto).iterate({
    enter: (n) => {
      if (nomes.includes(n.name)) out.push([n.name, texto.slice(n.from, n.to)]);
    },
  });
  return out;
}

describe("sintaxe do Anko no editor", () => {
  it("[[wikilink]] e ![[embed]]", () => {
    expect(nos("ver [[Cálculo|c]] e ![[foto.png]] e [link](x)", ["WikiLink", "Link"])).toEqual([
      ["WikiLink", "[[Cálculo|c]]"],
      ["WikiLink", "![[foto.png]]"],
      ["Link", "[link](x)"],
    ]);
    expect(nos("[[aberto sem fim", ["WikiLink"])).toEqual([]);
  });

  it("$inline$, $$inline$$ e sem itálico dentro da fórmula", () => {
    expect(nos("a $x_1 + y_2$ b $$z$$ c", ["InlineMath", "Emphasis"])).toEqual([
      ["InlineMath", "$x_1 + y_2$"],
      ["InlineMath", "$$z$$"],
    ]);
    expect(nos("custa \\$5 e $3", ["InlineMath"])).toEqual([]);
  });

  it("$$ em bloco, numa linha ou em várias", () => {
    expect(nos("antes\n\n$$\n\\int f\n$$\ndepois", ["BlockMath"])).toEqual([["BlockMath", "$$\n\\int f\n$$"]]);
    expect(nos("$$a^2$$\n", ["BlockMath"])).toEqual([["BlockMath", "$$a^2$$"]]);
  });

  it("#tag só no começo de palavra; título com espaço não é tag", () => {
    expect(nos("# Título\ntexto #mat/calculo e a#b e #123 e (#x)", ["Hashtag", "ATXHeading1"])).toEqual([
      ["ATXHeading1", "# Título"],
      ["Hashtag", "#mat/calculo"],
      ["Hashtag", "#x"],
    ]);
  });
});
