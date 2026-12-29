// Recado breve (o "toast" do GNOME): uma pílula embaixo, no centro, que some sozinha. Para confirmar
// ações pequenas ("Copiado"); erro que pede atenção continua no `avisar` (diálogo).
import "./sobreposicoes.css";

const DURACAO = 1800;
let atual: HTMLElement | null = null;
let timer = 0;

export function recado(texto: string): void {
  if (!atual) {
    atual = document.createElement("div");
    atual.className = "recado";
    atual.setAttribute("role", "status");
    atual.setAttribute("aria-live", "polite");
    document.body.appendChild(atual);
  }
  const el = atual;
  el.textContent = texto;
  el.classList.remove("visivel");
  void el.offsetWidth; // reinicia a entrada se já estava na tela
  el.classList.add("visivel");
  window.clearTimeout(timer);
  timer = window.setTimeout(() => el.classList.remove("visivel"), DURACAO);
}
