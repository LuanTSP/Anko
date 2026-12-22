// Barra de rolagem flutuante: as nativas ficam escondidas (CSS); no lugar, um indicador fino por
// cima do conteúdo, que aparece ao rolar ou com o mouse perto da borda, some sozinho e pode ser
// arrastado. O indicador fica no <body> (position: fixed). Uso: useRolagem(ref, "y").
import "./rolagem.css";
import { useEffect, type RefObject } from "react";

const MARGEM = 2; // distância da borda do painel
const MINIMO = 28; // tamanho mínimo do indicador
const BORDA = 18; // faixa perto da borda que mostra o indicador ao passar o mouse
const ESPERA = 900; // ms até sumir

export function useRolagem(ref: RefObject<HTMLElement | null>, eixo: "x" | "y", destaque = false): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const y = eixo === "y";
    const esp = y ? 4 : 3;
    const t = document.createElement("div");
    t.className = "rolagem-polegar rolagem-" + eixo + (destaque ? " rolagem-destaque" : "");
    t.setAttribute("aria-hidden", "true");
    document.body.appendChild(t);
    let timer = 0;
    let perto = false;
    let arrastando = false;

    function medir() {
      const r = el!.getBoundingClientRect();
      if (!r.width || !r.height) return null; // painel fechado
      const total = y ? el!.scrollHeight : el!.scrollWidth;
      const vis = y ? el!.clientHeight : el!.clientWidth;
      if (total <= vis + 1) return null; // nada para rolar
      const pos = y ? el!.scrollTop : el!.scrollLeft;
      const trilho = (y ? r.height : r.width) - 2 * MARGEM;
      const tam = Math.max(MINIMO, (trilho * vis) / total);
      const desl = (trilho - tam) * Math.min(1, Math.max(0, pos / (total - vis)));
      return { r, total, vis, trilho, tam, desl };
    }
    function posicionar() {
      const m = medir();
      if (!m) {
        t.classList.remove("visivel");
        return null;
      }
      if (y) {
        t.style.left = m.r.right - esp - MARGEM + "px";
        t.style.top = m.r.top + MARGEM + m.desl + "px";
        t.style.height = m.tam + "px";
      } else {
        t.style.top = m.r.bottom - esp - 1 + "px";
        t.style.left = m.r.left + MARGEM + m.desl + "px";
        t.style.width = m.tam + "px";
      }
      return m;
    }
    function agendar() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!perto && !arrastando) t.classList.remove("visivel");
      }, ESPERA);
    }
    function mostrar() {
      if (!posicionar()) return;
      t.classList.add("visivel");
      agendar();
    }
    function esconder() {
      if (arrastando) return;
      perto = false;
      t.classList.remove("visivel");
    }
    function aoMover(e: PointerEvent) {
      if (e.pointerType !== "mouse" || document.body.classList.contains("redimensionando")) return;
      const r = el!.getBoundingClientRect();
      const antes = perto;
      perto = y ? e.clientX >= r.right - BORDA : true;
      if (perto) mostrar();
      else if (antes) agendar();
    }
    function aoSair() {
      if (perto) {
        perto = false;
        agendar();
      }
    }
    function aoPressionar(e: PointerEvent) {
      if (e.button !== 0) return;
      const m = medir();
      if (!m) return;
      e.preventDefault();
      e.stopPropagation();
      const inicio = y ? e.clientY : e.clientX;
      const pos0 = y ? el!.scrollTop : el!.scrollLeft;
      const fator = (m.total - m.vis) / Math.max(1, m.trilho - m.tam);
      arrastando = true;
      t.setPointerCapture(e.pointerId);
      t.classList.add("arrastando");
      document.body.classList.add("arrastando-rolagem");
      const mover = (ev: PointerEvent) => {
        const v = pos0 + ((y ? ev.clientY : ev.clientX) - inicio) * fator;
        if (y) el!.scrollTop = v;
        else el!.scrollLeft = v;
      };
      const soltar = () => {
        t.removeEventListener("pointermove", mover);
        t.removeEventListener("pointerup", soltar);
        t.removeEventListener("pointercancel", soltar);
        arrastando = false;
        t.classList.remove("arrastando");
        document.body.classList.remove("arrastando-rolagem");
        agendar();
      };
      t.addEventListener("pointermove", mover);
      t.addEventListener("pointerup", soltar);
      t.addEventListener("pointercancel", soltar);
    }
    const polegarPerto = () => {
      perto = true;
      mostrar();
    };

    el.addEventListener("scroll", mostrar, { passive: true });
    el.addEventListener("pointermove", aoMover, { passive: true });
    el.addEventListener("pointerleave", aoSair);
    t.addEventListener("pointerdown", aoPressionar);
    t.addEventListener("pointerenter", polegarPerto);
    t.addEventListener("pointerleave", aoSair);
    window.addEventListener("resize", esconder);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("scroll", mostrar);
      el.removeEventListener("pointermove", aoMover);
      el.removeEventListener("pointerleave", aoSair);
      window.removeEventListener("resize", esconder);
      t.remove();
    };
  }, [ref, eixo, destaque]);
}
