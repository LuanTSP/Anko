import { describe, expect, it } from "vitest";
import * as c from "./comandos";

/** "a|b" -> cursor; "a[b]c" -> seleção. */
function t(s: string): c.Trecho {
  if (s.includes("[")) {
    const de = s.indexOf("[");
    const ate = s.indexOf("]") - 1;
    return { doc: s.replace("[", "").replace("]", ""), de, ate };
  }
  const de = s.indexOf("|");
  return { doc: s.replace("|", ""), de, ate: de };
}
function mostra(r: c.Trecho): string {
  if (r.de === r.ate) return r.doc.slice(0, r.de) + "|" + r.doc.slice(r.de);
  return r.doc.slice(0, r.de) + "[" + r.doc.slice(r.de, r.ate) + "]" + r.doc.slice(r.ate);
}

describe("envolver", () => {
  it("negrito na seleção e desfaz", () => {
    expect(mostra(c.envolver(t("um [dois] três"), "**"))).toBe("um **[dois]** três");
    expect(mostra(c.envolver(t("um **[dois]** três"), "**"))).toBe("um [dois] três");
    expect(mostra(c.envolver(t("um [**dois**] três"), "**"))).toBe("um [dois] três");
  });
  it("cursor numa palavra envolve a palavra; fora de palavra insere as marcas", () => {
    expect(mostra(c.envolver(t("um do|is"), "**"))).toBe("um **[dois]**");
    expect(mostra(c.envolver(t("um |"), "*"))).toBe("um *|*");
  });
  it("itálico não confunde com negrito", () => {
    expect(mostra(c.envolver(t("**[x]**"), "*"))).toBe("***[x]***");
    expect(mostra(c.envolver(t("***[x]***"), "*"))).toBe("**[x]**");
  });
});

describe("prefixar", () => {
  it("título troca o nível e repetir desfaz", () => {
    expect(mostra(c.prefixar(t("Tít|ulo"), "h2"))).toBe("## Tít|ulo");
    expect(mostra(c.prefixar(t("## Tít|ulo"), "h1"))).toBe("# Tít|ulo");
    expect(mostra(c.prefixar(t("# Tít|ulo"), "h1"))).toBe("Tít|ulo");
    expect(mostra(c.prefixar(t("### Tít|ulo"), "normal"))).toBe("Tít|ulo");
    expect(mostra(c.prefixar(t("Tít|ulo"), "h6"))).toBe("###### Tít|ulo");
    expect(mostra(c.prefixar(t("###### Tít|ulo"), "h4"))).toBe("#### Tít|ulo");
    expect(mostra(c.prefixar(t("#### Tít|ulo"), "h4"))).toBe("Tít|ulo");
  });
  it("lista numerada conta as linhas e pula as vazias", () => {
    expect(mostra(c.prefixar(t("[a\nb\n\nc]"), "numerada"))).toBe("[1. a\n2. b\n\n3. c]");
  });
  it("tarefa troca a lista; lista em todas desfaz", () => {
    expect(c.prefixar(t("[- a\n- b]"), "tarefa").doc).toBe("- [ ] a\n- [ ] b");
    expect(c.prefixar(t("[- a\n- b]"), "lista").doc).toBe("a\nb");
  });
  it("citação se soma à lista", () => {
    expect(c.prefixar(t("- it|em"), "citacao").doc).toBe("> - item");
    expect(c.prefixar(t("> - it|em"), "citacao").doc).toBe("- item");
  });
  it("cursor no começo não fica antes da marca", () => {
    expect(mostra(c.prefixar(t("|texto"), "lista"))).toBe("- |texto");
    expect(mostra(c.prefixar(t("- |texto"), "lista"))).toBe("|texto");
  });
});

describe("blocos e links", () => {
  it("bloco ganha linhas em branco em volta", () => {
    expect(mostra(c.formulaBloco(t("antes|depois")))).toBe("antes\n\n$$\n|\n$$\n\ndepois");
    expect(mostra(c.linhaHorizontal(t("a\n\n|")))).toBe("a\n\n---|\n");
  });
  it("tabela 3×3 com a primeira célula selecionada", () => {
    const r = c.tabela(t("|"));
    expect(r.doc.split("\n")).toHaveLength(4);
    expect(r.doc.slice(r.de, r.ate)).toBe("Coluna 1");
  });
  it("link para nota", () => {
    expect(mostra(c.linkNota(t("ver |")))).toBe("ver [[|]]");
    expect(mostra(c.linkNota(t("ver [isto]"), "Cálculo"))).toBe("ver [[Cálculo|isto]]|");
    expect(mostra(c.linkExterno(t("|"), "https://x.y"))).toBe("[|](https://x.y)");
    expect(mostra(c.linkExterno(t("[site]"), "https://x.y"))).toBe("[site](https://x.y)|");
  });
  it("linkEm acha o destino sob o cursor", () => {
    expect(c.linkEm("a [[Nota#Seção|texto]] b", 5)).toBe("Nota");
    expect(c.linkEm("a [[Nota]] b", 11)).toBeNull();
  });
});

describe("tabelas", () => {
  const tb = "x\n\n|a|bb|\n|-|-|\n|ccc|d|\n\ny";
  it("formatar alinha as colunas", () => {
    expect(c.formatarTabela({ doc: tb, de: 0, ate: 0 }).doc).toBe(tb); // fora da tabela: nada
    const r = c.formatarTabela({ doc: tb, de: 5, ate: 5 });
    expect(r.doc).toBe("x\n\n| a   | bb  |\n| --- | --- |\n| ccc | d   |\n\ny");
  });
  it("linha nova no cabeçalho entra depois do separador", () => {
    const r = c.adicionarLinha({ doc: tb, de: 5, ate: 5 });
    expect(r.doc.split("\n").slice(2, 6)).toEqual(["| a   | bb  |", "| --- | --- |", "|     |     |", "| ccc | d   |"]);
  });
  it("coluna nova à direita da célula do cursor", () => {
    const r = c.adicionarColuna({ doc: tb, de: 4, ate: 4 }); // na célula "a"
    expect(r.doc.split("\n")[2]).toBe("| a   | Coluna 3 | bb  |");
    expect(r.doc.split("\n")[3]).toBe("| --- | -------- | --- |");
  });
});
