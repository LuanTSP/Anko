import { describe, expect, it } from "vitest";
import { casaSequencia, casaTexto, normalizar, razao } from "./fuzzy";

// os mesmos casos de tests/test_organizar.py (a regra é a do servidor)
describe("busca aproximada (igual ao servidor)", () => {
  it("normaliza e mede como o rapidfuzz", () => {
    expect(normalizar(" @Álgebra Linear/ ")).toBe("algebra-linear");
    expect(razao("calculi", "calculo")).toBeCloseTo(85.71, 1);
  });

  it("categoria: segmentos em sequência, aproximados", () => {
    const cat = "Matemática/Cálculo";
    for (const d of ["calculi", "caclulo", "calc", "Calculo", "matematica/caclulo", "matmatica"]) expect(casaSequencia(cat, d), d).toBe(true);
    for (const d of ["fisica", "ca", "limites", "caclulo/matematica"]) expect(casaSequencia(cat, d), d).toBe(false);
    expect(casaSequencia("Álgebra Linear", "algebra-linear")).toBe(true);
  });

  it("tag: aproximada e pelas filhas", () => {
    const tem = (t: string) => ["mat/calculo", "estudo"].some((x) => casaSequencia(x, t));
    expect([tem("mat"), tem("calculi"), tem("mat/calclo"), tem("estdo"), tem("sinais")]).toEqual([true, true, true, true, false]);
  });

  it("texto: cada palavra aproximada, ou um trecho do meio", () => {
    const nome = "Transformada de Fourier";
    for (const d of ["fourier", "Fourir", "transfromada", "trans four", "urie", "TRANSFORMADA"]) expect(casaTexto(d, nome), d).toBe(true);
    for (const d of ["laplace", "fourier laplace", "xq", ""]) expect(casaTexto(d, nome), d).toBe(false);
    expect(casaTexto("calculo", "Cálculo diferencial")).toBe(true);
  });
});
