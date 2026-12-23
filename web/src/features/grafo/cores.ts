// Cores das ilhas (visão notas) e dos ramos de categoria (visão categorias): paleta categórica GNOME
// validada (validate_palette.js da skill dataviz) sobre
// --view-bg claro (#fff) e escuro (#1d1d20). Sem laranja nem vermelho: são destaque e erro.
// Só os 3 maiores grupos têm cor; os demais ficam cinza ("Outras").
import { useSyncExternalStore } from "react";

export type Tema = "claro" | "escuro";
export const MAX_CORES = 3;
const PALETA: Record<Tema, string[]> = {
  claro: ["#1c71d8", "#26a269", "#9141ac"], // blue_4, green_5, purple_3
  escuro: ["#62a0ea", "#26a269", "#c061cb"], // blue_2, green_5, purple_2
};
const OUTRAS: Record<Tema, string> = { claro: "#9a9996", escuro: "#77767b" }; // light_5 / dark_1

export const corIlha = (grupo: number, tema: Tema) => (grupo < MAX_CORES ? PALETA[tema][grupo] : OUTRAS[tema]);
export const corOutras = (tema: Tema) => OUTRAS[tema];

const ESCURO = "(prefers-color-scheme: dark)";
function assinar(cb: () => void) {
  const m = window.matchMedia(ESCURO);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
export function useTema(): Tema {
  return useSyncExternalStore(assinar, () => (window.matchMedia(ESCURO).matches ? "escuro" : "claro"));
}
