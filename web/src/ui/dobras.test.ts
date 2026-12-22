import { describe, expect, it } from "vitest";
import { comConteudo, visiveis } from "./dobras";

// # A · p · ## B · p · ### C · p · ## D · p · # E
const niveis = [1, null, 2, null, 3, null, 2, null, 1];

describe("visiveis", () => {
  it("tudo aberto", () => {
    expect(visiveis(niveis, new Set())).toEqual(Array(9).fill(true));
  });
  it("recolher ## B esconde até o próximo ## (com o ### dentro)", () => {
    expect(visiveis(niveis, new Set([2]))).toEqual([true, true, true, false, false, false, true, true, true]);
  });
  it("recolher # A esconde até o próximo #", () => {
    expect(visiveis(niveis, new Set([0]))).toEqual([true, false, false, false, false, false, false, false, true]);
  });
  it("### C recolhido continua recolhido ao abrir ## B", () => {
    expect(visiveis(niveis, new Set([4]))).toEqual([true, true, true, true, true, false, true, true, true]);
  });
});

describe("comConteudo", () => {
  it("título sem nada até o próximo do mesmo nível não ganha seta", () => {
    expect([...comConteudo([1, 1, null, 2, 2])]).toEqual([1]);
    expect([...comConteudo(niveis)]).toEqual([0, 2, 4, 6]);
  });
});
