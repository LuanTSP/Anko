import { describe, expect, it } from "vitest";
import { buscaVazia, casa, ehAnel, ilhas, lerBusca, montar, raio, urlGrafo, visaoDe, vizinhanca } from "./modelo";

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

describe("grafo/busca e ilhas", () => {
  const no = (rotulo: string, categoria = "", tags: string[] = []) => ({ rotulo, categoria, tags });

  it("lê #tag, @categoria e texto", () => {
    expect(lerBusca(" #Mat fourier @Física/ondas x")).toEqual({ tags: ["Mat"], categorias: ["Física/ondas"], texto: "fourier x" });
    expect(buscaVazia(lerBusca("  "))).toBe(true);
  });

  it("tudo precisa casar; tag e categoria valem para as filhas; tudo aproximado", () => {
    const som = no("Som grave", "Física/Ondas", ["fis/acustica"]);
    expect(casa(som, lerBusca("som"))).toBe(true);
    expect(casa(som, lerBusca("#fis"))).toBe(true);
    expect(casa(som, lerBusca("#fi"))).toBe(false); // 2 letras: só igual
    expect(casa(som, lerBusca("#acustca"))).toBe(true); // aproximado
    expect(casa(som, lerBusca("grav"))).toBe(true);
    expect(casa(som, lerBusca("gzxe"))).toBe(false); // longe demais ("grvae" ainda casa: 80 de semelhança)
    expect(casa(som, lerBusca("@fisca"))).toBe(true); // categoria aproximada
    expect(casa(som, lerBusca("@fis"))).toBe(true); // pelo começo, sem acento
    expect(casa(som, lerBusca("@ondas"))).toBe(true);
    expect(casa(som, lerBusca("@fis/ond grave"))).toBe(true);
    expect(casa(som, lerBusca("@quimica"))).toBe(false);
    expect(casa(som, lerBusca("#fis luz"))).toBe(false);
    expect(casa(no("Raiz"), lerBusca("@raiz"))).toBe(false); // sem categoria
    expect(casa(no("Mecânica Quântica", "Física/Mecânica Quântica"), lerBusca("@mecanica-quantica"))).toBe(true);
  });

  it("ilhas do maior para o menor, soltas juntas no fim", () => {
    const { nodes, links } = montar(
      "notas",
      [
        { id: "a", tipo: "nota", rotulo: "A", grupo: 0 },
        { id: "b", tipo: "nota", rotulo: "B", grupo: 0 },
        { id: "c", tipo: "nota", rotulo: "C", grupo: 0 },
        { id: "d", tipo: "nota", rotulo: "D", grupo: 1 },
        { id: "e", tipo: "nota", rotulo: "E", grupo: 1 },
        { id: "s1", tipo: "nota", rotulo: "S1", grupo: 2 },
        { id: "s2", tipo: "nota", rotulo: "S2", grupo: 3 },
      ],
      [
        { origem: "a", destino: "b" },
        { origem: "c", destino: "b" },
        { origem: "d", destino: "e" },
      ],
    );
    const r = ilhas(nodes, links);
    expect(r.map((i) => [i.rotulo, i.notas, i.soltas])).toEqual([
      ["B", 3, false], // a mais ligada dá o nome
      ["D", 2, false],
      ["Notas soltas", 2, true],
    ]);
  });

  it("na visão por categorias a ilha leva o nome da categoria de cima", () => {
    const { nodes, links } = montar(
      "categorias",
      [
        { id: "cat:F", tipo: "categoria", rotulo: "F", grupo: 0, categoria: "F" },
        { id: "cat:F/O", tipo: "categoria", rotulo: "O", grupo: 0, categoria: "F/O" },
        { id: "cat:Q", tipo: "categoria", rotulo: "Q", grupo: 1, categoria: "Q" },
        { id: "n1", tipo: "nota", rotulo: "1", grupo: 0, categoria: "F/O" },
      ],
      [
        { origem: "cat:F/O", destino: "cat:F", tipo: "subcategoria" },
        { origem: "n1", destino: "cat:F/O", tipo: "contem" },
      ],
    );
    expect(ilhas(nodes, links).map((i) => [i.rotulo, i.notas])).toEqual([["F", 1], ["Q", 0]]);
  });
});

describe("grafo/visão por tags", () => {
  const dados = montar(
    "tags",
    [
      { id: "tag:mat", tipo: "tag", rotulo: "#mat", grupo: 0 },
      { id: "tag:mat/calculo", tipo: "tag", rotulo: "#mat/calculo", grupo: 0 },
      { id: "a", tipo: "nota", rotulo: "Álgebra", grupo: 0, tags: ["mat"] },
      { id: "b", tipo: "nota", rotulo: "Cálculo", grupo: 0, tags: ["mat", "mat/calculo"] },
      { id: "c", tipo: "nota", rotulo: "Isolada", grupo: 1, tags: [] },
    ],
    [
      { origem: "a", destino: "tag:mat", tipo: "marcada" },
      { origem: "b", destino: "tag:mat", tipo: "marcada" },
      { origem: "b", destino: "tag:mat/calculo", tipo: "marcada" },
    ],
  );
  const no = (id: string) => dados.nodes.find((n) => n.id === id)!;

  it("tag é anel e conta as notas marcadas", () => {
    expect(visaoDe("tags")).toBe("tags");
    expect([ehAnel(no("tag:mat")), no("tag:mat").notas, no("tag:mat/calculo").notas]).toEqual([true, 2, 1]);
    expect(no("tag:mat").r).toBeGreaterThan(no("tag:mat/calculo").r);
    expect(no("a").r).toBe(3); // nota: ponto pequeno
  });

  it("busca #tag destaca o nó da tag (fuzzy), @categoria nunca", () => {
    expect(casa(no("tag:mat/calculo"), lerBusca("#calc"))).toBe(true);
    expect(casa(no("tag:mat"), lerBusca("#mat"))).toBe(true);
    expect(casa(no("tag:mat"), lerBusca("@mat"))).toBe(false);
    expect(casa(no("tag:mat/calculo"), lerBusca("calculo"))).toBe(true); // pelo nome
  });

  it("ilha leva o nome da tag com mais notas", () => {
    expect(ilhas(dados.nodes, dados.links).map((i) => [i.rotulo, i.notas, i.principal])).toEqual([
      ["#mat", 2, "tag"],
      ["Notas soltas", 1, "nota"],
    ]);
  });
});
