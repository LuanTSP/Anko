// Layout: larguras e painéis recolhidos (localStorage, para sempre) e gavetas no celular.
import { useSyncExternalStore } from "react";
import { create } from "zustand";

export type Lado = "esq" | "dir";
export const PAINEL_MIN = 160;
export const PAINEL_MAX = 640;
export const PAINEL_FECHA = 110; // arrastar abaixo disto fecha o painel
const PADRAO: Record<Lado, number> = { esq: 260, dir: 240 };

function lerNum(k: string, d: number): number {
  try {
    const v = Number(window.localStorage.getItem("anko:" + k));
    return Number.isFinite(v) && v >= PAINEL_MIN && v <= PAINEL_MAX ? v : d;
  } catch {
    return d;
  }
}
function lerBool(k: string): boolean {
  try {
    return window.localStorage.getItem("anko:" + k) === "1";
  } catch {
    return false;
  }
}
function gravar(k: string, v: string) {
  try {
    window.localStorage.setItem("anko:" + k, v);
  } catch {
    /* sem armazenamento */
  }
}

interface StorePaineis {
  largura: Record<Lado, number>;
  oculto: Record<Lado, boolean>;
  gaveta: Lado | null;
  redimensionando: boolean;
  definirLargura: (lado: Lado, w: number) => void;
  definirOculto: (lado: Lado, v: boolean) => void;
  alternar: (lado: Lado) => void;
  alternarGaveta: (lado: Lado) => void;
  fecharGavetas: () => void;
  definirRedimensionando: (v: boolean) => void;
}

export const usePaineis = create<StorePaineis>((set, get) => ({
  largura: { esq: lerNum("w-esq", PADRAO.esq), dir: lerNum("w-dir", PADRAO.dir) },
  oculto: { esq: lerBool("esq-oculto"), dir: lerBool("dir-oculto") },
  gaveta: null,
  redimensionando: false,
  definirLargura: (lado, w) => {
    gravar("w-" + lado, String(w));
    set((s) => ({ largura: { ...s.largura, [lado]: w } }));
  },
  definirOculto: (lado, v) => {
    gravar(lado + "-oculto", v ? "1" : "0");
    set((s) => ({ oculto: { ...s.oculto, [lado]: v } }));
  },
  alternar: (lado) => get().definirOculto(lado, !get().oculto[lado]),
  alternarGaveta: (lado) => set((s) => ({ gaveta: s.gaveta === lado ? null : lado })),
  fecharGavetas: () => set({ gaveta: null }),
  definirRedimensionando: (v) => set({ redimensionando: v }),
}));

const CELULAR = "(max-width: 899px)";
function assinar(cb: () => void) {
  const m = window.matchMedia(CELULAR);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
export const ehCelular = () => window.matchMedia(CELULAR).matches;
export function useCelular(): boolean {
  return useSyncExternalStore(assinar, ehCelular);
}

/** Mostrar/ocultar um painel: no celular abre a gaveta; no desktop recolhe. */
export function alternarPainel(lado: Lado): void {
  const p = usePaineis.getState();
  if (ehCelular()) p.alternarGaveta(lado);
  else p.alternar(lado);
}

/** Garante o painel visível (ex.: filtrar por tag mostra o explorador). */
export function mostrarPainel(lado: Lado): void {
  const p = usePaineis.getState();
  if (ehCelular()) {
    if (p.gaveta !== lado) p.alternarGaveta(lado);
  } else if (p.oculto[lado]) p.definirOculto(lado, false);
}
