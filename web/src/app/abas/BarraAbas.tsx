// Barra de abas (AdwTabBar): clicar ativa, botão do meio ou Delete fecha, arrastar reordena
// (no toque, segurar 0,4 s), Ctrl+Shift+setas move, roda do mouse rola na horizontal.
import "./abas.css";
import { useEffect, useRef } from "react";
import { Icone } from "../../ui/Icone";
import { useRolagem } from "../../ui/rolagem";
import { ativarAba, fecharAba } from "../navegacao";
import { ICONE_MODO, comAbaMovida, comOrdem } from "./modelo";
import { useAbas } from "./store";

interface Arrasto {
  el: HTMLElement;
  pointerId: number;
  x0: number;
  pega: number;
  ativo: boolean;
  toque: boolean;
  timer: number;
}

export function BarraAbas() {
  const { lista, ativa, aplicar } = useAbas();
  const ref = useRef<HTMLDivElement>(null);
  const arrasto = useRef<Arrasto | null>(null);
  const ignorarClique = useRef(false);
  useRolagem(ref, "x");

  // a aba ativa sempre visível
  useEffect(() => {
    const bar = ref.current;
    const at = bar?.querySelector<HTMLElement>(".aba.ativa");
    if (!bar || !at) return;
    if (at.offsetLeft < bar.scrollLeft) bar.scrollLeft = at.offsetLeft;
    else if (at.offsetLeft + at.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = at.offsetLeft + at.offsetWidth - bar.clientWidth;
  }, [ativa, lista.length]);

  useEffect(() => {
    const bar = ref.current!;
    const xNaBarra = (cx: number) => cx - bar.getBoundingClientRect().left + bar.scrollLeft;
    const comecar = () => {
      const d = arrasto.current!;
      d.ativo = true;
      d.el.classList.add("arrastando");
      document.body.classList.add("arrastando-aba");
      try {
        bar.setPointerCapture(d.pointerId);
      } catch {
        /* ponteiro já solto */
      }
    };
    const mover = (cx: number) => {
      const d = arrasto.current!;
      const r = bar.getBoundingClientRect();
      if (cx < r.left + 28) bar.scrollLeft -= 14;
      else if (cx > r.right - 28) bar.scrollLeft += 14;
      const x = xNaBarra(cx);
      let antes: HTMLElement | null = null;
      for (const o of bar.querySelectorAll<HTMLElement>(".aba")) {
        if (o !== d.el && x < o.offsetLeft + o.offsetWidth / 2) {
          antes = o;
          break;
        }
      }
      if (antes) {
        if (d.el.nextElementSibling !== antes) bar.insertBefore(d.el, antes);
      } else if (bar.lastElementChild !== d.el) bar.appendChild(d.el);
      d.el.style.transform = `translateX(${x - d.pega - d.el.offsetLeft}px)`;
    };
    const terminar = (cancelado: boolean) => {
      const d = arrasto.current;
      arrasto.current = null;
      if (!d) return;
      window.clearTimeout(d.timer);
      if (!d.ativo) return;
      d.el.classList.remove("arrastando");
      d.el.style.transform = "";
      document.body.classList.remove("arrastando-aba");
      ignorarClique.current = true; // o clique que segue o soltar não ativa a aba
      window.setTimeout(() => (ignorarClique.current = false), 0);
      const ordem = [...bar.querySelectorAll<HTMLElement>(".aba")].map((el) => el.dataset.id!);
      // devolve os nós à ordem que o React conhece e aplica a nova pelo estado
      const s = useAbas.getState();
      for (const a of s.lista) {
        const el = bar.querySelector(`.aba[data-id="${a.id}"]`);
        if (el) bar.appendChild(el);
      }
      if (!cancelado) useAbas.getState().aplicar((x) => comOrdem(x, ordem));
    };
    const down = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>(".aba");
      if (!el || e.button !== 0 || (e.target as Element).closest(".aba-fechar") || arrasto.current) return;
      arrasto.current = {
        el,
        pointerId: e.pointerId,
        x0: e.clientX,
        pega: xNaBarra(e.clientX) - el.offsetLeft,
        ativo: false,
        toque: e.pointerType === "touch",
        timer: 0,
      };
      if (arrasto.current.toque) {
        arrasto.current.timer = window.setTimeout(() => {
          if (arrasto.current && !arrasto.current.ativo) {
            comecar();
            navigator.vibrate?.(12);
          }
        }, 400);
      }
    };
    const move = (e: PointerEvent) => {
      const d = arrasto.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.ativo) {
        if (Math.abs(e.clientX - d.x0) < 6) return;
        if (d.toque) return terminar(true); // deslizou antes de segurar: é rolagem
        comecar();
      }
      mover(e.clientX);
    };
    const up = (e: PointerEvent) => {
      if (arrasto.current && e.pointerId === arrasto.current.pointerId) terminar(false);
    };
    const cancel = (e: PointerEvent) => {
      if (arrasto.current && e.pointerId === arrasto.current.pointerId) terminar(true);
    };
    const touchmove = (e: TouchEvent) => {
      if (arrasto.current?.ativo) e.preventDefault();
    };
    const menu = (e: Event) => {
      if (arrasto.current) e.preventDefault();
    };
    const roda = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        bar.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };
    const clique = (e: MouseEvent) => {
      if (!ignorarClique.current) return;
      ignorarClique.current = false;
      e.preventDefault();
      e.stopPropagation();
    };
    bar.addEventListener("pointerdown", down);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", cancel);
    bar.addEventListener("touchmove", touchmove, { passive: false });
    bar.addEventListener("contextmenu", menu);
    bar.addEventListener("wheel", roda, { passive: false });
    window.addEventListener("click", clique, true);
    return () => {
      bar.removeEventListener("pointerdown", down);
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", cancel);
      bar.removeEventListener("touchmove", touchmove);
      bar.removeEventListener("contextmenu", menu);
      bar.removeEventListener("wheel", roda);
      window.removeEventListener("click", clique, true);
    };
  }, []);

  function tecla(e: React.KeyboardEvent, id: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      ativarAba(id);
    } else if (e.key === "Delete") {
      e.preventDefault();
      fecharAba(id);
    } else if (e.ctrlKey && e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      aplicar((s) => comAbaMovida(s, id, e.key === "ArrowLeft" ? -1 : 1));
      window.setTimeout(() => ref.current?.querySelector<HTMLElement>(`.aba[data-id="${id}"]`)?.focus(), 0);
    }
  }

  return (
    <div id="abas" className="abas barra" role="tablist" aria-label="Notas abertas" ref={ref}>
      {lista.map((a) => {
        const on = a.id === ativa;
        return (
          <div
            key={a.id}
            className={"aba" + (on ? " ativa" : "")}
            data-id={a.id}
            title={a.titulo}
            tabIndex={0}
            role="tab"
            aria-selected={on}
            onClick={(e) => {
              if (e.button === 0) ativarAba(a.id);
            }}
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault(); // sem rolagem automática do navegador
            }}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                fecharAba(a.id);
              }
            }}
            onKeyDown={(e) => tecla(e, a.id)}
          >
            <span className="aba-icone">
              <Icone nome={ICONE_MODO[a.modo] || "nota"} />
            </span>
            <span className="aba-titulo">{a.titulo}</span>
            <button
              type="button"
              className="aba-fechar"
              title="Fechar aba"
              aria-label={"Fechar aba " + a.titulo}
              onClick={(e) => {
                e.stopPropagation();
                fecharAba(a.id);
              }}
            >
              <Icone nome="fechar" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
