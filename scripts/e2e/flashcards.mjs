// Flashcards na nota: a leitura não mostra os cards; a seção Flashcards lista, cria, edita e apaga
// (nos dois modos) e o "Revisar" abre a fila só da nota. O cabeçalho mostra a contagem.
// ALTERA o vault: rode numa instância própria sobre uma CÓPIA do vault de exemplo, nunca no dev/vault:
//   ANKO_URL=http://127.0.0.1:8099 ANKO_VAULT_DIR=<cópia> node scripts/e2e/flashcards.mjs
import { readFileSync } from "node:fs";
import { abrir, sleep } from "./h.mjs";

const VAULT = process.env.ANKO_VAULT_DIR;
if (!VAULT || VAULT.includes("dev/vault")) {
  console.error("Defina ANKO_VAULT_DIR com uma cópia do vault de exemplo (este roteiro grava nele).");
  process.exit(2);
}
const { send, ev, check, ir, foto, fim } = await abrir(9361);
const CODIGOS = { Enter: 13, Escape: 27 };
const tecla = async (key, mods = 0) => {
  for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code: key, modifiers: mods, windowsVirtualKeyCode: CODIGOS[key] ?? 0 });
};
const SHIFT = 8;
const digitar = (texto) => send("Input.insertText", { text: texto });
const arquivo = (nome) => readFileSync(`${VAULT}/notas/${nome}.md`, "utf8");
const itens = () => ev(`[...document.querySelectorAll('#flashcards .flashcard-item .flashcard-frente')].map(e => e.innerText.trim())`);
const clicar = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);

await ir("/");
await ev(`localStorage.clear(); sessionStorage.clear()`);

// --- leitura limpa, contagem no cabeçalho, lista na seção
await ir("/nota/Cálculo", 1500);
const corpo = await ev(`document.querySelector('.nota-corpo').innerText`);
check("a leitura não mostra os cards", !corpo.includes("::") && !corpo.includes("derivada") && !corpo.includes("Teorema"));
check("cabeçalho: Flashcards 2 cards", (await ev(`[...document.querySelectorAll('.nota-prop')].find(p => p.innerText.includes('Flashcards'))?.innerText`))?.includes("2 cards"));
check("seção lista os 2 cards", JSON.stringify(await itens()) === JSON.stringify(["O que é uma derivada?", "Teorema fundamental do cálculo"]));
check("verso com LaTeX renderizado", await ev(`!!document.querySelector('#flashcards .flashcard-verso .katex')`));
check("estado novo", (await ev(`document.querySelectorAll('#flashcards .estado-novo').length`)) === 2);

// --- criar na leitura (Enter passa da frente para o verso e salva)
await clicar("#flashcards .flashcard-novo");
await sleep(200);
check("formulário com o foco na frente", await ev(`document.activeElement?.name === 'frente'`));
await digitar("O que é um limite?");
await tecla("Enter");
check("Enter vai para o verso", await ev(`document.activeElement?.name === 'verso'`));
await digitar("Linha 1");
await tecla("Enter", SHIFT);
await sleep(100);
// Shift+Enter: o textarea quebra a linha (o evento sintético não insere, então inserimos)
await digitar("\nLinha 2");
await tecla("Enter");
await sleep(1500);
check("card multilinha gravado no fim do arquivo", arquivo("Cálculo").trimEnd().endsWith("O que é um limite?\n?\nLinha 1\nLinha 2"));
check("foco volta à frente para emendar", await ev(`document.activeElement?.name === 'frente'`));
await digitar("Derivada de x²?");
await tecla("Enter");
await digitar("2x");
await tecla("Enter");
await sleep(1500);
check("card de uma linha gravado", arquivo("Cálculo").includes("\n\nDerivada de x²? :: 2x\n"));
await tecla("Escape");
await sleep(300);
check("Esc fecha o formulário", !(await ev(`!!document.querySelector('#flashcards .flashcard-form')`)));
check("seção com 4 cards", (await itens()).length === 4);
check("leitura continua sem os cards", !(await ev(`document.querySelector('.nota-corpo').innerText.includes('limite?')`)));
await foto("flashcards-leitura");

// --- editar (troca no lugar) e apagar (com confirmação)
await ev(`document.querySelectorAll('#flashcards .flashcard-item')[0].querySelector('[aria-label="Editar flashcard"]').click()`);
await sleep(200);
await ev(`(() => { const t = document.querySelector('#flashcards textarea[name=verso]'); t.focus(); t.select(); })()`);
await digitar("Taxa de variação.");
await clicar("#flashcards .flashcard-form button[type=submit]");
await sleep(1500);
check("editar troca o verso no lugar", arquivo("Cálculo").includes("O que é uma derivada? :: Taxa de variação.\n") && !arquivo("Cálculo").includes("instantânea"));
await ev(`[...document.querySelectorAll('#flashcards .flashcard-item')].find(li => li.innerText.includes('x²')).querySelector('[aria-label="Apagar flashcard"]').click()`);
await sleep(300);
check("apagar pede confirmação", await ev(`document.querySelector('#dialogo')?.open === true`));
await ev(`[...document.querySelectorAll('#dialogo button')].find(b => b.textContent.trim() === 'Apagar').click()`);
await sleep(1500);
check("apagar tira o card do arquivo", !arquivo("Cálculo").includes("x²"));
check("seção com 3 cards", (await itens()).length === 3);

// --- imagens: colar na frente, o botão no verso; miniaturas; a imagem aparece na lista
const PNG = `await new Promise(r => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#e95420'; g.fillRect(0, 0, 40, 30); c.toBlob(r, 'image/png'); })`;
await clicar("#flashcards .flashcard-novo");
await sleep(200);
await digitar("Que cor é esta?");
await ev(`(async () => {
  const dt = new DataTransfer(); dt.items.add(new File([${PNG}], 'image.png', { type: 'image/png' }));
  document.querySelector('#flashcards textarea[name=frente]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
})()`);
await sleep(1200);
const frenteImg = await ev(`document.querySelector('#flashcards textarea[name=frente]').value`);
check("colar imagem na frente insere ![[colado-…png]]", /^Que cor é esta\? !\[\[colado-[\d-]+\.png\]\]$/.test(frenteImg), frenteImg);
check("miniatura da imagem no campo", await ev(`(() => { const i = document.querySelector('#flashcards .flashcard-miniaturas img'); return !!i && i.complete && i.naturalWidth === 40; })()`));
await ev(`(async () => {
  const dt = new DataTransfer(); dt.items.add(new File([${PNG}], 'laranja.png', { type: 'image/png' }));
  const i = document.querySelector('#flashcards .flashcard-campo:nth-of-type(2) input[type=file]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
await sleep(1200);
check("botão de imagem no verso", (await ev(`document.querySelector('#flashcards textarea[name=verso]').value`)) === "![[laranja.png]]");
await ev(`document.querySelector('#flashcards textarea[name=verso]').focus()`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End", windowsVirtualKeyCode: 35 });
await digitar(" Laranja");
await clicar("#flashcards .flashcard-form button[type=submit]");
await sleep(1500);
const nomeColado = frenteImg.match(/colado-[\d-]+\.png/)[0];
check("card com imagens gravado numa linha", arquivo("Cálculo").includes(`Que cor é esta? ![[${nomeColado}]] :: ![[laranja.png]] Laranja\n`));
check("anexos enviados para anexos/", (() => { try { return readFileSync(`${VAULT}/anexos/laranja.png`).length > 0 && readFileSync(`${VAULT}/anexos/${nomeColado}`).length > 0; } catch { return false; } })());
await tecla("Escape");
await sleep(1500);
check("lista mostra as imagens do card", await ev(`(() => { const li = [...document.querySelectorAll('#flashcards .flashcard-item')].find(l => l.innerText.includes('Que cor')); return !!li && [...li.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth > 0).length === 2; })()`));
await ev(`[...document.querySelectorAll('#flashcards .flashcard-item')].find(l => l.innerText.includes('Que cor')).scrollIntoView({ block: 'center' })`);
await foto("flashcards-imagens");
// tirar a imagem pela miniatura (editando)
await ev(`[...document.querySelectorAll('#flashcards .flashcard-item')].find(l => l.innerText.includes('Que cor')).querySelector('[aria-label="Editar flashcard"]').click()`);
await sleep(300);
await ev(`document.querySelector('#flashcards .flashcard-campo:nth-of-type(2) .flashcard-tirar').click()`);
check("× da miniatura tira a imagem do texto", (await ev(`document.querySelector('#flashcards textarea[name=verso]').value`)) === "Laranja");
await clicar("#flashcards .flashcard-form button[type=submit]");
await sleep(1500);
check("card sem a imagem do verso", arquivo("Cálculo").includes(`Que cor é esta? ![[${nomeColado}]] :: Laranja\n`));

// --- na edição: criar pela seção atualiza o editor
await ir("/nota/Cálculo?modo=editar", 1800);
await clicar("#flashcards .flashcard-novo");
await sleep(200);
await digitar("Pergunta da edição?");
await tecla("Enter");
await digitar("Resposta da edição");
await tecla("Enter");
await sleep(1500);
check("na edição o editor recebe o card", await ev(`document.querySelector('.cm-content').innerText.includes('Pergunta da edição? :: Resposta da edição')`));
check("e o arquivo também", arquivo("Cálculo").includes("Pergunta da edição? :: Resposta da edição"));
await tecla("Escape");
await foto("flashcards-edicao");

// --- Revisar abre a fila só da nota; a aba Cards não tem mais a lista
await ir("/nota/Cálculo", 1200);
await clicar('#flashcards a[href^="/cards?nota="]');
await sleep(1500);
check("Revisar abre /cards?nota=Cálculo", decodeURIComponent(await ev("location.pathname + location.search")) === "/cards?nota=Cálculo");
check("filtro da nota visível", (await ev(`document.querySelector('.filtro-nota')?.innerText ?? ''`)).includes("Cálculo"));
check("sem Todos os cards", !(await ev(`document.body.innerText.includes('Todos os cards')`)));
await clicar(".filtro-nota");
await sleep(800);
check("× volta a revisar tudo", (await ev("location.search")) === "");

fim();
