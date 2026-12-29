// Leitura interativa: o que se edita ou funciona na leitura, sem abrir o editor.
// ALTERA o vault (cria e apaga a nota Leitura, renomeia e grava): rode numa instância própria sobre uma
// CÓPIA do vault de exemplo, nunca no dev/vault:
//   ANKO_URL=http://127.0.0.1:8099 ANKO_VAULT_DIR=<cópia> node scripts/e2e/leitura.mjs
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { abrir, sleep } from "./h.mjs";

const VAULT = process.env.ANKO_VAULT_DIR;
if (!VAULT || VAULT.includes("dev/vault")) {
  console.error("Defina ANKO_VAULT_DIR com uma cópia do vault de exemplo (este roteiro grava nele).");
  process.exit(2);
}
const { send, ev, check, ir, foto, fim } = await abrir(9362);
const arquivo = (nome) => readFileSync(`${VAULT}/notas/${nome}.md`, "utf8");
const esperar = async (cond, ms = 4000) => {
  for (let t = 0; t < ms; t += 100) {
    if (await cond()) return true;
    await sleep(100);
  }
  return false;
};
const propriedade = (rotulo) => ev(`[...document.querySelectorAll('.nota-prop')].find(p => p.querySelector('dt')?.innerText.includes(${JSON.stringify(rotulo)}))?.querySelector('dd')?.innerText ?? null`);

/** PNG de verdade (degradê 240×140) para a imagem ampliada: o anexo da fixture é de mentira. */
function png(w, h) {
  const bloco = (tipo, dados) => {
    const t = Buffer.from(tipo);
    const tam = Buffer.alloc(4);
    tam.writeUInt32BE(dados.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
    return Buffer.concat([tam, t, dados, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const linhas = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) linhas.set([233, Math.round((84 * x) / w + 60), Math.round((200 * y) / h)], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(linhas)), bloco("IEND", Buffer.alloc(0))]);
}
writeFileSync(`${VAULT}/anexos/leitura-teste.png`, png(240, 140));

const NOTA = `---
tags: [teste]
---
# Leitura

Intro com [[Cálculo]] e uma nota[^1] e $e^{i\\pi}+1=0$.

O que é? :: Um card no meio, que a leitura não mostra.

## Tarefas

- [ ] comprar farinha
- [x] lavar a louça
  - [ ] sublista
1. [ ] numerada

\`\`\`
- [ ] dentro de código não conta
\`\`\`

## Tabela

| Fruta | Preço |
|---|---|
| banana | 10 |
| abacate | 2,5 |
| água | 1.200 |

![[leitura-teste.png]]

[^1]: O texto da nota de rodapé.
`;
writeFileSync(`${VAULT}/notas/Leitura.md`, NOTA);
await sleep(1500);

await ir("/");
await ev(`localStorage.clear(); sessionStorage.clear()`);
await ir("/nota/Leitura", 1500);

// --- checkboxes
check("checkboxes habilitadas na leitura", (await ev(`[...document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')].filter(c => !c.disabled).length`)) === 4);
check("cabeçalho: Tarefas 1 de 4", (await propriedade("Tarefas"))?.startsWith("1 de 4 feitas"), await propriedade("Tarefas"));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[0].click()`);
check("marcar grava o [x] no arquivo", await esperar(() => arquivo("Leitura").includes("- [x] comprar farinha")));
check("e o resto do arquivo fica igual", arquivo("Leitura") === NOTA.replace("- [ ] comprar farinha", "- [x] comprar farinha"));
check("a contagem acompanha", (await propriedade("Tarefas"))?.startsWith("2 de 4"), await propriedade("Tarefas"));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[1].click()`);
check("desmarcar grava o [ ]", await esperar(() => arquivo("Leitura").includes("- [ ] lavar a louça")));
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[3].click()`);
check("lista numerada também", await esperar(() => arquivo("Leitura").includes("1. [x] numerada")));
await sleep(1500); // o HTML do servidor volta com o estado novo
check("depois de recarregar, as caixas mostram o arquivo", JSON.stringify(await ev(`[...document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')].map(c => c.checked)`)) === "[true,false,false,true]");
// HTML velho (a linha não é mais uma tarefa): avisa, desfaz o clique e não grava nada
const antes = arquivo("Leitura");
await ev(`document.querySelectorAll('.nota-corpo li.task-list-item')[2].dataset.linha = '0'`);
await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[2].click()`);
await sleep(400);
check("linha que não confere: avisa", (await ev(`document.querySelector('#dialogo[open]')?.innerText ?? ''`)).includes("A nota mudou"));
check("…desfaz o clique e não grava", !(await ev(`document.querySelectorAll('.nota-corpo input.task-list-item-checkbox')[2].checked`)) && arquivo("Leitura") === antes);
await ev(`document.querySelector('#dialogo[open] button')?.click()`);
await foto("leitura-tarefas");

// --- copiar (a área de transferência é trocada por um registro: o headless não tem uma de verdade)
await ev(`window.__copiado = null; navigator.clipboard.writeText = async (t) => { window.__copiado = t; }`);
const copiado = () => ev(`window.__copiado`);
await ev(`document.querySelector('.nota-corpo pre .copiar-codigo').click()`); await sleep(150);
check("Copiar o código", (await copiado()) === "- [ ] dentro de código não conta\n", await copiado());
check("recado Copiado", (await ev(`document.querySelector('.recado.visivel')?.textContent ?? ''`)).includes("copiado"));
await ev(`document.querySelector('.nota-corpo p .katex').dispatchEvent(new MouseEvent('click', {bubbles: true}))`); await sleep(150);
check("clicar na fórmula copia o LaTeX", (await copiado()) === "e^{i\\pi}+1=0", await copiado());
await ev(`document.querySelector('#tarefas .link-secao').click()`); await sleep(150);
check("link da seção", (await copiado())?.endsWith("/nota/Leitura#tarefas"), await copiado());
check("o botão não muda o texto do título (Navegação, âncoras)", (await ev(`document.getElementById('tarefas').textContent`)) === "Tarefas");

// --- imagem ampliada
await ev(`document.querySelector('.nota-corpo img').click()`); await sleep(200);
check("clicar na imagem amplia", await ev(`!!document.querySelector('dialog.imagem-ampliada[open] img')`));
check("…no tamanho real, limitado pela tela", await ev(`(() => { const i = document.querySelector('dialog.imagem-ampliada img'); return i.naturalWidth === 240 && Math.round(i.getBoundingClientRect().width) === 240; })()`));
await foto("leitura-imagem");
await ev(`document.querySelector('dialog.imagem-ampliada').click()`); await sleep(200);
check("clicar fecha", !(await ev(`!!document.querySelector('dialog.imagem-ampliada')`)));

// --- ordenar tabela (só na tela)
const coluna = (n) => ev(`[...document.querySelectorAll('.nota-corpo table tbody tr')].map(tr => tr.cells[${n}].textContent).join(',')`);
const th = (n) => ev(`document.querySelectorAll('.nota-corpo table th')[${n}].click()`);
await th(0);
check("ordenar texto (com acento)", (await coluna(0)) === "abacate,água,banana", await coluna(0));
await th(0);
check("de novo: decrescente", (await coluna(0)) === "banana,água,abacate", await coluna(0));
await th(0);
check("terceira vez: a ordem do arquivo", (await coluna(0)) === "banana,abacate,água", await coluna(0));
await th(1);
check("números como números (2,5 < 10 < 1.200)", (await coluna(1)) === "2,5,10,1.200", await coluna(1));
check("ordenar não grava", !arquivo("Leitura").includes("| abacate | 2,5 |\n| banana"));
await th(1); await th(1);

// --- prévias (mouse parado em cima)
const sobre = async (sel) => {
  const p = JSON.parse(await ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return JSON.stringify({x: r.left + 4, y: r.top + r.height / 2}); })()`));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
};
const longe = () => send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 700 });
await ev(`document.getElementById('centro').scrollTop = 0`); await sleep(200);
await sobre(".nota-corpo a.wikilink"); await sleep(900);
check("prévia do [[link]]: título e começo da nota", (await ev(`document.querySelector('.previa .previa-titulo')?.textContent ?? ''`)) === "Cálculo"
  && (await ev(`document.querySelector('.previa .previa-corpo')?.innerText.includes('Base para') ?? false`)));
await foto("leitura-previa");
await longe(); await sleep(500);
check("sair com o mouse esconde a prévia", !(await ev(`!!document.querySelector('.previa')`)));
await sobre(".nota-corpo .footnote-ref a"); await sleep(700);
check("prévia da nota de rodapé", (await ev(`document.querySelector('.previa')?.innerText ?? ''`)).includes("O texto da nota de rodapé"));
await longe(); await sleep(500);

// --- célula de tabela: clique duplo edita no lugar
const td = (r, c) => `document.querySelectorAll('.nota-corpo table tbody tr')[${r}].cells[${c}]`;
const duplo = async (sel) => {
  const p = JSON.parse(await ev(`(() => { const r = ${sel}.getBoundingClientRect(); return JSON.stringify({x: r.left + r.width / 2, y: r.top + r.height / 2}); })()`));
  for (const clickCount of [1, 2]) {
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", buttons: 1, clickCount });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", buttons: 0, clickCount });
  }
};
await duplo(td(0, 1)); await sleep(200);
check("clique duplo abre o campo da célula com o texto do arquivo", (await ev(`document.activeElement?.className`)) === "celula-campo" && (await ev(`document.activeElement.value`)) === "10");
await send("Input.insertText", { text: "12,90" });
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
check("Enter grava só aquela célula", await esperar(() => arquivo("Leitura").includes("| banana | 12,90 |")));
await sleep(1200);
await duplo(td(1, 0)); await sleep(200);
await send("Input.insertText", { text: "outra" });
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
await sleep(300);
check("Esc desiste", (await ev(`${td(1, 0)}.textContent`)) === "abacate" && arquivo("Leitura").includes("| abacate | 2,5 |"));
await foto("leitura-tabela");

// --- título do cabeçalho: renomear
await ev(`document.querySelector('.nota-titulo-botao').click()`); await sleep(300);
check("clicar no título abre Renomear", (await ev(`document.querySelector('#dialogo[open] h2')?.textContent ?? ''`)) === "Renomear nota");
await ev(`(() => { const c = document.querySelector('#dialogo[open] input'); c.focus(); c.select(); })()`);
await send("Input.insertText", { text: "Leitura Nova" });
await ev(`document.querySelector('#dialogo[open] form')?.requestSubmit()`);
check("renomeia e a aba segue", await esperar(async () => decodeURIComponent(await ev(`location.pathname`)) === "/nota/Leitura Nova"));
check("o arquivo tem o nome novo", await esperar(async () => { try { return arquivo("Leitura Nova").includes("# Leitura"); } catch { return false; } }));
await ir("/nota/Leitura Nova", 1500);

// --- clique duplo no texto: abre o editor com a palavra selecionada
// o retângulo da palavra "louça" (um Range sobre o texto), para o clique duplo cair nela
await duplo(`(() => { const li = [...document.querySelectorAll('.nota-corpo li.task-list-item')].find(l => l.textContent.includes('lavar')); const t = [...li.childNodes].find(n => n.nodeType === 3 && n.textContent.includes('louça')); const r = document.createRange(); const i = t.textContent.indexOf('louça'); r.setStart(t, i); r.setEnd(t, i + 5); return r; })()`);
check("abre o editor", await esperar(async () => (await ev(`location.search`)).includes("modo=editar") && (await ev(`!!document.querySelector('.cm-editor')`))));
await sleep(400);
const sel = await ev(`(() => { const s = getSelection(); return s.toString(); })()`);
const linhaCursor = await ev(`document.querySelector('.cm-activeLine')?.textContent ?? document.getSelection().anchorNode?.parentElement?.closest('.cm-line')?.textContent ?? ''`);
check("com o cursor na linha clicada", linhaCursor.includes("lavar a louça"), linhaCursor);
check("e a palavra clicada selecionada", sel.trim() === "louça", sel);
await foto("leitura-duplo");

fim();
rmSync(`${VAULT}/notas/Leitura.md`, { force: true });
rmSync(`${VAULT}/notas/Leitura Nova.md`, { force: true });
rmSync(`${VAULT}/anexos/leitura-teste.png`, { force: true });
