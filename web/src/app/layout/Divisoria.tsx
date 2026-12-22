// Divisória entre painéis: arrastar redimensiona; até perto da borda fecha; duplo clique abre/fecha.
import { PAINEL_FECHA, PAINEL_MAX, PAINEL_MIN, ehCelular, usePaineis, type Lado } from "./paineis";

export function Divisoria({ lado }: { lado: Lado }) {
  function pressionar(evt: React.PointerEvent<HTMLDivElement>) {
    if (ehCelular()) return;
    evt.preventDefault();
    const div = evt.currentTarget;
    const p = usePaineis.getState();
    const barra = document.querySelector(".atividades")?.getBoundingClientRect().width ?? 0;
    const largura0 = p.largura[lado]; // reabrir volta a esta
    div.setPointerCapture(evt.pointerId);
    p.definirRedimensionando(true);
    const mover = (e: PointerEvent) => {
      const s = usePaineis.getState();
      let w = Math.round(lado === "esq" ? e.clientX - barra : window.innerWidth - e.clientX);
      if (w < PAINEL_FECHA) {
        if (!s.oculto[lado]) {
          s.definirLargura(lado, largura0);
          s.definirOculto(lado, true);
        }
        return;
      }
      w = Math.max(PAINEL_MIN, Math.min(PAINEL_MAX, w)); // entre FECHA e MIN, encaixa no mínimo
      s.definirLargura(lado, w);
      if (s.oculto[lado]) s.definirOculto(lado, false);
    };
    const soltar = () => {
      div.removeEventListener("pointermove", mover);
      div.removeEventListener("pointerup", soltar);
      usePaineis.getState().definirRedimensionando(false);
    };
    div.addEventListener("pointermove", mover);
    div.addEventListener("pointerup", soltar);
  }
  return (
    <div
      className="divisoria"
      data-lado={lado}
      role="separator"
      aria-orientation="vertical"
      title="Arraste para redimensionar (até a borda fecha) · duplo clique abre/fecha"
      onPointerDown={pressionar}
      onDoubleClick={() => usePaineis.getState().alternar(lado)}
    />
  );
}
