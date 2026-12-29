// Regras puras da leitura interativa: o que a leitura muda no texto da nota (o .md é a fonte da
// verdade). As linhas são as do corpo (sem o frontmatter), contadas a partir de 0: é o `data-linha`
// que o servidor põe nos blocos (core/render.py). Toda troca confere a linha antes e devolve null
// se ela não é o que se esperava (o texto mudou desde que o HTML foi feito): melhor avisar do que
// gravar no lugar errado.

// "- [ ] ", "* [x] ", "1. [ ] ", com recuo e dentro de citação ("> - [ ] ")
const TAREFA = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\])/;
const CERCA = /^[ \t]{0,3}(`{3,}|~{3,})/;

/** Marca (`marcar`) ou desmarca a tarefa da linha `linha`. */
export function alternarTarefa(corpo: string, linha: number, marcar: boolean): string | null {
  const linhas = corpo.split("\n");
  const atual = linhas[linha];
  if (atual === undefined) return null;
  const m = TAREFA.exec(atual);
  if (!m) return null;
  linhas[linha] = m[1] + (marcar ? "x" : " ") + atual.slice(m[1].length + 1);
  return linhas.join("\n");
}

/** Quantas tarefas a nota tem e quantas estão feitas (as de dentro de blocos de código não contam). */
export function contarTarefas(corpo: string): { feitas: number; total: number } {
  let feitas = 0;
  let total = 0;
  let cerca: string | null = null;
  for (const l of corpo.split("\n")) {
    const c = CERCA.exec(l);
    if (c) {
      if (cerca === null) cerca = c[1][0];
      else if (c[1][0] === cerca) cerca = null;
      continue;
    }
    if (cerca !== null) continue;
    const m = TAREFA.exec(l);
    if (!m) continue;
    total++;
    if (m[2] !== " ") feitas++;
  }
  return { feitas, total };
}

/** As células de uma linha de tabela markdown: [início, fim) do conteúdo de cada uma, respeitando `\|`. */
function celulas(linha: string): [number, number][] {
  const r: [number, number][] = [];
  let i = 0;
  while (i < linha.length && /\s/.test(linha[i])) i++;
  const comBarra = linha[i] === "|";
  let inicio = comBarra ? i + 1 : i;
  for (let k = inicio; k <= linha.length; k++) {
    const fim = k === linha.length;
    if (!fim && linha[k] === "\\") {
      k++;
      continue;
    }
    if (fim || (linha[k] === "|" && !dentroDeCodigo(linha, k))) {
      if (fim && comBarra && linha.slice(inicio).trim() === "") break; // depois da última barra
      r.push([inicio, k]);
      inicio = k + 1;
    }
  }
  return r;
}

/** `|` dentro de `código` não separa células (como no GitHub). */
function dentroDeCodigo(linha: string, pos: number): boolean {
  let n = 0;
  for (let i = 0; i < pos; i++) if (linha[i] === "`") n++;
  return n % 2 === 1;
}

/** O texto da célula `coluna` (0-based) da linha `linha`, sem os espaços em volta; null se não há. */
export function lerCelula(corpo: string, linha: number, coluna: number): string | null {
  const l = corpo.split("\n")[linha];
  if (l === undefined || !l.includes("|")) return null;
  const c = celulas(l)[coluna];
  return c ? l.slice(c[0], c[1]).trim() : null;
}

/** Troca o conteúdo de uma célula (o `|` do valor é escapado; o resto da linha fica igual). */
export function trocarCelula(corpo: string, linha: number, coluna: number, valor: string): string | null {
  const linhas = corpo.split("\n");
  const l = linhas[linha];
  if (l === undefined || !l.includes("|")) return null;
  const c = celulas(l)[coluna];
  if (!c) return null;
  const limpo = valor.replace(/\n/g, " ").trim().replace(/(?<!\\)\|/g, "\\|");
  linhas[linha] = l.slice(0, c[0]) + " " + limpo + " " + l.slice(c[1]);
  return linhas.join("\n");
}

/** Comparação para ordenar uma coluna: números como números (1.234,5 ou 1234.5), o resto pelo português; vazios no fim. */
export function compararCelulas(a: string, b: string): number {
  const va = a.trim();
  const vb = b.trim();
  if (!va || !vb) return va ? -1 : vb ? 1 : 0;
  const na = numero(va);
  const nb = numero(vb);
  if (na !== null && nb !== null) return na - nb;
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return va.localeCompare(vb, "pt-BR", { numeric: true, sensitivity: "base" });
}

function numero(s: string): number | null {
  const t = s.replace(/[R$%\s]/g, "");
  if (!/^[-+]?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  // pt-BR: vírgula decimal se houver vírgula depois do último ponto; "1.200" (grupos de 3) é milhar
  const br = t.lastIndexOf(",") > t.lastIndexOf(".") || /^[-+]?\d{1,3}(\.\d{3})+$/.test(t);
  const n = Number(br ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Onde pôr o cursor ao abrir o editor por um clique duplo: a palavra clicada, procurada a partir da
 * linha do bloco até o fim dele (linha em branco); sem ela, o começo da linha. Posições no texto inteiro.
 */
export function posicaoNoTexto(corpo: string, linha: number, palavra?: string): { de: number; ate: number } {
  const linhas = corpo.split("\n");
  const n = Math.max(0, Math.min(linha, linhas.length - 1));
  let inicio = 0;
  for (let i = 0; i < n; i++) inicio += linhas[i].length + 1;
  const p = palavra?.trim();
  if (p) {
    const inteira = new RegExp(`(?<![\\p{L}\\p{N}_])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "u");
    let pos = inicio;
    for (let i = n; i < linhas.length && (i === n || linhas[i].trim() !== ""); i++) {
      const m = inteira.exec(linhas[i]) ?? (linhas[i].includes(p) ? { index: linhas[i].indexOf(p) } : null);
      if (m) return { de: pos + m.index, ate: pos + m.index + p.length };
      pos += linhas[i].length + 1;
    }
  }
  return { de: inicio, ate: inicio };
}
