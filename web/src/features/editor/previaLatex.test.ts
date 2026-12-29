import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { sintaxeAnko } from "./markdown";
import { formulaNoCursor } from "./previaLatex";

/** Estado com o cursor onde está o "|" do texto. */
function noCursor(texto: string) {
  const pos = texto.indexOf("|");
  const doc = texto.slice(0, pos) + texto.slice(pos + 1);
  const state = EditorState.create({ doc, selection: { anchor: pos }, extensions: [markdown({ base: markdownLanguage, extensions: [sintaxeAnko] })] });
  ensureSyntaxTree(state, doc.length, 5000);
  return { state, doc, r: formulaNoCursor(state) };
}

describe("formulaNoCursor", () => {
  it("inline: o LaTeX sem os $, prévia no fim da linha", () => {
    const { doc, r } = noCursor("a $x^|2 + 1$ b\nseguinte");
    expect(r).toEqual({ tex: "x^2 + 1", bloco: false, pos: doc.indexOf("\n") });
  });
  it("encostado no $ de fora também vale", () => {
    expect(noCursor("a $x$| b").r?.tex).toBe("x");
    expect(noCursor("a |$x$ b").r?.tex).toBe("x");
  });
  it("$$ inline é bloco (centrado)", () => {
    expect(noCursor("a $$\\frac{1}|{2}$$ b").r).toMatchObject({ tex: "\\frac{1}{2}", bloco: true });
  });
  it("bloco de várias linhas: prévia depois do $$ de fechar", () => {
    const { doc, r } = noCursor("texto\n\n$$\n\\int_0^1 |x\\,dx\n$$\ndepois");
    expect(r).toEqual({ tex: "\\int_0^1 x\\,dx", bloco: true, pos: doc.lastIndexOf("$$") + 2 });
  });
  it("bloco ainda sem o $$ de fechar: mostra o que já tem", () => {
    expect(noCursor("$$\n\\alpha|").r?.tex).toBe("\\alpha");
  });
  it("dois R$ na mesma linha viram fórmula, como na leitura: a prévia avisa", () => {
    expect(noCursor("custa R$ 10| e R$ 20").r?.tex).toBe("10 e R");
  });
  it("fora de fórmula, ou fórmula vazia: nada", () => {
    expect(noCursor("texto | comum $x$").r).toBeNull();
    expect(noCursor("custa R\\$ 10| e R\\$ 20").r).toBeNull(); // \$ escapado é dinheiro
    expect(noCursor("$$\n|\n$$").r).toBeNull();
  });
});
