// Ponte entre o grafo (centro) e o painel direito: o centro publica as ilhas; o painel pede o zoom.
import { create } from "zustand";
import type { Ilha } from "./modelo";

interface EstadoGrafo {
  ilhas: Ilha[];
  focada: string | null; // chave da ilha com zoom (marcada no painel)
  achados: Set<string>; // ids que a busca destacou
  pedido: { chave: string; n: number } | null; // o centro observa e dá o zoom
  publicar: (ilhas: Ilha[]) => void;
  publicarAchados: (achados: Set<string>) => void;
  focar: (chave: string) => void;
}

export const useEstadoGrafo = create<EstadoGrafo>((set, get) => ({
  ilhas: [],
  focada: null,
  achados: new Set(),
  pedido: null,
  publicar: (ilhas) => set({ ilhas, focada: ilhas.some((i) => i.chave === get().focada) ? get().focada : null }),
  publicarAchados: (achados) => set({ achados: new Set(achados) }),
  focar: (chave) => set({ focada: chave, pedido: { chave, n: (get().pedido?.n ?? 0) + 1 } }),
}));
