// Leitura interativa: liga, sobre o HTML que o servidor renderizou, o que funciona sem abrir o
// editor. O que muda o arquivo passa pela sessão de edição (`useEdicao`: corpoAtual/trocarCorpo), que
// grava e trata o conflito; as regras de texto estão em `leitura.ts`. Cada bloco traz `data-linha`
// (a linha de origem no corpo, ver core/render.py). Cliques delegados na raiz: o HTML pode mudar.
//
// - checkboxes: marcar grava o [x];
// - blocos de código: botão Copiar; fórmulas: clicar copia o LaTeX; títulos: ícone copia o link da seção;
// - imagens: clicar amplia;
// - [[links]] e notas de rodapé: prévia ao parar o mouse em cima (só com mouse);
// - tabelas: clicar no cabeçalho ordena (só na tela); clique duplo numa célula a edita no lugar;
// - clique duplo no texto: abre o editor com a palavra clicada selecionada.
import { api, dados } from "../../api/cliente";
import { queryClient } from "../../api/consultas";
import { urlNota } from "../../app/navegacao";
import { copiar } from "../../ui/copiar";
import { avisar } from "../../ui/dialogo";
import { renderizarMatematica } from "../../ui/Markdown";
import { alternarTarefa, compararCelulas, lerCelula, trocarCelula } from "./leitura";

export interface ContextoLeitura {
  /** A nota (para o link das seções). */
  slug: string;
  /** O texto atual da nota (vazio se ainda não carregou). */
  corpo: () => string;
  /** Troca o texto e grava já. */
  trocar: (corpo: string) => void;
  /** Abre o editor com o cursor na linha (e na palavra, se achar). */
  editarEm: (linha: number, palavra?: string) => void;
}

const MUDOU = "A nota mudou desde que foi aberta. Espere um instante para ela se atualizar e tente de novo.";
const ESPERA_PREVIA = 400;

const linhaDe = (el: Element): number | null => {
  const v = el.closest<HTMLElement>("[data-linha]")?.dataset.linha;
  return v === undefined ? null : Number(v);
};
const temSelecao = () => (window.getSelection()?.toString() ?? "") !== "";

function botao(classe: string, rotulo: string, icone: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = classe;
  b.setAttribute("aria-label", rotulo);
  b.title = rotulo;
  b.innerHTML = `<svg class="icone" aria-hidden="true"><use href="#i-${icone}"/></svg>`;
  return b;
}

/** O LaTeX de uma fórmula já renderizada pelo KaTeX (ele guarda a fonte no MathML). */
const latexDe = (el: Element) => el.querySelector('annotation[encoding="application/x-tex"]')?.textContent ?? null;

// ---------------------------------------------------------------- imagem ampliada
function ampliar(img: HTMLImageElement): void {
  const d = document.createElement("dialog");
  d.className = "imagem-ampliada";
  d.setAttribute("aria-label", img.alt || "Imagem");
  const grande = document.createElement("img");
  grande.src = img.currentSrc || img.src;
  grande.alt = img.alt;
  d.appendChild(grande);
  d.addEventListener("click", () => d.close()); // clicar em qualquer lugar fecha (Esc também, nativo)
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  d.showModal();
}

// ---------------------------------------------------------------- prévias
let cartao: HTMLElement | null = null;
let alvoPrevia: Element | null = null;
let timerMostrar = 0;
let timerEsconder = 0;

function esconderPrevia(): void {
  window.clearTimeout(timerMostrar);
  window.clearTimeout(timerEsconder);
  alvoPrevia = null;
  cartao?.remove();
  cartao = null;
}

function posicionarCartao(c: HTMLElement, junto: Element): void {
  const r = junto.getBoundingClientRect();
  const larg = c.offsetWidth;
  const alt = c.offsetHeight;
  const esquerda = Math.max(8, Math.min(r.left, window.innerWidth - larg - 8));
  const embaixo = r.bottom + 6 + alt <= window.innerHeight - 8;
  c.style.left = esquerda + "px";
  c.style.top = (embaixo ? r.bottom + 6 : Math.max(8, r.top - 6 - alt)) + "px";
}

function mostrarPrevia(junto: Element, titulo: string | null, html: string): void {
  cartao?.remove();
  const c = document.createElement("div");
  c.className = "previa";
  c.setAttribute("role", "tooltip");
  if (titulo) {
    const t = document.createElement("div");
    t.className = "previa-titulo";
    t.textContent = titulo;
    c.appendChild(t);
  }
  const corpo = document.createElement("div");
  corpo.className = "markdown previa-corpo";
  corpo.innerHTML = html;
  corpo.querySelectorAll("input").forEach((i) => (i.disabled = true));
  c.appendChild(corpo);
  renderizarMatematica(corpo);
  c.addEventListener("pointerenter", () => window.clearTimeout(timerEsconder));
  c.addEventListener("pointerleave", () => agendarEsconder());
  document.body.appendChild(c);
  posicionarCartao(c, junto);
  cartao = c;
}

function agendarEsconder(): void {
  window.clearTimeout(timerEsconder);
  timerEsconder = window.setTimeout(esconderPrevia, 200);
}

/** O começo de uma nota: os primeiros blocos do HTML, sem o "# título" (ele vai no topo do cartão). */
function comecoDaNota(html: string): string {
  const t = document.createElement("template");
  t.innerHTML = html;
  const blocos = [...t.content.children];
  if (blocos[0]?.tagName === "H1") blocos.shift();
  return blocos
    .slice(0, 4)
    .map((b) => b.outerHTML)
    .join("");
}

async function previaDoLink(a: HTMLAnchorElement): Promise<void> {
  const caminho = decodeURIComponent(new URL(a.href).pathname);
  if (!caminho.startsWith("/nota/")) return;
  const slug = caminho.slice("/nota/".length);
  const nota = await queryClient.fetchQuery({
    queryKey: ["nota", slug],
    queryFn: () => dados(api.GET("/api/notas/{slug}", { params: { path: { slug } } })),
    staleTime: 30_000,
  });
  if (alvoPrevia !== a) return; // o mouse já saiu
  const corpo = comecoDaNota(nota.html);
  mostrarPrevia(a, nota.titulo, corpo || '<p class="sutil">Nota vazia.</p>');
}

function previaDaNotaDeRodape(a: HTMLAnchorElement, raiz: HTMLElement): void {
  const id = decodeURIComponent(a.hash.slice(1));
  const item = id ? raiz.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`) : null;
  if (!item) return;
  const copia = item.cloneNode(true) as HTMLElement;
  copia.querySelectorAll(".footnote-backref").forEach((b) => b.remove());
  mostrarPrevia(a, null, copia.innerHTML);
}

// ---------------------------------------------------------------- tabelas
type Ordem = "ascending" | "descending" | "none";

function ordenarTabela(th: HTMLTableCellElement): void {
  const tabela = th.closest("table");
  const corpo = tabela?.tBodies[0];
  if (!tabela || !corpo) return;
  const linhas = [...corpo.rows];
  if (!tabela.dataset.ordenada) linhas.forEach((tr, i) => (tr.dataset.ordem = String(i))); // a ordem do arquivo
  tabela.dataset.ordenada = "1";
  const atual = (th.getAttribute("aria-sort") as Ordem | null) ?? "none";
  const proxima: Ordem = atual === "none" ? "ascending" : atual === "ascending" ? "descending" : "none";
  tabela.querySelectorAll("th[aria-sort]").forEach((x) => x.setAttribute("aria-sort", "none"));
  th.setAttribute("aria-sort", proxima);
  const col = th.cellIndex;
  const texto = (tr: HTMLTableRowElement) => tr.cells[col]?.textContent ?? "";
  const ordenadas =
    proxima === "none"
      ? linhas.sort((a, b) => Number(a.dataset.ordem) - Number(b.dataset.ordem))
      : linhas.sort((a, b) => (proxima === "ascending" ? 1 : -1) * compararCelulas(texto(a), texto(b)));
  corpo.append(...ordenadas);
}

// ---------------------------------------------------------------- célula de tabela
/** Troca o conteúdo de uma célula por um campo; Enter (ou sair dele) grava, Esc desiste. */
function editarCelula(td: HTMLTableCellElement, ctx: ContextoLeitura): void {
  const linha = linhaDe(td);
  const col = td.cellIndex;
  const fonte = linha === null ? null : lerCelula(ctx.corpo(), linha, col);
  if (linha === null || fonte === null) return avisar(MUDOU);
  const original = td.innerHTML;
  const campo = document.createElement("input");
  campo.className = "celula-campo";
  campo.value = fonte.replace(/\\\|/g, "|");
  campo.setAttribute("aria-label", "Conteúdo da célula");
  td.replaceChildren(campo);
  td.classList.add("editando");
  campo.focus();
  campo.select();
  let feito = false;
  const terminar = (gravar: boolean) => {
    if (feito) return;
    feito = true;
    td.classList.remove("editando");
    const valor = campo.value;
    if (!gravar || valor === fonte.replace(/\\\|/g, "|")) {
      td.innerHTML = original;
      return;
    }
    const novo = trocarCelula(ctx.corpo(), linha, col, valor);
    if (novo === null) {
      td.innerHTML = original;
      return avisar(MUDOU);
    }
    td.textContent = valor; // até o HTML do servidor voltar (com o markdown da célula renderizado)
    ctx.trocar(novo);
  };
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      terminar(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      terminar(false);
    }
  });
  campo.addEventListener("blur", () => terminar(true));
}

// ---------------------------------------------------------------- ligar
/** Liga a leitura interativa em `raiz` (o .markdown da nota). Devolve a função que desliga. */
export function ligarLeitura(raiz: HTMLElement, ctx: ContextoLeitura): () => void {
  const criados: Element[] = [];

  // botões que o cliente acrescenta (como as setas das dobras)
  raiz.querySelectorAll(":scope > pre").forEach((pre) => {
    const b = botao("copiar-codigo", "Copiar o código", "copiar");
    pre.appendChild(b);
    criados.push(b);
  });
  raiz.querySelectorAll<HTMLElement>(":scope > :is(h1, h2, h3, h4, h5, h6)[id]").forEach((h) => {
    const b = botao("link-secao", "Copiar o link desta seção", "link");
    b.dataset.secao = h.id;
    h.appendChild(b);
    criados.push(b);
  });
  raiz.querySelectorAll(".katex").forEach((k) => {
    if (latexDe(k)) k.setAttribute("title", "Clique para copiar o LaTeX");
  });
  raiz.querySelectorAll<HTMLTableCellElement>("table th").forEach((th) => {
    th.setAttribute("aria-sort", "none");
    th.title = "Ordenar por esta coluna";
  });

  const aoClicar = (e: MouseEvent) => {
    const alvo = e.target as Element;
    const copiarCodigo = alvo.closest(".copiar-codigo");
    if (copiarCodigo) {
      const pre = copiarCodigo.closest("pre");
      void copiar((pre?.querySelector("code") ?? pre)?.textContent ?? "", "Código copiado");
      return;
    }
    const linkSecao = alvo.closest<HTMLElement>(".link-secao");
    if (linkSecao) {
      e.preventDefault();
      void copiar(location.origin + urlNota(ctx.slug) + "#" + encodeURIComponent(linkSecao.dataset.secao ?? ""), "Link da seção copiado");
      return;
    }
    if (alvo.closest("a")) return; // links seguem o interceptador
    const formula = alvo.closest(".katex");
    if (formula && !temSelecao()) {
      const tex = latexDe(formula);
      if (tex) void copiar(tex, "LaTeX copiado");
      return;
    }
    if (alvo instanceof HTMLImageElement) {
      ampliar(alvo);
      return;
    }
    const th = alvo.closest<HTMLTableCellElement>("th");
    if (th && raiz.contains(th) && !temSelecao()) ordenarTabela(th);
  };

  // checkboxes: marcar/desmarcar grava o [x] no .md
  const aoMudar = (e: Event) => {
    const caixa = e.target;
    if (!(caixa instanceof HTMLInputElement) || !caixa.classList.contains("task-list-item-checkbox")) return;
    const linha = linhaDe(caixa);
    const novo = linha === null ? null : alternarTarefa(ctx.corpo(), linha, caixa.checked);
    if (novo === null) {
      caixa.checked = !caixa.checked;
      avisar(MUDOU);
      return;
    }
    ctx.trocar(novo);
  };

  // prévias: [[link]] (o começo da nota) e nota de rodapé (o texto dela); só com mouse
  const aoEntrar = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return; // no toque, o toque segue o link
    const a = (e.target as Element).closest<HTMLAnchorElement>("a.wikilink:not(.quebrado):not(.secao), .footnote-ref a");
    if (!a || a === alvoPrevia) return;
    esconderPrevia();
    alvoPrevia = a;
    timerMostrar = window.setTimeout(() => {
      if (a.closest(".footnote-ref")) previaDaNotaDeRodape(a, raiz);
      else void previaDoLink(a).catch(() => {});
    }, ESPERA_PREVIA);
  };
  const aoSair = (e: PointerEvent) => {
    if (!alvoPrevia || !(e.target as Element).closest?.("a")) return;
    if (e.relatedTarget instanceof Node && (alvoPrevia.contains(e.relatedTarget) || cartao?.contains(e.relatedTarget))) return;
    window.clearTimeout(timerMostrar);
    if (cartao) agendarEsconder();
    else alvoPrevia = null;
  };

  // clique duplo: numa célula, edita no lugar; no texto, abre o editor na palavra clicada
  const aoClicarDuasVezes = (e: MouseEvent) => {
    const alvo = e.target as Element;
    if (alvo.closest("a, button, input, img, .katex, .dobra, th, .celula-campo")) return;
    const td = alvo.closest<HTMLTableCellElement>("td");
    if (td && raiz.contains(td)) {
      window.getSelection()?.removeAllRanges();
      editarCelula(td, ctx);
      return;
    }
    const linha = linhaDe(alvo);
    if (linha === null) return;
    const palavra = window.getSelection()?.toString().trim() || undefined; // o navegador já selecionou a palavra
    ctx.editarEm(linha, palavra && !/\s/.test(palavra) ? palavra : undefined);
  };

  raiz.addEventListener("click", aoClicar);
  raiz.addEventListener("dblclick", aoClicarDuasVezes);
  raiz.addEventListener("change", aoMudar);
  raiz.addEventListener("pointerover", aoEntrar);
  raiz.addEventListener("pointerout", aoSair);
  window.addEventListener("scroll", esconderPrevia, true);
  return () => {
    raiz.removeEventListener("click", aoClicar);
    raiz.removeEventListener("dblclick", aoClicarDuasVezes);
    raiz.removeEventListener("change", aoMudar);
    raiz.removeEventListener("pointerover", aoEntrar);
    raiz.removeEventListener("pointerout", aoSair);
    window.removeEventListener("scroll", esconderPrevia, true);
    esconderPrevia();
    criados.forEach((b) => b.remove());
  };
}
