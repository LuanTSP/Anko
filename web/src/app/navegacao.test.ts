import { beforeEach, describe, expect, it } from "vitest";
import { useAbas } from "./abas/store";
import {
  abrirAtividade,
  abrirDoExplorador,
  abrirEmAba,
  abrirNaAtividade,
  fecharAba,
  fecharUrls,
  iniciarAbas,
  registrarNavegador,
  renomearUrl,
  sincronizarAbaAtiva,
} from "./navegacao";

// navegador falso: troca a URL do jsdom e sincroniza a aba ativa, como o Shell faz
function ir(url: string) {
  window.history.pushState(null, "", url);
  sincronizarAbaAtiva();
}
registrarNavegador((url) => ir(url));

const titulos = () => useAbas.getState().lista.map((a) => a.url);
const ativa = () => useAbas.getState().lista.find((a) => a.id === useAbas.getState().ativa)?.url;

beforeEach(() => {
  useAbas.setState({ lista: [], ativa: null });
  ir("/");
});

describe("navegação com abas", () => {
  it("o explorador reaproveita a aba Início e depois abre outras", () => {
    abrirDoExplorador("/nota/A", "A");
    expect(titulos()).toEqual(["/nota/A"]);
    abrirDoExplorador("/nota/B", "B");
    abrirDoExplorador("/nota/A", "A");
    expect(titulos()).toEqual(["/nota/A", "/nota/B"]);
    expect(ativa()).toBe("/nota/A");
    expect(window.location.pathname).toBe("/nota/A");
  });

  it("atividade: usa a aba dela ou cria; na própria atividade não abre outra", () => {
    abrirAtividade("grafo");
    expect(ativa()).toBe("/grafo");
    abrirEmAba("/nota/A", "A");
    abrirAtividade("grafo");
    expect(titulos()).toEqual(["/", "/grafo", "/nota/A"]);
    expect(ativa()).toBe("/grafo");
  });

  it("link de atividade troca a URL da aba dela", () => {
    abrirAtividade("cards");
    abrirEmAba("/nota/A", "A");
    abrirNaAtividade("/cards?nota=A", "cards");
    expect(ativa()).toBe("/cards?nota=A");
    expect(titulos().filter((u) => u.startsWith("/cards"))).toEqual(["/cards?nota=A"]);
  });

  it("fechar a última aba volta ao Início; renomear e apagar acompanham", () => {
    abrirDoExplorador("/nota/A", "A");
    renomearUrl("/nota/A", "/nota/A2", "A2");
    expect(ativa()).toBe("/nota/A2");
    expect(window.location.pathname).toBe("/nota/A2");
    fecharUrls(["/nota/A2"]);
    expect(titulos()).toEqual(["/"]);
    fecharAba(useAbas.getState().ativa!);
    expect(titulos()).toEqual(["/"]);
  });

  it("/login nunca vira aba (senão o / reabriria o login em ciclo)", () => {
    abrirDoExplorador("/nota/A", "A");
    window.history.pushState(null, "", "/login?next=//x");
    sincronizarAbaAtiva();
    expect(iniciarAbas("navigate")).toBeNull();
    expect(titulos()).toEqual(["/nota/A"]);
    window.history.pushState(null, "", "/");
    expect(iniciarAbas("navigate")).toBe("/nota/A");
  });
});
