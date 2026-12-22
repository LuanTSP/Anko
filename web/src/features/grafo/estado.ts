// Estado do grafo dividido entre o centro (canvas) e o painel direito (filtros e ilhas).
import { create } from "zustand";

export interface Ilha {
  grupo: number | "outras";
  rotulo: string;
  sub: string;
  cor: string;
}

interface EstadoGrafo {
  isoladas: boolean;
  info: string;
  ilhas: Ilha[];
  focar: (grupo: Ilha["grupo"]) => void;
  definir: (p: Partial<Omit<EstadoGrafo, "definir">>) => void;
}

export const useGrafoEstado = create<EstadoGrafo>((set) => ({
  isoladas: true,
  info: "",
  ilhas: [],
  focar: () => {},
  definir: (p) => set(p),
}));

/** A busca usa a sintaxe do app: #tag e @categoria vão ao servidor (filtram); o texto destaca. */
export function partesDaBusca(busca: string): { filtro: string; texto: string } {
  const f: string[] = [];
  const t: string[] = [];
  for (const w of busca.split(/\s+/)) {
    if (!w) continue;
    if ((w[0] === "#" || w[0] === "@") && w.length > 1) f.push(w);
    else t.push(w);
  }
  return { filtro: f.join(" "), texto: t.join(" ") };
}
