// Estado do explorador: o filtro (#tag @categoria texto) e as pastas abertas. As pastas começam
// fechadas; as abertas ficam no sessionStorage (só nesta sessão do navegador).
import { create } from "zustand";
import { mostrarPainel } from "../../app/layout/paineis";

const CHAVE_PASTAS = "anko:pastas-abertas";

function lerPastas(): string[] {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(CHAVE_PASTAS) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

interface EstadoExplorador {
  filtro: string;
  abertas: string[];
  definirFiltro: (f: string) => void;
  definirAberta: (pasta: string, aberta: boolean) => void;
  /** Abre a pasta e as de cima (para um resultado novo aparecer). */
  abrirCaminho: (pasta: string) => void;
}

export const useExplorador = create<EstadoExplorador>((set) => ({
  filtro: "",
  abertas: lerPastas(),
  definirFiltro: (filtro) => set({ filtro }),
  definirAberta: (pasta, aberta) =>
    set((s) => {
      const tem = s.abertas.includes(pasta);
      if (tem === aberta) return s;
      return { abertas: aberta ? [...s.abertas, pasta] : s.abertas.filter((p) => p !== pasta) };
    }),
  abrirCaminho: (pasta) =>
    set((s) => {
      const partes = pasta.split("/").filter(Boolean);
      const novas = partes.map((_, i) => partes.slice(0, i + 1).join("/")).filter((p) => !s.abertas.includes(p));
      return novas.length ? { abertas: [...s.abertas, ...novas] } : s;
    }),
}));

useExplorador.subscribe((s, antes) => {
  if (s.abertas === antes.abertas) return;
  try {
    window.sessionStorage.setItem(CHAVE_PASTAS, JSON.stringify(s.abertas));
  } catch {
    /* sem armazenamento */
  }
});

/** Filtra o explorador (ex.: clicar numa tag) e o deixa visível com o foco na busca. */
export function filtrarExplorador(texto: string): void {
  useExplorador.getState().definirFiltro(texto);
  mostrarPainel("esq");
  window.setTimeout(() => document.getElementById("filtro")?.focus(), 0);
}
