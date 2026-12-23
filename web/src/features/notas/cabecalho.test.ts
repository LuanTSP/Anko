import { describe, expect, it } from "vitest";
import { sugestoes } from "../editor/EtiquetasTags";
import { dataDoYaml } from "./CabecalhoNota";

describe("cabeçalho da nota", () => {
  it("data do YAML em pt-BR", () => {
    expect(dataDoYaml("2026-12-01")).toBe("01/12/2026");
    expect(dataDoYaml("2026-12-01T09:05:00")).toBe("01/12/2026 09:05");
    expect(dataDoYaml("ontem")).toBe("ontem");
  });

  it("sugestões de tag: começo primeiro, depois aproximadas, sem as que a nota já tem", () => {
    const todas = ["giovanna", "mat", "mat/calculo", "matematica", "estudo"];
    expect(sugestoes("mat", todas, [])).toEqual(["mat", "mat/calculo", "matematica"]);
    expect(sugestoes("#Mat", todas, ["mat"])).toEqual(["mat/calculo", "matematica"]);
    expect(sugestoes("giovan", todas, [])).toEqual(["giovanna"]);
    expect(sugestoes("estdo", todas, [])).toEqual(["estudo"]); // aproximada
    expect(sugestoes("  ", todas, [])).toEqual([]);
  });
});
