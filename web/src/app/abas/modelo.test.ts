import { describe, expect, it } from "vitest";
import {
  abaDaAtividade,
  acharAba,
  atividadeDe,
  carregar,
  chave,
  comAbaMovida,
  comAtiva,
  comNovaAba,
  comUrlRenomeada,
  modoDe,
  semAba,
  type EstadoAbas,
} from "./modelo";

const vazio: EstadoAbas = { lista: [], ativa: null };

describe("abas", () => {
  it("modo e atividade pela URL", () => {
    expect(modoDe("/nota/C%C3%A1lculo")).toBe("nota");
    expect(modoDe("/cards")).toBe("cards");
    expect(modoDe("/")).toBe("inicio");
    expect(atividadeDe("tags")).toBe("nota");
    expect(atividadeDe("grafo")).toBe("grafo");
  });

  it("a âncora não distingue abas", () => {
    expect(chave("/nota/X#secao")).toBe(chave("/nota/X"));
    expect(chave("/cards?tag=a")).not.toBe(chave("/cards"));
    expect(chave("/nota/X?modo=editar")).toBe(chave("/nota/X")); // ler e editar: a mesma aba
  });

  it("nova aba entra ao lado da ativa e fechar ativa a vizinha", () => {
    let s = comNovaAba(vazio, "/", "Início", "inicio");
    s = comNovaAba(s, "/nota/A", "A", "nota");
    const a = s.ativa!;
    s = comAtiva(s, s.lista[0].id);
    s = comNovaAba(s, "/nota/B", "B", "nota");
    expect(s.lista.map((x) => x.titulo)).toEqual(["Início", "B", "A"]);
    s = semAba(s, s.ativa!);
    expect(s.ativa).toBe(a);
    expect(semAba(semAba(s, s.lista[0].id), s.lista[1].id)).toEqual({ lista: [], ativa: null });
  });

  it("achar aba e a mais recente da atividade", () => {
    let s = comNovaAba(vazio, "/cards", "Cards", "cards", 1);
    s = comNovaAba(s, "/cards?nota=A", "Revisar A", "cards", 5);
    s = comNovaAba(s, "/nota/A", "A", "nota", 9);
    expect(acharAba(s, "/nota/A#x")?.titulo).toBe("A");
    expect(abaDaAtividade(s, "cards")?.titulo).toBe("Revisar A");
    expect(abaDaAtividade(s, "grafo")).toBeNull();
  });

  it("mover e renomear", () => {
    let s = comNovaAba(vazio, "/nota/A", "A", "nota");
    s = comNovaAba(s, "/nota/B#sec", "B", "nota");
    s = comAbaMovida(s, s.ativa!, -1);
    expect(s.lista.map((x) => x.titulo)).toEqual(["B", "A"]);
    s = comUrlRenomeada(s, "/nota/B", "/nota/C", "C");
    expect(s.lista[0]).toMatchObject({ url: "/nota/C#sec", titulo: "C" });
  });

  it("carregar ignora estado inválido e URLs externas", () => {
    expect(carregar("{x")).toEqual(vazio);
    const s = carregar(JSON.stringify({ lista: [{ id: "1", url: "//mal.com" }, { id: "2", url: "/grafo", titulo: "G" }], ativa: "1" }));
    expect(s.lista.map((a) => a.id)).toEqual(["2"]);
    expect(s.ativa).toBe("2");
    expect(s.lista[0].modo).toBe("grafo");
  });
});
