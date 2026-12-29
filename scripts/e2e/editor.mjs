// Editor de notas: modos Ler/Editar, gravação automática, conflito, autocompletar, menu, tags,
// imagens e seções recolhíveis no modo leitura.
// ALTERA o vault: rode com o dev.sh sobre o vault de exemplo e depois `scripts/dev.sh --limpar`.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { abrir, sleep } from "./h.mjs";

const VAULT = process.env.ANKO_VAULT_DIR || "dev/vault";
const { send, ev, check, ir, foto, fim } = await abrir(9356);
const CODIGOS = { Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38 };
const tecla = async (key, mods = 0, code = key) => {
  for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code, modifiers: mods, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : (CODIGOS[key] ?? 0) });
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

// --- autocompletar: [[ sugere notas, ![[ imagens, # tags
await irParaFim();
await tecla("Enter"); await tecla("Enter");
await digitar("Ver "); await digitar("["); await digitar("["); await digitar("Cálc");
await sleep(700);
const sugestoes = await ev(`[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(li => li.textContent)`);
check("[[ sugere notas", sugestoes.some((t) => t.startsWith("Cálculo")), JSON.stringify(sugestoes));
await foto("editor-autocompletar");
await tecla("Enter"); await sleep(300);
let doc = await ev(`document.querySelector('.cm-content').innerText`);
check("aceitar fecha o link sem duplicar ]]", doc.includes("Ver [[Cálculo]]") && !doc.includes("]]]]"), doc.slice(-40));
await digitar(" e #revis"); await sleep(700);
check("# sugere tags", (await ev(`[...document.querySelectorAll(".cm-tooltip-autocomplete li")].map(li => li.textContent)`)).some((t) => t.startsWith("revisar")));
await tecla("Escape");
await digitar(" "); await digitar("!"); await digitar("["); await digitar("["); await sleep(700);
check("![[ sugere imagens", (await ev(`[...document.querySelectorAll('.cm-tooltip-autocomplete li')].map(li => li.textContent)`)).includes("espectro.png"));
await tecla("Escape");
await tecla("End");

// --- colar uma imagem envia para anexos/ e insere ![[...]]
await ev(`(() => {
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
  const dt = new DataTransfer(); dt.items.add(new File([png], 'image.png', { type: 'image/png' }));
  document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
})()`);
await sleep(1200);
doc = await ev(`document.querySelector('.cm-content').innerText`);
const colada = /!\[\[(colado-[\d-]+\.png)\]\]/.exec(doc);
check("colar imagem insere o anexo", !!colada, doc.slice(-60));
check("o anexo existe no servidor", colada ? (await ev(`fetch('/arquivo/${colada?.[1]}').then(r => r.status)`)) === 200 : false);
await tecla("s", CTRL, "KeyS"); await sleep(800);

// --- tags: digitar no campo do cabeçalho acrescenta, × remove (gravam no YAML)
check("cabeçalho da nota com título e propriedades", await ev(`!!document.querySelector('.nota-cabecalho .nota-titulo') && document.querySelectorAll('.nota-cabecalho .nota-prop').length >= 3`));
await ev(`document.querySelector('.tag-nova').focus()`);
await digitar("Editada");
await tecla("Enter"); await sleep(1200);
check("digitar no campo acrescenta a tag no cabeçalho", (await fonte("Receitas")).tags_yaml.includes("editada") && /^---\ntags:\n- editada\n---\n/.test(arquivo("Receitas")), arquivo("Receitas").slice(0, 40));
await tecla("e", CTRL, "KeyE"); await sleep(1200);
check("etiqueta aparece no modo leitura", await ev(`!!document.querySelector('.tag-yaml [data-tag=editada]')`));
await ev(`document.querySelector('.tag-yaml [data-tag=editada]').parentElement.querySelector('.tag-remover').click()`); await sleep(1200);
check("× remove a tag (também no modo leitura)", !(await fonte("Receitas")).tags_yaml.includes("editada") && !(await ev(`!!document.querySelector('.tag-yaml [data-tag=editada]')`)));
await foto("editor-tags");

// --- menu de botão direito e atalhos
await tecla("e", CTRL, "KeyE"); await sleep(1200); // volta a editar
const ondeTexto = (txt) => ev(`(() => {
  const w = document.createTreeWalker(document.querySelector('.cm-content'), NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode()); ) { const i = n.data.indexOf(${JSON.stringify(txt)}); if (i >= 0) {
    const r = document.createRange(); r.setStart(n, i + 1); r.setEnd(n, i + 2); const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } }
  return null; })()`);
const direito = async ({ x, y }) => {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", clickCount: 1 });
  await sleep(300);
};
const itensMenu = () => ev(`[...document.querySelectorAll('#menu-contexto > .menu-item .menu-rotulo')].map(s => s.textContent)`);
const clicarItem = (rotulo, sub = false) => ev(`[...document.querySelectorAll('#menu-contexto ${sub ? ".submenu" : ""} .menu-item')].find(b => b.querySelector('.menu-rotulo').textContent === ${JSON.stringify(rotulo)}).click()`);
await irParaFim();
await digitar("\n\nPalavraforte e outra.");
await direito(await ondeTexto("Palavraforte"));
check("botão direito abre o menu", await ev(`!document.getElementById('menu-contexto').hidden`));
const noMenu = await itensMenu();
check("menu tem os comandos", ["Colar", "Negrito", "Título", "Link para nota", "Inserir"].every((r) => noMenu.includes(r)), JSON.stringify(noMenu));
await foto("editor-menu");
await clicarItem("Negrito"); await sleep(200);
let conteudo = await ev(`document.querySelector(".cm-content").innerText`);
check("Negrito envolve a palavra sob o cursor", conteudo.includes("**Palavraforte** e outra."), conteudo.slice(-40));
check("o foco volta para o texto", await ev(`document.activeElement.classList.contains('cm-content')`));
await tecla("b", CTRL, "KeyB"); await sleep(200);
check("Ctrl+B desfaz o negrito", (await ev(`document.querySelector('.cm-content').innerText`)).includes("\nPalavraforte e outra."));
await irParaFim();
await direito(await ondeTexto("outra"));
const inserirXY = await ev(`(() => { const b = [...document.querySelectorAll('#menu-contexto .menu-item')].find(b => b.textContent.includes('Inserir')).getBoundingClientRect(); return { x: b.left + 30, y: b.top + b.height / 2 }; })()`);
await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...inserirXY }); // passar o mouse abre o submenu
await sleep(300);
check("submenu Inserir abre", (await ev(`[...document.querySelectorAll('#menu-contexto .submenu .menu-rotulo')].map(s => s.textContent)`)).includes("Tabela"));
await foto("editor-submenu");
await clicarItem("Tabela", true); await sleep(200);
conteudo = await ev(`document.querySelector(".cm-content").innerText`);
check("Inserir › Tabela cria a tabela", conteudo.includes("| Coluna 1 | Coluna 2 | Coluna 3 |"));
await direito(await ondeTexto("Coluna 2"));
const naTabela = await itensMenu();
check("itens de tabela no menu", naTabela.includes("Formatar tabela") && naTabela.includes("Adicionar linha"), JSON.stringify(naTabela));
await clicarItem("Adicionar linha"); await sleep(200);
check("Adicionar linha", ((await ev(`document.querySelector('.cm-content').innerText`)).match(/^\|/gm) ?? []).length === 4);
await direito(await ondeTexto("Farinha"));
check("sobre um [[link]]: Abrir", (await itensMenu()).includes("Abrir “Farinha”"), JSON.stringify(await itensMenu()));
await tecla("Escape"); await sleep(200);
check("Esc fecha o menu", await ev(`document.getElementById('menu-contexto').hidden`));
await ev(`document.querySelector('.botao-formatar').click()`); await sleep(300);
check("botão Aa abre o mesmo menu", (await itensMenu()).includes("Negrito"));
await tecla("Escape");
await tecla("s", CTRL, "KeyS"); await sleep(800);
check("tudo gravado", arquivo("Receitas").includes("| Coluna 1 | Coluna 2 | Coluna 3 |"));

// --- modo leitura: seções e sublistas recolhíveis (lembradas na sessão); âncora abre a seção
writeFileSync(`${VAULT}/notas/Tipografia.md`, [
  "# Tipografia", "", "Texto de abertura com `código` e $e^{i\\pi}+1=0$.", "",
  "## Listas", "", "- um", "  - um.a", "  - um.b", "- dois", "", "1. primeiro", "2. segundo", "", "- [ ] a fazer", "- [x] feito", "",
  "### Detalhe", "", "Parágrafo dentro do detalhe.", "",
  "#### Quarto", "", "Texto do quarto.", "", "##### Quinto", "", "Texto do quinto.", "", "###### Sexto", "", "Texto do sexto.", "",
  "## Tabela", "", "| Nome | Valor |", "| ---- | ----: |", "| a | 1 |", "| b | 22 |", "| c | 333 |", "",
  "> Uma citação com **ênfase**.", "", "```", "bloco de código", "```", "", "$$", "\\int_0^1 x\\,dx = \\tfrac12", "$$", "",
  "---", "", "Com nota de rodapé.[^1]", "", "[^1]: A nota.", "",
  ...Array.from({ length: 30 }, (_, i) => `Parágrafo de enchimento ${i + 1}.\n`), // dá rolagem depois da Tabela
].join("\n"));
await sleep(1500); // o vigia do vault indexa
await ir("/nota/Tipografia", 1500);
check("títulos ganham seta", (await ev(`document.querySelectorAll('.markdown > :is(h1,h2,h3) > .dobra').length`)) === 4);
check("item com sublista ganha seta", (await ev(`document.querySelectorAll('.markdown li > .dobra').length`)) === 1);
await foto("leitura-tipografia");
// painel direito: Navegação em árvore (#, ##, ###), o atual na cor de destaque
check("painel se chama Navegação", (await ev(`document.querySelector('#direita .barra-titulo').textContent`)) === "Navegação");
check("níveis 4 a 6 aparecem, aninhados e com o ícone do nível", await ev(`(() => {
  const a = (t) => [...document.querySelectorAll('#direita .navegacao a')].find((x) => x.textContent === t);
  const pai = (t) => a(t)?.closest('ul').closest('li').querySelector(':scope > .navegacao-linha > a');
  const icone = (t) => a(t)?.querySelector('use').getAttribute('href');
  return pai('Sexto') === a('Quinto') && pai('Quinto') === a('Quarto') && pai('Quarto') === a('Detalhe')
    && icone('Quarto') === '#i-h4' && icone('Quinto') === '#i-h5' && icone('Sexto') === '#i-h6'; })()`));
check("árvore: ### dentro do ##, ## dentro do #", await ev(`(() => {
  const a = (t) => [...document.querySelectorAll('#direita .navegacao a')].find((x) => x.textContent === t);
  return a('Detalhe').closest('ul').closest('li').querySelector(':scope > .navegacao-linha > a') === a('Listas')
    && a('Listas').closest('ul').closest('li').querySelector(':scope > .navegacao-linha > a') === a('Tipografia'); })()`));
const atualNav = () => ev(`document.querySelector('#direita .navegacao a.ativo')?.textContent ?? null`);
check("no topo, o atual é o primeiro título", (await atualNav()) === "Tipografia");
await ev(`(() => { const c = document.getElementById('centro'); c.scrollTop = document.getElementById('detalhe').getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop - 10; })()`); await sleep(400);
check("rolar até o Detalhe (###) muda o atual", (await atualNav()) === "Detalhe", await atualNav());
await ev(`document.getElementById('centro').scrollTop = 1e6`); await sleep(400);
check("no fim da nota, o atual é o último título", (await atualNav()) === "Tabela", await atualNav());
check("o atual está na cor de destaque", await ev(`(() => { const a = document.querySelector('#direita .navegacao a.ativo'); const t = document.createElement('span'); t.style.color = 'var(--accent)'; document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return getComputedStyle(a).color === c; })()`));
await foto("navegacao");
// ramos recolhíveis (hierárquico), lembrados na sessão
const navA = (t) => `[...document.querySelectorAll('#direita .navegacao a')].find((x) => x.textContent === ${JSON.stringify(t)})`;
const seta = (t) => ev(`${navA(t)}.closest('.navegacao-linha').querySelector('button.navegacao-dobra').click()`);
const mostra = (t) => ev(`!!${navA(t)}`);
check("só quem tem subtópicos tem seta", (await ev(`document.querySelectorAll('#direita button.navegacao-dobra').length`)) === 5);
await seta("Quarto"); await sleep(150);
check("recolher Quarto esconde Quinto e Sexto", !(await mostra("Quinto")) && !(await mostra("Sexto")) && (await mostra("Quarto")));
await seta("Listas"); await sleep(150);
check("recolher Listas esconde todos os níveis abaixo", !(await mostra("Detalhe")) && !(await mostra("Quarto")) && (await mostra("Tabela")));
await seta("Listas"); await sleep(150);
check("abrir Listas mostra Detalhe e Quarto, mas Quarto continua recolhido", (await mostra("Detalhe")) && (await mostra("Quarto")) && !(await mostra("Quinto")));
await seta("Quarto"); await sleep(150);
check("abrir Quarto de novo mostra Quinto e Sexto", (await mostra("Quinto")) && (await mostra("Sexto")));
await seta("Listas"); await sleep(150);
await ev(`(() => { const c = document.getElementById('centro'); c.scrollTop = document.getElementById('sexto').getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop - 10; })()`); await sleep(400);
check("atual escondido num ramo recolhido: o ramo fica marcado", (await atualNav()) === "Listas", await atualNav());
check("recolhido fica salvo na sessão", (await ev(`sessionStorage.getItem('anko:navegacao:Tipografia')`)) === JSON.stringify(["Tipografia/Listas"]));
await foto("navegacao-recolhida");
await seta("Listas"); await sleep(150);
await ev(`document.getElementById('centro').scrollTop = 0`); await sleep(300);
await ev(`document.querySelector('#listas > .dobra').click()`); await sleep(150);
const visivel = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.offsetParent !== null; })()`);
check("recolher ## Listas esconde a seção (e o ### dentro)", !(await visivel(".markdown ul")) && !(await visivel("#detalhe")) && (await visivel("#tabela")));
await ev(`document.querySelector('#tabela').scrollIntoView()`);
check("recolhido fica salvo na sessão", (await ev(`sessionStorage.getItem('anko:dobras:Tipografia')`)).includes("listas"));
await ir("/nota/Tipografia", 1500);
check("ao voltar continua recolhido", !(await visivel("#detalhe")));
await foto("leitura-recolhida");
await ev(`[...document.querySelectorAll('#direita a')].find(a => a.textContent.trim() === 'Detalhe').click()`); await sleep(800);
check("tópico de uma seção recolhida abre a seção", await visivel("#detalhe"));
await ev(`document.querySelector('.markdown li.dobravel > .dobra').click()`); await sleep(150);
check("recolher item esconde a sublista", !(await ev(`[...document.querySelectorAll('.markdown li li')].some(li => li.offsetParent)`)));
// --- Navegação também no modo de edição (títulos do texto, ao vivo)
await ev(`sessionStorage.clear()`);
await ir("/nota/Tipografia?modo=editar", 2000);
const navTextos = () => ev(`[...document.querySelectorAll('#direita .navegacao a')].map(a => a.textContent)`);
await ev(`sessionStorage.setItem('anko:navegacao:Tipografia', JSON.stringify(['Tipografia/Listas/Detalhe/Quarto']))`);
await ir("/nota/Tipografia?modo=editar", 2000);
check("edição: o recolhido da leitura vale aqui", !(await navTextos()).includes("Quinto") && (await navTextos()).includes("Quarto"), JSON.stringify(await navTextos()));
await ev(`sessionStorage.removeItem('anko:navegacao:Tipografia')`);
await ir("/nota/Tipografia?modo=editar", 2000);
check("edição: a mesma árvore no painel", JSON.stringify(await navTextos()) === JSON.stringify(["Tipografia", "Listas", "Detalhe", "Quarto", "Quinto", "Sexto", "Tabela"]), JSON.stringify(await navTextos()));
check("edição: no topo, o atual é o primeiro", (await atualNav()) === "Tipografia");
await irParaFim();
await digitar("\n\n## Seção nova");
await sleep(400);
check("edição: título digitado aparece na hora", (await navTextos()).includes("Seção nova"), JSON.stringify(await navTextos()));
await ev(`[...document.querySelectorAll('#direita .navegacao a')].find(a => a.textContent === 'Detalhe').click()`); await sleep(500);
check("edição: clicar leva o cursor para o título", await ev(`(() => { const s = getSelection(); const l = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement).closest('.cm-line'); return !!l && l.textContent === '### Detalhe'; })()`));
check("edição: e rola até ele, perto do topo", await ev(`(() => { const l = [...document.querySelectorAll('.cm-line')].find(x => x.textContent === '### Detalhe'); const d = l.getBoundingClientRect().top - document.getElementById('centro').getBoundingClientRect().top; return d > 20 && d < 80; })()`));
check("edição: o atual passa a ser o título clicado", (await atualNav()) === "Detalhe", await atualNav());
await foto("navegacao-edicao");
await ev(`document.getElementById('centro').scrollTop = 0`); await sleep(400);
check("edição: rolar ao topo volta o atual", (await atualNav()) === "Tipografia", await atualNav());
await tecla("e", CTRL, "KeyE"); await sleep(1200);
check("de volta à leitura, o painel segue funcionando", (await navTextos()).includes("Seção nova") && (await atualNav()) === "Tipografia", JSON.stringify(await navTextos()));

// prévia do LaTeX: com o cursor numa fórmula, ela aparece desenhada embaixo; o código continua visível
await tecla("e", CTRL, "KeyE"); await sleep(1200);
await irParaFim();
await tecla("Enter"); await tecla("Enter");
await digitar("Seja $\\mathbb{N$"); // fechada, mas com erro (falta o })
await tecla("ArrowLeft");
await sleep(300);
const previa = () => ev(`(() => { const p = document.querySelector('.cm-previa-latex'); return p ? { erro: p.classList.contains('erro'), bloco: p.classList.contains('bloco'), katex: !!p.querySelector('.katex'), texto: p.textContent } : null; })()`);
check("fórmula com erro: a prévia mostra o erro", (await previa())?.erro === true, JSON.stringify(await previa()));
await digitar("}");
await sleep(200);
check("corrigida, a prévia desenha", (await previa())?.katex === true, JSON.stringify(await previa()));
await tecla("End"); await digitar(" o conjunto"); // sai da fórmula: a prévia some
await sleep(200);
check("cursor fora da fórmula: sem prévia", (await previa()) === null);
await tecla("ArrowLeft"); for (let i = 0; i < 13; i++) await tecla("ArrowLeft");
await sleep(200);
check("cursor dentro: a prévia desenha a fórmula (inline)", (await previa())?.katex === true && !(await previa()).bloco, JSON.stringify(await previa()));
check("o código continua visível no editor", (await ev(`document.querySelector('.cm-content').innerText`)).includes("$\\mathbb{N}$"));
await irParaFim();
await tecla("Enter"); await tecla("Enter");
await digitar("$$\n\\int_0^1 x\\,dx\n$$");
await tecla("ArrowUp");
await sleep(200);
check("bloco $$: prévia centrada, depois do $$ de fechar", (await previa())?.bloco === true && (await previa()).katex
  && (await ev(`document.querySelector('.cm-previa-latex').previousElementSibling?.textContent`)) === "$$");
await foto("editor-previa-latex");
check("a prévia não entra no arquivo", await (async () => { await sleep(1500); return !arquivo("Tipografia").includes("katex"); })());
await tecla("e", CTRL, "KeyE"); await sleep(800);

await ev(`sessionStorage.clear()`);
rmSync(`${VAULT}/notas/Tipografia.md`);

fim();
