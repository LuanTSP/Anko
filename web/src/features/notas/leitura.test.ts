import { describe, expect, it } from "vitest";
import { alternarTarefa, compararCelulas, contarTarefas, lerCelula, posicaoNoTexto, trocarCelula } from "./leitura";

describe("alternarTarefa", () => {
  const corpo = "# T\n\n- [ ] um\n  * [x] dois\n1. [ ] três\n> - [X] citada\ntexto [ ] solto";
  it("marca e desmarca só a linha pedida", () => {
    expect(alternarTarefa(corpo, 2, true)).toBe(corpo.replace("- [ ] um", "- [x] um"));
    expect(alternarTarefa(corpo, 3, false)).toBe(corpo.replace("* [x] dois", "* [ ] dois"));
    expect(alternarTarefa(corpo, 4, true)).toBe(corpo.replace("1. [ ] três", "1. [x] três"));
    expect(alternarTarefa(corpo, 5, false)).toBe(corpo.replace("> - [X] citada", "> - [ ] citada"));
  });
  it("recusa uma linha que não é tarefa ou não existe", () => {
    expect(alternarTarefa(corpo, 0, true)).toBeNull();
    expect(alternarTarefa(corpo, 6, true)).toBeNull();
    expect(alternarTarefa(corpo, 99, true)).toBeNull();
  });
  it("mantém o \\r de arquivos do Windows", () => {
    expect(alternarTarefa("- [ ] a\r\n- [ ] b\r\n", 1, true)).toBe("- [ ] a\r\n- [x] b\r\n");
  });
});

describe("contarTarefas", () => {
  it("conta feitas e total, fora dos blocos de código", () => {
    expect(contarTarefas("- [ ] a\n- [x] b\n```\n- [ ] não\n```\n  - [X] c\n~~~\n- [x] não\n~~~\n")).toEqual({ feitas: 2, total: 3 });
    expect(contarTarefas("sem tarefas")).toEqual({ feitas: 0, total: 0 });
  });
});

describe("células de tabela", () => {
  const corpo = "| a | b |\n|---|---|\n| 1 | x \\| y |\n| `p|q` |  |\nc | d";
  it("lê a célula pela coluna, respeitando \\| e código", () => {
    expect(lerCelula(corpo, 0, 1)).toBe("b");
    expect(lerCelula(corpo, 2, 1)).toBe("x \\| y");
    expect(lerCelula(corpo, 3, 0)).toBe("`p|q`");
    expect(lerCelula(corpo, 3, 1)).toBe("");
    expect(lerCelula(corpo, 4, 1)).toBe("d");
    expect(lerCelula(corpo, 2, 5)).toBeNull();
  });
  it("troca só o conteúdo da célula e escapa |", () => {
    expect(trocarCelula(corpo, 2, 0, "10")?.split("\n")[2]).toBe("| 10 | x \\| y |");
    expect(trocarCelula(corpo, 3, 1, "a|b")?.split("\n")[3]).toBe("| `p|q` | a\\|b |");
    expect(trocarCelula(corpo, 4, 0, "z")?.split("\n")[4]).toBe(" z | d");
    expect(trocarCelula("texto", 0, 0, "z")).toBeNull();
  });
});

describe("compararCelulas", () => {
  const ordenar = (xs: string[]) => [...xs].sort(compararCelulas);
  it("números como números, inclusive com vírgula decimal", () => {
    expect(ordenar(["10", "9", "1.234,5", "2,5", "-1"])).toEqual(["-1", "2,5", "9", "10", "1.234,5"]);
    expect(ordenar(["1.200", "10", "1.5"])).toEqual(["1.5", "10", "1.200"]); // 1.200 = mil e duzentos
  });
  it("texto pelo português (acentos), vazios no fim", () => {
    expect(ordenar(["Ébano", "", "abacate", "Zebra", "água"])).toEqual(["abacate", "água", "Ébano", "Zebra", ""]);
  });
});

describe("posicaoNoTexto", () => {
  const corpo = "# Título\n\nUm parágrafo com\nduas linhas e café.\n\nOutro com café.";
  it("acha a palavra no bloco, mesmo numa linha de baixo", () => {
    const r = posicaoNoTexto(corpo, 2, "café");
    expect(corpo.slice(r.de, r.ate)).toBe("café");
    expect(r.de).toBe(corpo.indexOf("café"));
  });
  it("palavra inteira: 'com' não casa dentro de outra palavra", () => {
    const r = posicaoNoTexto("comum e com", 0, "com");
    expect(r.de).toBe(8);
  });
  it("não passa do fim do bloco; sem palavra, o começo da linha", () => {
    expect(posicaoNoTexto(corpo, 2, "Outro")).toEqual({ de: corpo.indexOf("Um"), ate: corpo.indexOf("Um") });
    expect(posicaoNoTexto(corpo, 0)).toEqual({ de: 0, ate: 0 });
    expect(posicaoNoTexto(corpo, 99).de).toBe(corpo.lastIndexOf("\n") + 1);
  });
});
