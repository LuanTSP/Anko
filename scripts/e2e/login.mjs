// Login com senha (o modo do servidor): sobe sozinho uma instância temporária com login, sobre uma
// cópia de tests/fixtures/vault, e confere a tela de entrar, o erro de senha e o retorno ao ?next=.
// Usa o build de web/dist (cd web && npm run build). Não precisa do dev.sh.
//   node scripts/e2e/login.mjs
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORTA = 8097;
const SENHA = "senha-do-e2e";
process.env.ANKO_URL = `http://127.0.0.1:${PORTA}`;
const { abrir, sleep, B } = await import("./h.mjs");

const dir = mkdtempSync(join(tmpdir(), "anko-login-"));
cpSync("tests/fixtures/vault", join(dir, "vault"), { recursive: true });
const hash = execFileSync(".venv/bin/python", ["-c", `from anko.auth.servico import hash_password; print(hash_password(${JSON.stringify(SENHA)}))`]).toString().trim();
const servidor = spawn(".venv/bin/python", ["-m", "anko"], {
  stdio: "ignore",
  env: { ...process.env, ANKO_VAULT: join(dir, "vault"), ANKO_DATA: join(dir, "data"), ANKO_AUTH: "true", ANKO_HOST: "127.0.0.1",
    ANKO_PORT: String(PORTA), ANKO_PASSWORD_HASH: hash, ANKO_SECRET_KEY: "e2e", ANKO_DEV: "false" },
});
const encerrar = () => { servidor.kill(); rmSync(dir, { recursive: true, force: true }); };
for (let i = 0; i < 50; i++) { if (await fetch(B + "/health").then((r) => r.ok, () => false)) break; await sleep(200); }

try {
  const { ev, check, ir, fim } = await abrir(9345);
  const entrar = (senha) => ev(`(() => { document.querySelector('input[name=senha]').value = ${JSON.stringify(senha)}; document.querySelector('form.login button').click(); })()`);

  await ir("/arquivo/espectro.png", 2000);
  check("anexo sem sessão cai no login com next", (await ev("location.pathname + location.search")) === "/login?next=/arquivo/espectro.png");
  check("tela de login", await ev("!!document.querySelector('form.login input[name=senha]')"));
  await entrar("errada"); await sleep(800);
  check("senha errada mostra o erro", (await ev("document.querySelector('form.login .aviso.erro')?.textContent || ''")) !== "");
  await entrar(SENHA); await sleep(2000);
  check("depois de entrar, segue para o next", (await ev("location.pathname")) === "/arquivo/espectro.png", await ev("location.href"));
  await ir("/login?next=//exemplo.com", 2000);
  check("next para outro site é ignorado", (await ev("location.origin + location.pathname")) === B + "/", await ev("location.href"));
  check("/login não virou aba", (await ev(`[...document.querySelectorAll('#abas .aba')].length`)) >= 1 && !(await ev("localStorage.getItem('anko:abas') || ''")).includes("/login"));
  await ir("/nota/C%C3%A1lculo", 2000);
  check("nota abre com sessão", (await ev("document.title")).startsWith("Cálculo"));
  fim();
} finally {
  encerrar();
}
