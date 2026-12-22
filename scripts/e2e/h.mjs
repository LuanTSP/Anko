// Harness CDP mínimo (sem dependências; Node 22+ e google-chrome): abre um Chrome headless
// com perfil novo e expõe helpers. URL: ANKO_URL (padrão: servidor de dev). Prints: ANKO_FOTOS. Cliente antigo: ANKO_LEGADO=1.
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const FOTOS = process.env.ANKO_FOTOS || "dev/fotos";
export const B = process.env.ANKO_URL || "http://127.0.0.1:8000";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function abrir(porta = 9340) {
  const perfil = join(tmpdir(), "anko-e2e-" + process.pid);
  for (const d of readdirSync(tmpdir())) {
    const pid = Number((d.match(/^anko-e2e-(\d+)$/) || [])[1]);
    if (!pid || pid === process.pid) continue;
    try { process.kill(pid, 0); } catch { try { rmSync(join(tmpdir(), d), { recursive: true, force: true }); } catch {} }
  }
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${porta}`,
    "--user-data-dir=" + perfil, "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  // o Chrome ainda pode estar gravando ao sair: perfis que sobrarem são apagados na próxima execução
  process.on("exit", () => { try { chrome.kill(); } catch {} try { rmSync(perfil, { recursive: true, force: true }); } catch {} });
  let targets;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${porta}/json`)).json(); break; } catch { await sleep(250); } }
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const erros = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") erros.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") erros.push(JSON.stringify(m.params.args.map((a) => a.value)));
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.result.value;
  await send("Runtime.enable"); await send("Page.enable");
  // ANKO_LEGADO=1: usa o cliente antigo (htmx) nas mesmas URLs, até a fase 4
  if (process.env.ANKO_LEGADO) { await send("Page.navigate", { url: B + "/legado" }); await sleep(800); }
  let falhas = 0;
  const check = (nome, ok, extra = "") => { if (!ok) falhas++; console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra ? "  -> " + extra : "")); };
  const ir = async (url, ms = 1500) => { await send("Page.navigate", { url: B + url }); await sleep(ms); };
  const foto = async (nome) => { const r = await send("Page.captureScreenshot", { format: "png" }); mkdirSync(FOTOS, { recursive: true }); writeFileSync(join(FOTOS, nome + ".png"), Buffer.from(r.result.data, "base64")); };
  const abas = () => ev(`JSON.stringify({t: [...document.querySelectorAll('#abas .aba')].map(a => a.querySelector('.aba-titulo').textContent), ativa: document.querySelector('#abas .aba.ativa .aba-titulo')?.textContent, url: location.pathname + location.search, modo: document.querySelector('#centro .centro-conteudo')?.dataset.modo, atividade: document.querySelector('.atividade.ativo')?.dataset.atividade, conteudo: document.title.replace(' · Anko','')})`).then(JSON.parse);
  const fim = () => { check("sem erros de JS", erros.length === 0, erros.join(" | ")); console.log(falhas ? `${falhas} falha(s)` : "tudo OK"); process.exitCode = falhas ? 1 : 0; ws.close(); chrome.kill(); };
  return { send, ev, check, ir, foto, abas, erros, fim };
}
