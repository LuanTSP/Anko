import { describe, expect, it } from "vitest";
import { nomeDoArquivo } from "./imagens";

const agora = new Date(2026, 11, 22, 9, 5, 7);

describe("nomeDoArquivo", () => {
  it("mantém o nome de um arquivo arrastado", () => {
    expect(nomeDoArquivo({ name: "grafico final.png", type: "image/png" }, agora)).toBe("grafico final.png");
  });
  it("dá nome com data a uma imagem colada (image.png genérico)", () => {
    expect(nomeDoArquivo({ name: "image.png", type: "image/png" }, agora)).toBe("colado-20261222-090507.png");
  });
  it("sem nome, usa a extensão do tipo", () => {
    expect(nomeDoArquivo({ name: "", type: "image/jpeg" }, agora)).toMatch(/^colado-20261222-090507\.jpe?g$/);
  });
});
