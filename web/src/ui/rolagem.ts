// Barra de rolagem flutuante: as nativas ficam escondidas (CSS); no lugar, um indicador fino por
// cima do conteúdo, que aparece só ao rolar (passar o mouse não mostra), some sozinho e, enquanto
// visível, pode ser arrastado (o mouse sobre ele o mantém na tela). O indicador fica no <body> (position: fixed). Uso: useRolagem(ref, "y").
import "./rolagem.css";
import { useEffect, type RefObject } from "react";

const MARGEM = 2; // distância da borda do painel
const MINIMO = 28; // tamanho mínimo do indicador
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
    let perto = false; // mouse sobre o indicador
    let arrastando = false;

    // Geometria guardada: medir (getBoundingClientRect, scrollHeight) só quando o painel ou o conteúdo
    // muda de tamanho. A cada rolagem só se move o indicador com transform, sem layout nem pintura.
    interface Medidas { r: DOMRect; total: number; vis: number; trilho: number; tam: number }
    let medidas: Medidas | null = null;
    let suja = true;
    function medir(): Medidas | null {
      if (!suja) return medidas;
      suja = false;
      const r = el!.getBoundingClientRect();
      const total = y ? el!.scrollHeight : el!.scrollWidth;
      const vis = y ? el!.clientHeight : el!.clientWidth;
      if (!r.width || !r.height || total <= vis + 1) {
        medidas = null; // painel fechado ou nada para rolar
        return null;
      }
      const trilho = (y ? r.height : r.width) - 2 * MARGEM;
      const tam = Math.max(MINIMO, (trilho * vis) / total);
      medidas = { r, total, vis, trilho, tam };
      if (y) {
        t.style.left = r.right - esp - MARGEM + "px";
        t.style.top = r.top + MARGEM + "px";
        t.style.height = tam + "px";
      } else {
        t.style.top = r.bottom - esp - 1 + "px";
        t.style.left = r.left + MARGEM + "px";
        t.style.width = tam + "px";
      }
      return medidas;
    }
    const sujar = () => {
      suja = true;
    };
    function posicionar() {
      const m = medir();
      if (!m) {
        t.classList.remove("visivel");
        return null;
      }
      const pos = y ? el!.scrollTop : el!.scrollLeft;
      const desl = (m.trilho - m.tam) * Math.min(1, Math.max(0, pos / (m.total - m.vis)));
      t.style.transform = y ? `translate3d(0, ${desl}px, 0)` : `translate3d(${desl}px, 0, 0)`;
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
      sujar();
      if (arrastando) return;
      perto = false;
      t.classList.remove("visivel");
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
      // sem classe no <body> (recalcularia o estilo da página inteira): só barra a seleção de texto
      document.addEventListener("selectstart", semSelecao);
      // a posição nova entra no máximo uma vez por quadro
      let alvo = pos0;
      let quadro = 0;
      const aplicar = () => {
        quadro = 0;
        if (y) el!.scrollTop = alvo;
        else el!.scrollLeft = alvo;
      };
      const mover = (ev: PointerEvent) => {
        alvo = pos0 + ((y ? ev.clientY : ev.clientX) - inicio) * fator;
        if (!quadro) quadro = window.requestAnimationFrame(aplicar);
      };
      const soltar = () => {
        t.removeEventListener("pointermove", mover);
        t.removeEventListener("pointerup", soltar);
        t.removeEventListener("pointercancel", soltar);
        document.removeEventListener("selectstart", semSelecao);
        if (quadro) {
          window.cancelAnimationFrame(quadro);
          aplicar();
        }
        arrastando = false;
        t.classList.remove("arrastando");
        agendar();
      };
      t.addEventListener("pointermove", mover);
      t.addEventListener("pointerup", soltar);
      t.addEventListener("pointercancel", soltar);
    }
    const semSelecao = (e: Event) => e.preventDefault();
    const polegarPerto = () => {
      if (!t.classList.contains("visivel")) return; // escondido não acorda com o mouse
      perto = true;
      agendar();
    };

    // o painel ou o conteúdo (filhos diretos) mudou de tamanho: medir de novo na próxima rolagem
    const ro = new ResizeObserver(sujar);
    const observarFilhos = () => {
      ro.disconnect();
      ro.observe(el);
      for (const f of el.children) ro.observe(f);
    };
    observarFilhos();
    const mo = new MutationObserver(() => {
      sujar();
      observarFilhos();
    });
    mo.observe(el, { childList: true });

    el.addEventListener("scroll", mostrar, { passive: true });
    t.addEventListener("pointerdown", aoPressionar);
    t.addEventListener("pointerenter", polegarPerto);
    t.addEventListener("pointerleave", aoSair);
    window.addEventListener("resize", esconder);
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener("selectstart", semSelecao);
      el.removeEventListener("scroll", mostrar);
      window.removeEventListener("resize", esconder);
      t.remove();
    };
  }, [ref, eixo, destaque]);
}
