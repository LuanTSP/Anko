// Menu de contexto (popover). abrirMenu(x, y, itens): null entre itens vira separador; um item
// com `sub` abre um submenu (passar o mouse, clicar ou →). `aoFechar` roda ao fechar de qualquer
// jeito, antes da ação escolhida (o editor devolve o foco ao texto ali).
import "./sobreposicoes.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Icone } from "./Icone";

export interface ItemMenu {
  icone: string; // todo item tem ícone (consistência do app)
  rotulo: string;
  acao?: () => void;
  perigo?: boolean;
  /** Atalho mostrado à direita (só texto: quem trata a tecla é a tela). */
  atalho?: string;
  sub?: (ItemMenu | null)[];
}

interface EstadoMenu {
  aberto: { x: number; y: number; itens: (ItemMenu | null)[]; aoFechar?: () => void } | null;
}
const useMenuStore = create<EstadoMenu>(() => ({ aberto: null }));

export const abrirMenu = (x: number, y: number, itens: (ItemMenu | null)[], aoFechar?: () => void) =>
  useMenuStore.setState({ aberto: { x, y, itens, aoFechar } });
const fecharMenu = () => {
  const a = useMenuStore.getState().aberto;
  if (!a) return;
  useMenuStore.setState({ aberto: null });
  a.aoFechar?.();
};

const itensDe = (menu: Element | null | undefined) => [...(menu?.querySelectorAll<HTMLButtonElement>(":scope > .menu-item") ?? [])];

/** Põe o menu dentro da janela: em (x, y) ou, se não couber, encostado na borda. */
function posicionar(m: HTMLElement, x: number, y: number, xAlternativo?: number) {
  const w = m.offsetWidth;
  const h = m.offsetHeight;
  const cabe = x + w + 6 <= window.innerWidth;
  const left = cabe || xAlternativo === undefined ? x : xAlternativo - w;
  m.style.left = Math.max(6, Math.min(left, window.innerWidth - w - 6)) + "px";
  m.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 6)) + "px";
}

function Itens({ itens, aoSub, subAberto, aoEscolher }: { itens: (ItemMenu | null)[]; aoSub?: (i: number | null, el?: HTMLElement) => void; subAberto?: number | null; aoEscolher: (it: ItemMenu) => void }) {
  return itens.map((it, i) =>
    it ? (
      <button
        key={i}
        type="button"
        role="menuitem"
        aria-haspopup={it.sub ? "menu" : undefined}
        aria-expanded={it.sub ? subAberto === i : undefined}
        className={"menu-item" + (it.perigo ? " perigo" : "") + (it.sub && subAberto === i ? " ativo" : "")}
        onPointerEnter={aoSub ? (e) => aoSub(it.sub ? i : null, e.currentTarget) : undefined}
        onClick={(e) => (it.sub ? aoSub?.(subAberto === i ? null : i, e.currentTarget) : aoEscolher(it))}
      >
        <Icone nome={it.icone} />
        <span className="menu-rotulo">{it.rotulo}</span>
        {it.atalho && <kbd className="menu-atalho">{it.atalho}</kbd>}
        {it.sub && <Icone nome="seta" className="menu-seta" />}
      </button>
    ) : (
      <hr key={i} />
    ),
  );
}

export function MenuContexto() {
  const aberto = useMenuStore((s) => s.aberto);
  const ref = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const [sub, setSub] = useState<{ i: number; el: HTMLElement; foco: boolean } | null>(null);

  useLayoutEffect(() => {
    setSub(null);
    const m = ref.current;
    if (!m || !aberto) return;
    posicionar(m, aberto.x, aberto.y);
    itensDe(m)[0]?.focus({ preventScroll: true });
  }, [aberto]);

  useLayoutEffect(() => {
    const s = subRef.current;
    if (!s || !sub) return;
    const r = sub.el.getBoundingClientRect();
    posicionar(s, r.right + 2, r.top - 5, r.left - 2);
    if (sub.foco) itensDe(s)[0]?.focus({ preventScroll: true });
  }, [sub]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("#menu-contexto")) fecharMenu();
    };
    const tecla = (e: KeyboardEvent) => {
      const foco = document.activeElement as HTMLElement | null;
      const noSub = !!foco?.closest(".submenu");
      if (e.key === "Escape" || (e.key === "ArrowLeft" && noSub)) {
        e.preventDefault();
        e.stopPropagation();
        if (!noSub) return fecharMenu();
        const pai = sub?.el;
        setSub(null);
        return pai?.focus();
      }
      if (e.key === "ArrowRight" && foco?.getAttribute("aria-haspopup")) {
        e.preventDefault();
        const i = itensDe(ref.current).indexOf(foco as HTMLButtonElement);
        return setSub({ i, el: foco, foco: true });
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const bs = itensDe(foco?.closest(".menu") ?? ref.current);
      const i = bs.indexOf(foco as HTMLButtonElement);
      bs[(i + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length]?.focus();
    };
    document.addEventListener("pointerdown", fora, true);
    document.addEventListener("keydown", tecla, true);
    document.addEventListener("scroll", fecharMenu, true);
    window.addEventListener("blur", fecharMenu);
    window.addEventListener("resize", fecharMenu);
    return () => {
      document.removeEventListener("pointerdown", fora, true);
      document.removeEventListener("keydown", tecla, true);
      document.removeEventListener("scroll", fecharMenu, true);
      window.removeEventListener("blur", fecharMenu);
      window.removeEventListener("resize", fecharMenu);
    };
  }, [aberto, sub]);

  const escolher = (it: ItemMenu) => {
    fecharMenu();
    it.acao?.();
  };
  const itemSub = sub ? aberto?.itens[sub.i] : null;

  return (
    <div id="menu-contexto" className="menu" role="menu" hidden={!aberto} ref={ref}>
      {aberto && (
        <Itens
          itens={aberto.itens}
          subAberto={sub?.i ?? null}
          aoSub={(i, el) => setSub(i === null || !el ? null : (s) => (s?.i === i ? s : { i, el, foco: false }))}
          aoEscolher={escolher}
        />
      )}
      {itemSub?.sub && (
        <div className="menu submenu" role="menu" aria-label={itemSub.rotulo} ref={subRef}>
          <Itens itens={itemSub.sub} aoEscolher={escolher} />
        </div>
      )}
    </div>
  );
}
