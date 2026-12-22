// Menu de contexto (popover). abrirMenu(x, y, itens): null entre itens vira separador.
import "./sobreposicoes.css";
import { useEffect, useLayoutEffect, useRef } from "react";
import { create } from "zustand";
import { Icone } from "./Icone";

export interface ItemMenu {
  icone: string;
  rotulo: string;
  acao: () => void;
  perigo?: boolean;
}

interface EstadoMenu {
  aberto: { x: number; y: number; itens: (ItemMenu | null)[] } | null;
}
const useMenuStore = create<EstadoMenu>(() => ({ aberto: null }));

export const abrirMenu = (x: number, y: number, itens: (ItemMenu | null)[]) => useMenuStore.setState({ aberto: { x, y, itens } });
export const fecharMenu = () => {
  if (useMenuStore.getState().aberto) useMenuStore.setState({ aberto: null });
};

export function MenuContexto() {
  const aberto = useMenuStore((s) => s.aberto);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m || !aberto) return;
    const w = m.offsetWidth;
    const h = m.offsetHeight;
    m.style.left = Math.max(6, Math.min(aberto.x, window.innerWidth - w - 6)) + "px";
    m.style.top = Math.max(6, Math.min(aberto.y, window.innerHeight - h - 6)) + "px";
    m.querySelector<HTMLButtonElement>(".menu-item")?.focus({ preventScroll: true });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("#menu-contexto")) fecharMenu();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") return fecharMenu();
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const bs = [...(ref.current?.querySelectorAll<HTMLButtonElement>(".menu-item") ?? [])];
      const i = bs.indexOf(document.activeElement as HTMLButtonElement);
      bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length]?.focus();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla);
    document.addEventListener("scroll", fecharMenu, true);
    window.addEventListener("blur", fecharMenu);
    window.addEventListener("resize", fecharMenu);
    return () => {
      document.removeEventListener("pointerdown", fora, true);
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("scroll", fecharMenu, true);
      window.removeEventListener("blur", fecharMenu);
      window.removeEventListener("resize", fecharMenu);
    };
  }, [aberto]);

  return (
    <div id="menu-contexto" className="menu" role="menu" hidden={!aberto} ref={ref}>
      {aberto?.itens.map((it, i) =>
        it ? (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={"menu-item" + (it.perigo ? " perigo" : "")}
            onClick={() => {
              fecharMenu();
              it.acao();
            }}
          >
            <Icone nome={it.icone} />
            <span>{it.rotulo}</span>
          </button>
        ) : (
          <hr key={i} />
        ),
      )}
    </div>
  );
}
