// Fumaça do cliente web sobre o vault de exemplo (tests/fixtures/vault, o padrão do
// scripts/dev.sh): abas, grafo, Cards, rolagem flutuante e painéis.
//   scripts/dev.sh --limpar   (em outro terminal)
//   node scripts/e2e/smoke.mjs
import { abrir, sleep } from "./h.mjs";
const { send, ev, check, ir, foto, abas, fim } = await abrir();
const explorar = (nome) => ev(`[...document.querySelectorAll('#arvore .arvore-item')].find(a => a.textContent.trim() === ${JSON.stringify(nome)}).click()`);
const atividade = (nome) => ev(`document.querySelector('.atividade[data-atividade=${nome}]').click()`);

await ir("/"); await ev(`localStorage.clear()`); await ir("/");
let s = await abas();
check("início: 1 aba e 3 atividades", s.t.length === 1 && (await ev(`document.querySelectorAll('.atividade[data-atividade]').length`)) === 3, JSON.stringify(s));

// abas
await explorar("Cálculo"); await sleep(1000);
s = await abas(); check("explorador reaproveita a aba Início", s.t.join("|") === "Cálculo" && s.conteudo === "Cálculo", JSON.stringify(s));
await explorar("Matemática"); await sleep(1000);
await explorar("Cálculo"); await sleep(1000);
s = await abas(); check("explorador abre outra aba e foca a já aberta", s.t.join("|") === "Cálculo|Matemática" && s.ativa === "Cálculo", JSON.stringify(s));
check("Navegação no painel direito", (await ev(`document.querySelector('#direita .barra-titulo').textContent`)) === "Navegação" && (await ev(`document.querySelectorAll('#direita .navegacao a').length`)) > 0);
check("título longo na Navegação vira reticências", await ev(`(() => {
  const t = document.querySelector('#direita .navegacao-texto'); const antes = t.textContent; t.textContent = 'Um título comprido '.repeat(8);
  const d = document.getElementById('direita'); const ok = t.scrollWidth > t.clientWidth && t.getBoundingClientRect().right <= d.getBoundingClientRect().right + 0.5;
  t.textContent = antes; return ok; })()`));

// grafo
await atividade("grafo"); await sleep(1800);
s = await abas(); check("grafo abre na aba dele", s.ativa === "Grafo" && s.atividade === "grafo" && (await ev(`!!document.querySelector('#grafo canvas')`)), JSON.stringify(s));
const emBranco = () => ev(`(() => { const d = document.getElementById('direita'); return d.querySelector('.barra-titulo').textContent === '' && d.querySelectorAll('a, input, nav, section').length === 0; })()`);
check("painel direito do grafo: busca e ilhas", (await ev(`document.querySelector('#direita .barra-titulo').textContent`)) === "Grafo"
  && (await ev(`!!document.getElementById('busca-grafo')`)) && (await ev(`document.querySelectorAll('#direita .ilha-item').length`)) > 0);
await ev(`(() => { const i = document.getElementById('busca-grafo'); i.value = '#mat'; i.dispatchEvent(new Event('input')); })()`); await sleep(1200);
check("busca do painel destaca (vai para a URL)", (await ev(`location.search`)) === "?q=%23mat" && (await ev(`document.querySelector('.painel-busca-resumo .contagem')?.textContent`)) === "4"); // Cálculo entra por #mat/calculo
await ev(`(() => { const i = document.getElementById('busca-grafo'); i.value = 'transfromada'; i.dispatchEvent(new Event('input')); })()`); await sleep(1200);
check("busca do grafo é aproximada", (await ev(`document.querySelector('.painel-busca-resumo .contagem')?.textContent`)) === "1");
await ev(`(() => { const i = document.getElementById('busca-grafo'); i.value = ''; i.dispatchEvent(new Event('input')); })()`); await sleep(800);
await ev(`document.querySelector('#direita .ilha-item').click()`); await sleep(300);
check("clicar numa ilha marca a ilha", await ev(`document.querySelector('#direita .ilha-item').classList.contains('ativo')`));
check("grafo começa na visão por notas", (await ev(`document.getElementById('grafo').dataset.visao`)) === "notas");
check("alternador com as três visões", (await ev(`[...document.querySelectorAll('.centro-grafo .alternador a')].map(a => a.textContent).join('|')`)) === "Notas|Categorias|Tags");
await ev(`document.querySelectorAll('.centro-grafo .alternador a')[1].click()`); await sleep(1200);
check("alternador troca para a visão por categorias", (await ev(`location.search`)) === "?visao=categorias"
  && (await ev(`document.getElementById('grafo').dataset.visao`)) === "categorias"
  && (await ev(`document.querySelector('.centro-grafo .alternador [aria-current=page]').textContent`)) === "Categorias");
s = await abas(); check("trocar a visão fica na mesma aba", s.ativa === "Grafo" && s.atividade === "grafo", JSON.stringify(s));
await ev(`document.querySelectorAll('.centro-grafo .alternador a')[2].click()`); await sleep(1500);
check("visão por tags", (await ev(`location.search`)) === "?visao=tags" && (await ev(`document.getElementById('grafo').dataset.visao`)) === "tags"
  && (await ev(`[...document.querySelectorAll('#direita .ilha-nome')].some(e => e.textContent.startsWith('#'))`)));

// cards: revisão
await atividade("cards"); await sleep(1200);
s = await abas(); check("Cards abre na aba dele", s.ativa === "Cards" && s.modo === "cards", JSON.stringify(s));
const id1 = await ev(`document.querySelector('#carta input[name=card_id]')?.value`);
check("painel direito em branco nos cards", await emBranco());
await ev(`document.querySelector('[data-mostrar]').click()`); await sleep(200);
await ev(`document.querySelector('form.respostas button[data-tecla="3"]').click()`); await sleep(1000);
const id2 = await ev(`document.querySelector('#carta input[name=card_id]')?.value`);
check("responder traz outro card", id1 && id1 !== id2, `${id1} -> ${id2}`);
check("progresso do dia na tela", await ev(`!!document.querySelector('.revisao-progresso [role=progressbar]')`));
await ev(`document.querySelector('.flashcard .flashcard-corpo').click()`); await sleep(200);
check("tocar no card mostra a resposta", await ev(`!!document.querySelector('.flashcard .verso') && !!document.querySelector('form.respostas')`));
for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "1", code: "Digit1", text: type === "keyDown" ? "1" : undefined, windowsVirtualKeyCode: 49 });
await sleep(1000);
const id3 = await ev(`document.querySelector('#carta input[name=card_id]')?.value`);
check("tecla 1 responde", id3 !== id2 && !(await ev(`!!document.querySelector('.flashcard .verso')`)), `${id2} -> ${id3}`);
await foto("smoke-cards");

// cards: só a revisão (os cards se criam na nota); nota: flashcards fora da leitura, seção e rodapé
check("aba Cards sem a lista de todos", !(await ev(`document.querySelector('#centro').innerText.includes('Todos os cards')`)));
await ev(`[...document.querySelectorAll('#abas .aba')].find(a => a.textContent.includes('Cálculo')).click()`); await sleep(1000);
check("leitura sem os cards; seção Flashcards com eles", !(await ev(`document.querySelector('#centro .nota-corpo').innerText.includes('::')`))
  && (await ev(`document.querySelectorAll('#centro #flashcards .flashcard-item').length`)) > 0
  && (await ev(`!!document.querySelector('#centro .nota-props a[href="#flashcards"]')`)));
check("rodapé com Liga para / Ligada por, sem pai/filho e sem Obsidian", (await ev(`[...document.querySelectorAll('#centro .nota-rodape .painel-secao')].map(h => h.firstChild.textContent.trim()).join('|')`)) === "Liga para|Ligada por"
  && (await ev(`document.querySelectorAll('#centro .nota-rodape a.ligacao').length`)) > 0 && !/obsidian|pai|filha/i.test(await ev(`document.querySelector('#centro .nota-rodape').innerText`)));

// rolagem flutuante e painéis
check("explorador: só a árvore rola", await ev(`getComputedStyle(document.getElementById('explorador')).overflowY === 'hidden' && getComputedStyle(document.getElementById('arvore')).overflowY === 'auto'`));
check("sem barra de rolagem nativa no centro", (await ev(`(() => { const c = document.getElementById('centro'); return c.offsetWidth - c.clientWidth; })()`)) === 0);
const div = await ev(`(() => { const r = document.querySelector('.divisoria[data-lado=esq]').getBoundingClientRect(); return JSON.stringify({x: r.left + 2, y: 400}); })()`).then(JSON.parse);
const mouse = (type, x, y, buttons = 0) => send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", clickCount: 1, buttons });
await mouse("mouseMoved", div.x, div.y); await mouse("mousePressed", div.x, div.y, 1);
for (let i = 1; i <= 8; i++) { await mouse("mouseMoved", div.x - (div.x - 60) * i / 8, div.y, 1); await sleep(20); }
await mouse("mouseReleased", 60, div.y); await sleep(300);
check("arrastar a divisória até a borda fecha o explorador", await ev(`document.body.classList.contains('sem-esq') && document.getElementById('explorador').offsetWidth === 0`));
await ev(`document.querySelector('.divisoria[data-lado=esq]').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}))`); await sleep(200);
// a barra flutuante só aparece ao rolar (o mouse perto da borda não a mostra)
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 360, deviceScaleFactor: 1, mobile: false }); await sleep(400);
const borda = await ev(`(() => { const r = document.getElementById('centro').getBoundingClientRect(); return JSON.stringify({x: r.right - 6, y: r.top + r.height / 2}); })()`).then(JSON.parse);
const polegarVisivel = () => ev(`[...document.querySelectorAll('.rolagem-polegar.rolagem-y')].some(t => t.classList.contains('visivel'))`);
await mouse("mouseMoved", borda.x - 40, borda.y); await mouse("mouseMoved", borda.x, borda.y); await sleep(300);
check("mouse perto da borda não mostra a barra de rolagem", !(await polegarVisivel()));
await ev(`document.getElementById('centro').scrollBy(0, 80)`); await sleep(150);
check("rolar mostra a barra de rolagem", await polegarVisivel());
// arrastar o polegar rola o centro (no máximo uma vez por quadro) sem mexer no <body> nem selecionar texto
const polegar = await ev(`(() => { const r = [...document.querySelectorAll('.rolagem-polegar.rolagem-y.visivel')].find(t => t.getBoundingClientRect().left > document.getElementById('centro').getBoundingClientRect().left).getBoundingClientRect(); return JSON.stringify({x: r.left + r.width / 2, y: r.top + 4}); })()`).then(JSON.parse);
const rolagem0 = await ev(`document.getElementById('centro').scrollTop`);
await mouse("mouseMoved", polegar.x, polegar.y);
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: polegar.x, y: polegar.y, button: "left", buttons: 1, clickCount: 1 });
for (let i = 1; i <= 6; i++) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: polegar.x, y: polegar.y + i * 5, button: "left", buttons: 1 });
await sleep(100);
check("arrastar o polegar rola o centro", (await ev(`document.getElementById('centro').scrollTop`)) > rolagem0);
check("arrastando, nada muda no <body> e nada fica selecionado", (await ev(`document.body.className.includes('rolagem')`)) === false && (await ev(`String(getSelection())`)) === "");
check("o polegar acompanha a rolagem (transform)", await ev(`/translate/.test([...document.querySelectorAll('.rolagem-polegar.rolagem-y.arrastando')][0]?.style.transform ?? '')`));
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: polegar.x, y: polegar.y + 30, button: "left", buttons: 0, clickCount: 1 });
await mouse("mouseMoved", borda.x - 300, borda.y); await sleep(1300);
check("a barra some depois de parar de rolar", !(await polegarVisivel()));
await ev(`document.getElementById('centro').scrollTo(0, 0)`);
await send("Emulation.clearDeviceMetricsOverride"); await sleep(300);

// persistência
await send("Page.reload"); await sleep(1500);
s = await abas(); check("recarregar mantém as abas", s.t.length === 4 && s.ativa === "Cálculo", JSON.stringify(s));
fim();
