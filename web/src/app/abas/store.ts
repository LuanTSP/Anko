// Store das abas (zustand), persistida em localStorage "anko:abas" no formato {lista, ativa}.
// As regras ficam em modelo.ts; a navegação (trocar a URL junto) fica em app/navegacao.ts.
import { create } from "zustand";
import { carregar, type EstadoAbas } from "./modelo";

const CHAVE = "anko:abas";

function ler(): EstadoAbas {
  try {
    return carregar(window.localStorage.getItem(CHAVE));
  } catch {
    return { lista: [], ativa: null };
  }
}

interface StoreAbas extends EstadoAbas {
  /** Aplica uma função de modelo.ts ao estado. */
  aplicar: (f: (s: EstadoAbas) => EstadoAbas) => void;
  /** Rolagem a devolver depois da próxima navegação (troca de aba). null = topo/âncora. */
  rolagemPendente: number | null;
  definirRolagemPendente: (y: number | null) => void;
}

export const useAbas = create<StoreAbas>((set) => ({
  ...ler(),
  aplicar: (f) => set((s) => f({ lista: s.lista, ativa: s.ativa })),
  rolagemPendente: null,
  definirRolagemPendente: (y) => set({ rolagemPendente: y }),
}));

useAbas.subscribe((s, antes) => {
  if (s.lista === antes.lista && s.ativa === antes.ativa) return;
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify({ lista: s.lista, ativa: s.ativa }));
  } catch {
    /* sem armazenamento */
  }
});
