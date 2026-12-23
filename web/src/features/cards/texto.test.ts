import { describe, expect, it } from "vitest";
import { acharCards, acrescentarCard, apagarCard, chaveFrente, formatarCard, inserirImagens, tirarImagem, trocarCard } from "./texto";

describe("acharCards (mesmos casos do tests/test_parser.py)", () => {
  it("uma linha: lista sim, dataview, sem espaço e código não", () => {
    const cards = acharCards("- Pergunta 1? :: Resposta 1\ncampo:: valor dataview\nsem::espaço\n`a :: b`\n");
    expect(cards).toEqual([{ frente: "Pergunta 1?", verso: "Resposta 1", de: 0, ate: 0 }]);
  });
  it("multilinha com as linhas", () => {
    const cards = acharCards("Intro\n\nFrente linha 1\nlinha 2\n?\nVerso\n![[img.png]]\n\nfim\n");
    expect(cards).toEqual([{ frente: "Frente linha 1\nlinha 2", verso: "Verso\n![[img.png]]", de: 2, ate: 6 }]);
  });
  it("ignora cards em blocos de código", () => {
    expect(acharCards("```\na :: b\nfrente\n?\nverso\n```\n")).toEqual([]);
  });
  it("título com :: não é card; card no fim sem linha em branco é", () => {
    expect(acharCards("# a :: b\nfim? :: sim")).toEqual([{ frente: "fim?", verso: "sim", de: 1, ate: 1 }]);
  });
});

describe("formatarCard", () => {
  it("uma linha quando dá, senão o bloco com ?", () => {
    expect(formatarCard(" P? ", " R ")).toBe("P? :: R");
    expect(formatarCard("P?", "linha 1\n\nlinha 2")).toBe("P?\n?\nlinha 1\nlinha 2");
    expect(formatarCard("a :: b", "c")).toBe("a :: b\n?\nc");
  });
});

describe("acrescentar, trocar e apagar", () => {
  it("acrescenta no fim com uma linha em branco", () => {
    expect(acrescentarCard("# T\n\ntexto\n\n", "P?", "R")).toBe("# T\n\ntexto\n\nP? :: R\n");
    expect(acrescentarCard("", "P?", "R")).toBe("P? :: R\n");
    const t = acrescentarCard(acrescentarCard("x", "A?", "a"), "B?", "b1\nb2");
    expect(acharCards(t).map((c) => [c.frente, c.verso])).toEqual([
      ["A?", "a"],
      ["B?", "b1\nb2"],
    ]);
  });
  it("troca no lugar, mantendo o prefixo de lista", () => {
    const t = "intro\n- A? :: a\nfim";
    const [c] = acharCards(t);
    expect(trocarCard(t, c, "A2?", "a2")).toBe("intro\n- A2? :: a2\nfim");
  });
  it("trocar para bloco separa das linhas vizinhas", () => {
    const t = "intro\nA? :: a\nfim";
    const novo = trocarCard(t, acharCards(t)[0], "A?", "l1\nl2");
    expect(novo).toBe("intro\n\nA?\n?\nl1\nl2\n\nfim");
    expect(acharCards(novo).map((c) => c.verso)).toEqual(["l1\nl2"]);
  });
  it("apaga sem deixar linhas em branco dobradas", () => {
    const t = "intro\n\nA? :: a\n\nB\n?\nb\n\nfim\n";
    const [a, b] = acharCards(t);
    expect(apagarCard(t, a)).toBe("intro\n\nB\n?\nb\n\nfim\n");
    expect(apagarCard(t, b)).toBe("intro\n\nA? :: a\n\nfim\n");
    const fim = "texto\n\nA? :: a";
    expect(apagarCard(fim, acharCards(fim)[0])).toBe("texto");
  });
  it("chaveFrente normaliza como o card_id", () => {
    expect(chaveFrente(" O que é  X? ")).toBe(chaveFrente("o que é x?"));
  });
});

describe("imagens no card", () => {
  it("insere no cursor com espaços quando encosta em texto", () => {
    expect(inserirImagens("Qual é?", 7, 7, ["a.png"])).toEqual({ valor: "Qual é? ![[a.png]]", cursor: 18 });
    expect(inserirImagens("ab", 1, 1, ["x.png", "y.png"]).valor).toBe("a ![[x.png]] ![[y.png]] b");
    expect(inserirImagens("", 0, 0, ["a.png"]).valor).toBe("![[a.png]]");
  });
  it("tira a imagem do texto", () => {
    expect(tirarImagem("Qual é? ![[a.png]]", "a.png")).toBe("Qual é?");
    expect(tirarImagem("![[a b.png|200]] resto", "a b.png")).toBe("resto");
  });
  it("card com imagem continua de uma linha", () => {
    const t = acrescentarCard("", "Que órgão é este? ![[c.png]]", "Coração");
    expect(t).toBe("Que órgão é este? ![[c.png]] :: Coração\n");
    expect(acharCards(t)[0].frente).toBe("Que órgão é este? ![[c.png]]");
  });
});
