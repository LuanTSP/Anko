// Editor de notas: modos Ler/Editar, gravação automática, conflito, autocompletar, menu, tags,
// imagens e seções recolhíveis no modo leitura.
// ALTERA o vault: rode com o dev.sh sobre o vault de exemplo e depois `scripts/dev.sh --limpar`.
import { readFileSync, writeFileSync } from "node:fs";
import { abrir, sleep } from "./h.mjs";

const VAULT = process.env.ANKO_VAULT_DIR || "dev/vault";
const { send, ev, check, ir, foto, fim } = await abrir(9356);
const tecla = async (key, mods = 0, code = key) => {
  for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code, modifiers: mods, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 });
};
const CTRL = 2;
const digitar = (texto) => send("Input.insertText", { text: texto });
const fonte = (slug) => ev(`fetch('/api/notas/${encodeURIComponent(slug)}/fonte').then(r => r.json())`);
const arquivo = (nome) => readFileSync(`${VAULT}/notas/${nome}.md`, "utf8");
const editando = () => ev(`!!document.querySelector('.centro-conteudo[data-editando] .cm-content')`);
const irParaFim = async () => { await ev(`document.querySelector('.cm-content').focus()`); await tecla("End", CTRL); };

await ir("/");
await ev(`localStorage.clear(); sessionStorage.clear()`);

// --- modos e gravação automática
await ir("/nota/Receitas", 1500);
check("abre no modo leitura", !(await editando()) && (await ev(`document.querySelector('.modo-nota [aria-pressed=true]').textContent`)) === "Ler");
await tecla("e", CTRL, "KeyE"); await sleep(1200);
check("Ctrl+E abre o editor", await editando());
check("modo na URL, mesma aba", (await ev("location.search")) === "?modo=editar" && (await ev(`document.querySelectorAll('#abas .aba').length`)) === 1);
check("editor mostra o texto sem o YAML", (await ev(`document.querySelector('.cm-content').innerText`)).includes("Receitas") && !(await ev(`document.querySelector('.cm-content').innerText.includes('titulo:')`)));
await irParaFim();
await digitar("\n\nLinha escrita no editor.");
await sleep(300);
check("estado: alterado", (await ev(`document.querySelector('.estado-gravacao').textContent`)) === "Alterado");
await sleep(1800);
check("grava sozinho depois de parar", (await ev(`document.querySelector('.estado-gravacao').textContent`)) === "Salvo" && arquivo("Receitas").includes("Linha escrita no editor."));
await digitar(" Mais.");
await tecla("s", CTRL, "KeyS"); await sleep(600);
check("Ctrl+S grava na hora", arquivo("Receitas").includes("Linha escrita no editor. Mais."));
await tecla("e", CTRL, "KeyE"); await sleep(1200);
check("Ctrl+E volta à leitura com o texto novo", !(await editando()) && (await ev(`document.querySelector('.markdown').innerText.includes('Linha escrita no editor. Mais.')`)));
await foto("editor-leitura");

// --- voltar à edição continua do texto atual (não do da primeira carga)
await tecla("e", CTRL, "KeyE"); await sleep(1200);
check("de volta à edição com o texto salvo", (await ev(`document.querySelector('.cm-content').innerText`)).includes("Linha escrita no editor. Mais."));

// --- conflito: o arquivo muda no disco enquanto há alteração pendente
await irParaFim();
await digitar(" Minha versão.");
writeFileSync(`${VAULT}/notas/Receitas.md`, arquivo("Receitas") + "\nVeio de outro aparelho.\n");
await sleep(2500);
check("conflito abre o diálogo", await ev(`document.getElementById('dialogo').open && document.getElementById('dialogo-titulo').textContent.includes('mudou')`));
await foto("editor-conflito");
await ev(`document.getElementById('dialogo-ok').click()`); // manter a minha
await sleep(1500);
const depois = arquivo("Receitas");
check("manter a minha grava por cima, sem perder o que já estava", depois.includes("Linha escrita no editor. Mais. Minha versão.") && !depois.includes("Veio de outro aparelho."), depois.slice(-120));
await foto("editor-edicao");

// --- conflito, agora escolhendo a versão do disco
await digitar(" Descartar isto.");
writeFileSync(`${VAULT}/notas/Receitas.md`, arquivo("Receitas") + "\nVersão do disco.\n");
await sleep(2500);
await ev(`document.querySelector('#dialogo [data-dialogo-cancelar]').click()`); // usar a do disco
await sleep(800);
const texto = await ev(`document.querySelector('.cm-content').innerText`);
check("usar a do disco troca o texto do editor", texto.includes("Versão do disco.") && !texto.includes("Descartar isto."), texto.slice(-60));
await sleep(1500);
check("e não grava a versão descartada", !arquivo("Receitas").includes("Descartar isto."));

fim();
