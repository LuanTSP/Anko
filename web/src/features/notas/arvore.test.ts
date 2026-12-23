import { describe, expect, it } from "vitest";
import { arvore, chaveDe, indiceAtual, marcado, titulosDoTexto, type No } from "./arvore";

const t = (nivel: number, id: string) => ({ id, texto: id, nivel });
const forma = (nos: No[]): unknown => nos.map((n) => (n.filhos.length ? [n.id, forma(n.filhos)] : n.id));

describe("arvore", () => {
  it("aninha por nível", () => {
    expect(forma(arvore([t(1, "a"), t(2, "b"), t(3, "c"), t(2, "d"), t(1, "e")]))).toEqual([["a", [["b", ["c"]], "d"]], "e"]);
  });
  it("pula nível sem quebrar (### direto sob #) e começa em ## sem #", () => {
    expect(forma(arvore([t(1, "a"), t(3, "b")]))).toEqual([["a", ["b"]]]);
    expect(forma(arvore([t(2, "a"), t(3, "b"), t(2, "c")]))).toEqual([["a", ["b"]], "c"]);
  });
  it("vai até ######; ####### não é título", () => {
    expect(forma(arvore([t(2, "a"), t(4, "b"), t(6, "c"), t(3, "d")]))).toEqual([["a", [["b", ["c"]], "d"]]]);
  });
});

describe("titulosDoTexto", () => {
  const forma = (doc: string) => titulosDoTexto(doc).map((t) => [t.nivel, t.texto, t.linha]);
  it("de # a ###### com a linha; ignora ####### e #tag", () => {
    expect(forma("# Um\ntexto #tag\n## Dois ##\n#### Quatro\n### **Três** e [[Nota|link]]\n###### Seis\n####### Sete")).toEqual([
      [1, "Um", 1],
      [2, "Dois", 3],
      [4, "Quatro", 4],
      [3, "Três e link", 5],
      [6, "Seis", 6],
    ]);
  });
  it("fora de código e de fórmula", () => {
    expect(forma("```\n# não\n```\n$$\n# não\n$$\n## sim")).toEqual([[2, "sim", 7]]);
  });
  it("sublinhados", () => {
    expect(forma("Título\n===\n\nSub\n---\n\n- item\n---")).toEqual([
      [1, "Título", 1],
      [2, "Sub", 4],
    ]);
  });
});

describe("indiceAtual", () => {
  it("o último que passou do limite; escondidos não contam; nenhum passou = o primeiro", () => {
    expect(indiceAtual([0, 50, 300], 100)).toBe(1);
    expect(indiceAtual([0, null, 300], 400)).toBe(2);
    expect(indiceAtual([200, 300], 100)).toBe(0);
    expect(indiceAtual([null, 200], 100)).toBe(1);
    expect(indiceAtual([], 100)).toBe(-1);
  });
});

describe("marcado", () => {
  const nos = arvore([t(1, "a"), t(2, "b"), t(3, "c"), t(2, "d")]);
  it("o próprio título quando está à mostra", () => {
    expect(marcado(nos, "c", () => false)).toBe("c");
  });
  it("o ramo recolhido mais de fora que esconde o atual", () => {
    expect(marcado(nos, "c", (k) => k === "a/b")).toBe("b");
    expect(marcado(nos, "c", (k) => k === "a" || k === "a/b")).toBe("a");
    expect(marcado(nos, "d", (k) => k === "a/b")).toBe("d");
  });
  it("chave é o caminho dos textos", () => {
    expect(chaveDe("", nos[0])).toBe("a");
    expect(chaveDe("a/b", nos[0].filhos[0].filhos[0])).toBe("a/b/c");
  });
});
