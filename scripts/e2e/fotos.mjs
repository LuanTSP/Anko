// Prints das telas principais em claro/escuro, desktop/celular, para conferir o visual.
// Uso (com o scripts/dev.sh rodando): node scripts/e2e/fotos.mjs  -> dev/fotos/*.png
import { abrir } from "./h.mjs";

const { send, ev, ir, foto, fim, check } = await abrir(9351);
const telas = [["inicio", "/"], ["nota", "/nota/C%C3%A1lculo"], ["grafo", "/grafo"], ["revisar", "/cards"],
  ["todos", "/cards/todos"], ["nova", "/nova"], ["naoexiste", "/nota/xyz"], ["tags", "/tags"]];
const noCelular = ["inicio", "nota", "revisar"];
for (const tema of ["light", "dark"]) {
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: tema }] });
  for (const [mobile, w, h] of [[false, 1280, 900], [true, 390, 844]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    for (const [n, u] of telas) {
      if (mobile && !noCelular.includes(n)) continue;
      await ir(u, n === "grafo" ? 3500 : 1200);
      await foto(`${tema}-${mobile ? "cel" : "desk"}-${n}`);
    }
  }
}
check("fonte Inter carregada", await ev(`document.fonts.check('15px Inter')`));
check("ícones do sprite", await ev(`document.querySelectorAll('svg.icone use').length > 0 && !!document.getElementById('i-nota')`));
fim();
