import { describe, expect, it } from "vitest";
import { montar, raio, urlGrafo, visaoDe, vizinhanca } from "./modelo";

describe("grafo/modelo", () => {
  it("visão vem da URL e volta para ela mantendo a busca", () => {
    expect(visaoDe(null)).toBe("notas");
    expect(visaoDe("categorias")).toBe("categorias");
    expect(visaoDe("xyz")).toBe("notas");
    expect(urlGrafo("notas", "")).toBe("/grafo");
    expect(urlGrafo("categorias", "#mat x")).toBe("/grafo?visao=categorias&q=%23mat+x");
  });

  it("marca links mútuos e conta o grau", () => {
    const { nodes, links } = montar(
      "notas",
      [
        { id: "a", tipo: "nota", rotulo: "A", grupo: 0 },
        { id: "b", tipo: "nota", rotulo: "B", grupo: 0 },
        { id: "c", tipo: "nota", rotulo: "C", grupo: 1 },
      ],
      [
        { origem: "a", destino: "b" },
        { origem: "b", destino: "a" },
        { origem: "a", destino: "c" },
      ],
    );
    expect(links.map((l) => l.mutua)).toEqual([true, true, false]);
    expect(nodes.find((n) => n.id === "a")!.grau).toBe(3);
    expect(nodes.find((n) => n.id === "a")!.r).toBeGreaterThan(nodes.find((n) => n.id === "c")!.r);
  });

  it("categorias: conta as notas com as subcategorias e cresce com elas", () => {
    const { nodes } = montar(
      "categorias",
      [
        { id: "cat:F", tipo: "categoria", rotulo: "F", grupo: 0, categoria: "F" },
        { id: "cat:F/O", tipo: "categoria", rotulo: "O", grupo: 0, categoria: "F/O" },
        { id: "n1", tipo: "nota", rotulo: "1", grupo: 0, categoria: "F/O" },
        { id: "n2", tipo: "nota", rotulo: "2", grupo: 0, categoria: "F" },
      ],
      [{ origem: "cat:F/O", destino: "cat:F", tipo: "subcategoria" }],
    );
    const f = nodes.find((n) => n.id === "cat:F")!;
    const o = nodes.find((n) => n.id === "cat:F/O")!;
    expect([f.notas, f.nivel, o.notas, o.nivel]).toEqual([2, 1, 1, 2]);
    expect(f.r).toBeGreaterThan(o.r);
    expect(nodes.find((n) => n.id === "n1")!.r).toBe(raio({ tipo: "nota", grau: 9, nivel: 0, notas: 0 }, "categorias"));
  });

  it("vizinhança ignora a direção", () => {
    const v = vizinhanca([{ source: "a", target: "b", tipo: "link", mutua: false }]);
    expect([...v.get("b")!]).toEqual(["a"]);
  });
});
