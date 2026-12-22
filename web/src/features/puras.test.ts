import { describe, expect, it } from "vitest";
import { destinoDoLogin } from "./auth/destino";
import { qs, lerFiltros } from "./cards/filtros";
import { destinoInvalido } from "./explorador/arrastar";
import { partesDaBusca } from "./grafo/estado";
import { separarTags } from "./notas/NovaNota";

describe("funções puras das telas", () => {
  it("busca do grafo: #tag e @categoria filtram, o resto destaca", () => {
    expect(partesDaBusca(" #mat fourier @calc x")).toEqual({ filtro: "#mat @calc", texto: "fourier x" });
    expect(partesDaBusca("# @")).toEqual({ filtro: "", texto: "# @" });
  });

  it("destino depois do login: só caminhos deste site", () => {
    expect(destinoDoLogin("?next=/arquivo/espectro.png")).toBe("/arquivo/espectro.png");
    expect(destinoDoLogin("?next=//evil.com")).toBe("/");
    expect(destinoDoLogin("?next=/%5Cevil.com")).toBe("/");
    expect(destinoDoLogin("?next=https://evil.com")).toBe("/");
    expect(destinoDoLogin("")).toBe("/");
  });

  it("tags da nova nota", () => {
    expect(separarTags("#mat, sinais  fisica/mec")).toEqual(["mat", "sinais", "fisica/mec"]);
  });

  it("filtros dos cards na URL", () => {
    const q = qs({ tag: ["a", "b"], cat: ["M/C"], nota: "", q: "x", estado: "" });
    expect(q).toBe("?tag=a&tag=b&cat=M%2FC&q=x");
    expect(lerFiltros(new URLSearchParams(q))).toEqual({ tag: ["a", "b"], cat: ["M/C"], nota: "", q: "x", estado: "" });
    expect(qs({})).toBe("");
  });

  it("arrastar: destino inválido", () => {
    expect(destinoInvalido("notas/A", "A/B")).toBe(true); // pasta dentro dela mesma
    expect(destinoInvalido("notas/X.md", "")).toBe(true); // já está na raiz
    expect(destinoInvalido("notas/A/X.md", "A")).toBe(true);
    expect(destinoInvalido("notas/X.md", "A")).toBe(false);
    expect(destinoInvalido(null, "A")).toBe(true);
  });
});
