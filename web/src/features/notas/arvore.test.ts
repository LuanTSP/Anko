import { describe, expect, it } from "vitest";
import { arvore, type No } from "./arvore";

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
  it("ignora #### e abaixo", () => {
    expect(forma(arvore([t(2, "a"), t(4, "x"), t(3, "b")]))).toEqual([["a", ["b"]]]);
  });
});
