// Arrastar para mover no explorador (HTML5 drag and drop): nota ou pasta para outra pasta ou para a
// raiz. Soltar numa nota = soltar na pasta dela. Passar 0,6 s sobre uma pasta fechada a abre.
import { useEffect, type RefObject } from "react";
import { moverPara } from "./acoes";
import { useExplorador } from "./estado";

function origemDe(el: Element): string | null {
  if (el.matches("a.arvore-item[data-path]")) return (el as HTMLElement).dataset.path!;
  if (el.matches("summary[data-categoria]")) return "notas/" + (el as HTMLElement).dataset.categoria;
  return null;
}

function alvoDe(el: Element, raiz: HTMLElement): { el: HTMLElement; cat: string } | null {
  const s = el.closest<HTMLElement>("#arvore summary[data-categoria]");
  if (s) return { el: s, cat: s.dataset.categoria! };
  const item = el.closest("#arvore a.arvore-item[data-path]");
  if (item) {
    const det = item.closest<HTMLElement>("details[data-pasta]");
    return det ? { el: det.querySelector<HTMLElement>(":scope > summary")!, cat: det.dataset.pasta! } : { el: raiz, cat: "" };
  }
  return el.closest("#arvore") ? { el: raiz, cat: "" } : null;
}

/** Pasta nela mesma (ou dentro dela) ou item que já está no destino. */
export function destinoInvalido(origem: string | null, cat: string): boolean {
  if (!origem) return true;
  const dest = "notas/" + cat;
  if (origem === dest || dest.startsWith(origem + "/")) return true;
  const pai = origem.slice(0, origem.lastIndexOf("/"));
  return pai === (cat ? dest : "notas");
}

export function useArrastar(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const raiz = ref.current;
    if (!raiz) return;
    let origem: string | null = null;
    let marcado: HTMLElement | null = null;
    let timer = 0;
    const marcar = (alvo: { el: HTMLElement } | null) => {
      if (marcado && (!alvo || marcado !== alvo.el)) marcado.classList.remove("alvo-soltar");
      marcado = alvo ? alvo.el : null;
      marcado?.classList.add("alvo-soltar");
    };
    const start = (e: DragEvent) => {
      const el = (e.target as Element).closest?.("[draggable='true']");
      if (!el) return;
      origem = origemDe(el);
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", origem || "");
      }
      el.classList.add("arrastando");
    };
    const end = (e: DragEvent) => {
      (e.target as Element).classList?.remove("arrastando");
      origem = null;
      marcar(null);
      window.clearTimeout(timer);
    };
    const over = (e: DragEvent) => {
      if (!origem) return;
      const alvo = alvoDe(e.target as Element, raiz);
      if (!alvo || destinoInvalido(origem, alvo.cat)) return marcar(null);
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (marcado !== alvo.el) {
        marcar(alvo);
        window.clearTimeout(timer);
        const det = alvo.el.parentElement;
        if (det instanceof HTMLDetailsElement && !det.open) {
          timer = window.setTimeout(() => useExplorador.getState().definirAberta(det.dataset.pasta!, true), 600);
        }
      }
    };
    const drop = (e: DragEvent) => {
      if (!origem) return;
      const alvo = alvoDe(e.target as Element, raiz);
      const o = origem;
      marcar(null);
      origem = null;
      if (!alvo || destinoInvalido(o, alvo.cat)) return;
      e.preventDefault();
      void moverPara(o, alvo.cat);
    };
    raiz.addEventListener("dragstart", start);
    raiz.addEventListener("dragend", end);
    raiz.addEventListener("dragover", over);
    raiz.addEventListener("drop", drop);
    return () => {
      raiz.removeEventListener("dragstart", start);
      raiz.removeEventListener("dragend", end);
      raiz.removeEventListener("dragover", over);
      raiz.removeEventListener("drop", drop);
    };
  }, [ref]);
}
