// Explorador: categorias, menu de contexto, diálogo, arrastar para mover, renomear e apagar.
// ALTERA o vault: rode com o dev.sh sobre o vault de exemplo e depois `scripts/dev.sh --limpar`.
import { abrir, sleep } from "./h.mjs";

const { send, ev, check, ir, foto, abas, fim } = await abrir(9352);
const B = "#arvore";
const centro = async (sel) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + Math.min(r.width / 2, 60), r.y + r.height / 2]; })()`);
const clique = async (x, y, button = "left") => {
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
};
const menuDe = async (sel) => { const [x, y] = await centro(sel); await clique(x, y, "right"); await sleep(150); };
const itens = () => ev(`[...document.querySelectorAll('#menu-contexto .menu-item span')].map(s => s.textContent)`);
const escolher = async (texto) => ev(`[...document.querySelectorAll('#menu-contexto .menu-item')].find(b => b.textContent.includes(${JSON.stringify(texto)})).click()`);
const digitarEOk = async (valor) => {
  await ev(`(() => { const c = document.getElementById('dialogo-campo'); c.value = ${JSON.stringify(valor)}; })()`);
  await ev(`document.getElementById('dialogo-ok').click()`);
  await sleep(700);
};

await ir("/");
await ev(`localStorage.clear(); sessionStorage.clear()`);
await ir("/");
check("pasta notas/ não aparece", await ev(`!document.querySelector('${B} [data-pasta="notas"]')`));

// nova pasta pelo menu do espaço vazio do explorador
await menuDe(`${B}`);
check("menu da raiz", JSON.stringify(await itens()) === JSON.stringify(["Nova nota aqui", "Nova pasta aqui"]), JSON.stringify(await itens()));
await escolher("Nova pasta aqui");
check("diálogo aberto", await ev(`document.getElementById('dialogo').open`));
await digitarEOk("Matemática");
check("pasta criada", await ev(`!!document.querySelector('${B} summary[data-categoria="Matemática"]')`));
check("pasta começa fechada", await ev(`!document.querySelector('${B} details[data-pasta="Matemática"]').open`));

// subpasta pelo menu da pasta
await menuDe(`${B} summary[data-categoria="Matemática"]`);
check("menu da pasta", (await itens()).join("|") === "Nova nota aqui|Nova pasta aqui|Renomear…|Filtrar por @Matemática|Apagar…", (await itens()).join("|"));
await escolher("Nova pasta aqui");
await digitarEOk("Cálculo");
check("subpasta criada", await ev(`!!document.querySelector('${B} summary[data-categoria="Matemática/Cálculo"]')`));
check("pasta mãe abre para mostrar a subpasta", await ev(`document.querySelector('${B} details[data-pasta="Matemática"]').open`));

// nome repetido: erro dentro do diálogo (menu da raiz pelo cabeçalho do explorador)
await menuDe("#explorador .painel-cab .barra-titulo");
await escolher("Nova pasta aqui");
await digitarEOk("Matemática");
check("erro mostrado no diálogo", await ev(`document.getElementById('dialogo').open && !document.getElementById('dialogo-erro').hidden`));
await ev(`document.querySelector('[data-dialogo-cancelar]').click()`);

// arrastar a nota Cálculo para Matemática/Cálculo
const arrastar = async (de, para) => ev(`(() => {
  const src = document.querySelector(${JSON.stringify(de)}), dst = document.querySelector(${JSON.stringify(para)});
  const dt = new DataTransfer();
  src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
  dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  const marcado = dst.classList.contains('alvo-soltar');
  dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  return marcado;
})()`);
check("alvo destacado ao arrastar", await arrastar(`${B} a[data-path="notas/Cálculo.md"]`, `${B} summary[data-categoria="Matemática/Cálculo"]`));
await sleep(800);
check("nota movida", await ev(`!!document.querySelector('${B} a[data-path="notas/Matemática/Cálculo/Cálculo.md"]')`));
await arrastar(`${B} a[data-path="notas/Álgebra Linear.md"]`, `${B} summary[data-categoria="Matemática"]`);
await arrastar(`${B} a[data-path="notas/Matemática.md"]`, `${B} summary[data-categoria="Matemática"]`);
await sleep(800);

// estado das pastas: lembrado na sessão do navegador (sessionStorage), não para sempre
await ir("/");
check("pastas abertas lembradas ao recarregar", await ev(`['Matemática', 'Matemática/Cálculo'].every(p => document.querySelector('${B} details[data-pasta="' + p + '"]').open)`));
await ev(`document.querySelector('${B} details[data-pasta="Matemática"] > summary').click()`);
await sleep(100);
await ir("/");
check("pasta fechada lembrada ao recarregar", await ev(`!document.querySelector('${B} details[data-pasta="Matemática"]').open && !localStorage.getItem('anko:pastas-abertas')`));
await ev(`document.querySelector('${B} details[data-pasta="Matemática"] > summary').click()`);
await sleep(100);

// ícone de pasta aberta / fechada (toda no laranja) e reticências
check("pasta aberta usa ícone aberto", await ev(`getComputedStyle(document.querySelector('${B} details[open] > summary .pasta-aberta')).display === 'block'`));
check("ícone aberto todo pintado", await ev(`(() => { const i = document.querySelector('${B} details[open] > summary .pasta-aberta'); const s = document.querySelector('#i-pasta-aberta'); return getComputedStyle(i).color === getComputedStyle(document.documentElement).getPropertyValue('--accent-bg').trim().replace(/^#e95420$/i, 'rgb(233, 84, 32)') && s.querySelectorAll('path')[1].getAttribute('fill') === 'currentColor'; })()`));
await ev(`document.querySelector('${B} details[data-pasta="Matemática/Cálculo"]').open = false`);
check("pasta fechada usa ícone fechado", await ev(`getComputedStyle(document.querySelector('${B} details[data-pasta="Matemática/Cálculo"] > summary .pasta-fechada')).display === 'block'`));
await ev(`document.querySelector('${B} details[data-pasta="Matemática/Cálculo"]').open = true`);
check("nome longo com reticências", await ev(`(() => { const n = document.querySelector('${B} a[data-path$="Transformada de Fourier.md"] .arvore-nome'); document.getElementById('explorador').style.width = '150px'; document.querySelector('.shell').style.setProperty('--w-esq','150px'); const r = getComputedStyle(n).textOverflow === 'ellipsis' && n.scrollWidth > n.clientWidth; document.querySelector('.shell').style.removeProperty('--w-esq'); document.getElementById('explorador').style.width=''; return r; })()`));
check("sem linhas de hierarquia", await ev(`getComputedStyle(document.querySelector('${B} .arvore-lista .arvore-lista')).boxShadow === 'none'`));

// filtro @categoria
await ev(`(() => { const f = document.getElementById('filtro'); f.value = '@calculo'; f.dispatchEvent(new Event('search', { bubbles: true })); })()`);
await sleep(700);
check("filtro @calculo", await ev(`[...document.querySelectorAll('${B} .arvore-item')].map(a => a.dataset.path).join() === 'notas/Matemática/Cálculo/Cálculo.md'`));
await ev(`(() => { const f = document.getElementById('filtro'); f.value = ''; f.dispatchEvent(new Event('search', { bubbles: true })); })()`);
await sleep(700);

// abrir a nota, renomear pelo menu: a aba acompanha
await ev(`document.querySelector('${B} a[data-path="notas/Matemática/Cálculo/Cálculo.md"]').click()`);
await sleep(900);
await foto("explorador-categorias");
await menuDe(`${B} a[data-path="notas/Matemática/Cálculo/Cálculo.md"]`);
check("menu da nota", (await itens()).join("|") === "Abrir|Abrir em nova aba|Abrir no Obsidian|Nova nota filha|Renomear…|Apagar…", (await itens()).join("|"));
await foto("explorador-menu");
await escolher("Renomear");
await digitarEOk("Cálculo I");
await sleep(600);
let a = await abas();
check("aba renomeada e URL nova", a.ativa === "Cálculo I" && a.url === "/nota/C%C3%A1lculo%20I", JSON.stringify(a));
check("link na nota mãe reescrito", await ev(`fetch('/nota/Matem%C3%A1tica').then(r => r.text()).then(t => t.includes('/nota/C%C3%A1lculo%20I'))`));

// apagar a pasta Matemática (com notas): diálogo destrutivo e abas fechadas
await menuDe(`${B} summary[data-categoria="Matemática"]`);
await escolher("Apagar");
check("diálogo destrutivo", await ev(`document.getElementById('dialogo-ok').classList.contains('destrutivo') && /3 nota/.test(document.getElementById('dialogo-texto').textContent)`), await ev(`document.getElementById('dialogo-texto').textContent`));
await foto("explorador-apagar");
await ev(`document.getElementById('dialogo-ok').click()`);
await sleep(900);
a = await abas();
check("pasta foi para a lixeira", await ev(`!document.querySelector('${B} summary[data-categoria="Matemática"]')`));
check("aba da nota apagada fechou", !a.t.includes("Cálculo I"), JSON.stringify(a));

// grafo com a mesma sintaxe
await ir("/grafo?q=%23mat", 3000);
check("grafo filtra por #mat", await ev(`document.getElementById('grafo-info').textContent.startsWith('0 notas') || document.getElementById('grafo-busca').value === '#mat'`));
fim();
