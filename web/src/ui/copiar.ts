// Copiar para a área de transferência. A API moderna só existe em contexto seguro (HTTPS ou
// 127.0.0.1); o servidor acessado por http na rede cai no execCommand, que ainda funciona.
import { recado } from "./recado";

export async function copiar(texto: string, confirmacao = "Copiado"): Promise<void> {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      ok = true;
    }
  } catch {
    /* tenta o caminho antigo */
  }
  if (!ok) {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.appendChild(area);
    area.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
  }
  recado(ok ? confirmacao : "Não foi possível copiar");
}
