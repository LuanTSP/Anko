// Árvore da navegação: os títulos da nota (# a ######), aninhados pelo nível.

export interface Topico {
  id: string;
  texto: string;
  nivel: number;
}
export interface No extends Topico {
  filhos: No[];
}

export const NIVEL_MAXIMO = 6; // todos os níveis do markdown

/** Aninha os títulos pelo nível (um ### logo depois de um # fica sob o #). */
export function arvore(topicos: Topico[]): No[] {
  const raiz: No[] = [];
  const pilha: No[] = [];
  for (const t of topicos) {
    if (t.nivel > NIVEL_MAXIMO) continue;
    const no: No = { ...t, filhos: [] };
    while (pilha.length && pilha[pilha.length - 1].nivel >= t.nivel) pilha.pop();
    (pilha.length ? pilha[pilha.length - 1].filhos : raiz).push(no);
    pilha.push(no);
  }
  return raiz;
}

/** Título do markdown com a linha (1…) onde está, para o modo de edição. */
export interface TituloDoTexto extends Topico {
  linha: number;
}

/** Texto visível de um título: sem ênfase, código, e com [[link|texto]] / [texto](url) reduzidos ao texto. */
function limpar(t: string): string {
  return t
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|\*|_|~~|`)(.+?)\1/g, "$2")
    .trim();
}

/**
 * Títulos # a ###### do markdown (também os sublinhados com === / ---), fora de blocos de código
 * e de fórmulas $$. Os ids são só a ordem ("e0", "e1"…): valem enquanto o texto não muda.
 */
export function titulosDoTexto(doc: string): TituloDoTexto[] {
  const linhas = doc.split("\n");
  const r: TituloDoTexto[] = [];
  let cerca: string | null = null; // ``` ou ~~~ aberto
  let formula = false;
  linhas.forEach((l, i) => {
    const s = l.trim();
    const abre = /^(`{3,}|~{3,})/.exec(s);
    if (cerca) {
      if (abre && s.startsWith(cerca)) cerca = null;
      return;
    }
    if (abre) return void (cerca = abre[1]);
    if (s === "$$" || (s.startsWith("$$") && !s.slice(2).includes("$$"))) return void (formula = !formula);
    if (formula) return;
    if (/^ {0,3}#/.test(l)) {
      const m = /^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/.exec(l);
      if (m && m[1].length <= NIVEL_MAXIMO && m[2]) r.push({ id: "e" + r.length, texto: limpar(m[2]), nivel: m[1].length, linha: i + 1 });
      return;
    }
    // sublinhado (=== h1, --- h2): só um parágrafo de uma linha, depois de linha vazia
    const prox = linhas[i + 1];
    const antesVazia = i === 0 || linhas[i - 1].trim() === "";
    if (prox === undefined || !s || !antesVazia || /^([-*+]\s|>|\d+[.)]\s|\|)/.test(s)) return;
    if (/^ {0,3}=+\s*$/.test(prox)) r.push({ id: "e" + r.length, texto: limpar(s), nivel: 1, linha: i + 1 });
    else if (/^ {0,3}-+\s*$/.test(prox)) r.push({ id: "e" + r.length, texto: limpar(s), nivel: 2, linha: i + 1 });
  });
  return r;
}

/**
 * Qual título é o atual: o último cujo topo (`tops`, em px da tela; null = escondido) já passou do
 * `limite`. Se nenhum passou, o primeiro visível.
 */
export function indiceAtual(tops: (number | null)[], limite: number): number {
  let atual = -1;
  for (let i = 0; i < tops.length; i++) {
    const t = tops[i];
    if (t === null) continue;
    if (atual === -1 || t <= limite) atual = i;
    else break;
  }
  return atual;
}
