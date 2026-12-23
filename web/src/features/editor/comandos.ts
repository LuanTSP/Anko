// Comandos de formatação do editor como funções puras: (texto, seleção) -> (texto, seleção).
// Testados no vitest; o editor aplica só o trecho que mudou (aplicar.ts), para o desfazer ficar limpo.

export interface Trecho {
  doc: string;
  /** Início e fim da seleção (de <= ate). Com de === ate é o cursor. */
  de: number;
  ate: number;
}

const inicioLinha = (doc: string, pos: number) => doc.lastIndexOf("\n", pos - 1) + 1;
const fimLinha = (doc: string, pos: number) => {
  const i = doc.indexOf("\n", pos);
  return i < 0 ? doc.length : i;
};
const ehPalavra = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c);

/** A palavra sob o cursor (vazia se o cursor não está numa palavra). */
function palavra(t: Trecho): [number, number] {
  let a = t.de;
  let b = t.ate;
  if (a !== b) return [a, b];
  while (ehPalavra(t.doc[a - 1])) a--;
  while (ehPalavra(t.doc[b])) b++;
  return [a, b];
}

/** Quantos `c` seguidos a partir de `i`, andando `passo`. */
function correr(doc: string, i: number, passo: 1 | -1, c: string): number {
  let k = 0;
  while (doc[i + k * passo] === c) k++;
  return k;
}

/** Negrito, itálico, riscado, código: envolve (ou desfaz) a seleção ou a palavra sob o cursor. */
export function envolver(t: Trecho, marca: string): Trecho {
  const [a, b] = palavra(t);
  const n = marca.length;
  const { doc } = t;
  // já envolvido por fora da seleção: **[texto]** (para *, só conta se a sequência de * for ímpar:
  // em **texto** o itálico não está ligado)
  const envolto =
    marca === "*" ? correr(doc, a - 1, -1, "*") % 2 === 1 && correr(doc, b, 1, "*") % 2 === 1 : doc.slice(a - n, a) === marca && doc.slice(b, b + n) === marca;
  if (envolto) {
    return { doc: doc.slice(0, a - n) + doc.slice(a, b) + doc.slice(b + n), de: a - n, ate: b - n };
  }
  // a seleção inclui as marcas: [**texto**]
  const sel = doc.slice(a, b);
  if (sel.length >= 2 * n && sel.startsWith(marca) && sel.endsWith(marca)) {
    const dentro = sel.slice(n, -n);
    return { doc: doc.slice(0, a) + dentro + doc.slice(b), de: a, ate: a + dentro.length };
  }
  return { doc: doc.slice(0, a) + marca + sel + marca + doc.slice(b), de: a + n, ate: b + n };
}

type Prefixo = "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "normal" | "lista" | "numerada" | "tarefa" | "citacao";
const ehTitulo = (t: Prefixo) => /^h[1-6]$/.test(t);
const REGEX_MARCA = /^(\s*)(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)?/;

/** Título, lista, tarefa, citação nas linhas da seleção. Repetir o mesmo comando desfaz. */
export function prefixar(t: Trecho, tipo: Prefixo): Trecho {
  const ini = inicioLinha(t.doc, t.de);
  const fim = fimLinha(t.doc, t.ate);
  const linhas = t.doc.slice(ini, fim).split("\n");
  const marcaDe = (tipo: Prefixo, i: number) =>
    ehTitulo(tipo) ? "#".repeat(Number(tipo[1])) + " " : ({ normal: "", lista: "- ", numerada: `${i + 1}. `, tarefa: "- [ ] ", citacao: "> " } as Record<string, string>)[tipo];
  const tem = (l: string, tipo: Prefixo) => {
    const m = REGEX_MARCA.exec(l)![2] ?? "";
    if (ehTitulo(tipo)) return m.trim() === "#".repeat(Number(tipo[1]));
    if (tipo === "lista") return /^[-*+]\s+$/.test(m);
    if (tipo === "numerada") return /^\d+[.)]\s+$/.test(m);
    if (tipo === "tarefa") return /\[[ xX]\]/.test(m);
    if (tipo === "citacao") return m.startsWith(">");
    return m === "";
  };
  const naoVazias = linhas.filter((l) => l.trim());
  const desfazer = tipo !== "normal" && naoVazias.length > 0 && naoVazias.every((l) => tem(l, tipo));
  let k = 0;
  const novas = linhas.map((l) => {
    if (!l.trim() && linhas.length > 1) return l;
    const [, recuo, marca = ""] = REGEX_MARCA.exec(l)!;
    const resto = l.slice(recuo.length + marca.length);
    // citação se soma ao que já existe (> - item); as outras marcas trocam a anterior
    if (tipo === "citacao" && !desfazer) return "> " + l;
    if (tipo === "citacao") return recuo + resto;
    return recuo + (desfazer ? "" : marcaDe(tipo, k++)) + resto;
  });
  const texto = novas.join("\n");
  const doc = t.doc.slice(0, ini) + texto + t.doc.slice(fim);
  // um cursor numa linha: anda junto com o texto, sem cair antes da marca nova
  if (t.de === t.ate && linhas.length === 1) {
    const [, recuo, marca = ""] = REGEX_MARCA.exec(linhas[0])!;
    const resto = linhas[0].length - recuo.length - marca.length;
    const pos = Math.max(t.de + texto.length - linhas[0].length, ini + texto.length - resto);
    return { doc, de: pos, ate: pos };
  }
  return { doc, de: ini, ate: ini + texto.length };
}

/** Insere um bloco em linhas próprias (separado por linha em branco); `cursor` é a posição dentro do bloco. */
export function inserirBloco(t: Trecho, bloco: string, cursor = bloco.length, ateCursor = cursor): Trecho {
  const antes = t.doc.slice(0, t.de);
  const depois = t.doc.slice(t.ate);
  const pre = antes === "" ? "" : antes.endsWith("\n\n") ? "" : antes.endsWith("\n") ? "\n" : "\n\n";
  const pos = depois === "" ? "\n" : depois.startsWith("\n\n") ? "" : depois.startsWith("\n") ? "\n" : "\n\n";
  const de = antes.length + pre.length;
  return { doc: antes + pre + bloco + pos + depois, de: de + cursor, ate: de + ateCursor };
}

/** Insere texto no lugar da seleção, com o cursor (ou seleção) relativo ao texto inserido. */
export function inserir(t: Trecho, texto: string, de = texto.length, ate = de): Trecho {
  return { doc: t.doc.slice(0, t.de) + texto + t.doc.slice(t.ate), de: t.de + de, ate: t.de + ate };
}

const selecao = (t: Trecho) => t.doc.slice(t.de, t.ate);

export const formulaInline = (t: Trecho) => (t.de === t.ate ? inserir(t, "$$", 1) : envolver(t, "$"));
export const formulaBloco = (t: Trecho) => inserirBloco(t, `$$\n${selecao(t)}\n$$`, 3, 3 + selecao(t).length);
export const blocoCodigo = (t: Trecho) => inserirBloco(t, "```\n" + selecao(t) + "\n```", 4, 4 + selecao(t).length);
export const linhaHorizontal = (t: Trecho) => inserirBloco(t, "---");
export const card = (t: Trecho) => {
  const frente = selecao(t) || "Pergunta";
  return inserirBloco(t, `${frente} :: Resposta`, frente.length + 4, frente.length + 12);
};
export const tabela = (t: Trecho) =>
  inserirBloco(t, "| Coluna 1 | Coluna 2 | Coluna 3 |\n| -------- | -------- | -------- |\n|          |          |          |", 2, 10);

/** [[nota]] com a seleção como texto: [[Nota|texto]]. Sem nota: [[]] com o cursor dentro (o autocompletar abre). */
export function linkNota(t: Trecho, nota?: string): Trecho {
  const sel = selecao(t);
  if (!nota) return sel ? inserir(t, `[[${sel}]]`, 2, 2 + sel.length) : inserir(t, "[[]]", 2);
  const texto = sel && sel !== nota ? `[[${nota}|${sel}]]` : `[[${nota}]]`;
  return inserir(t, texto);
}

/** [texto](url): a seleção vira o texto (ou a url, se for uma). */
export function linkExterno(t: Trecho, url: string): Trecho {
  const sel = selecao(t);
  const texto = sel && !/^https?:\/\//.test(sel) ? sel : "";
  const md = `[${texto}](${url})`;
  return texto ? inserir(t, md) : inserir(t, md, 1); // sem texto: cursor entre os colchetes
}

export const imagemUrl = (t: Trecho, url: string) => inserir(t, `![${selecao(t)}](${url})`);
export const imagemAnexo = (t: Trecho, nome?: string) => (nome ? inserir(t, `![[${nome}]]`) : inserir(t, "![[]]", 3));

// ---------- contexto: link sob o cursor e tabelas ----------

/** Destino do [[link]] (ou ![[embed]]) que contém `pos`, sem o #âncora e o |texto. */
export function linkEm(doc: string, pos: number): string | null {
  const ini = inicioLinha(doc, pos);
  const linha = doc.slice(ini, fimLinha(doc, pos));
  for (const m of linha.matchAll(/!?\[\[([^\]\n]+?)\]\]/g)) {
    const a = ini + m.index;
    if (pos >= a && pos <= a + m[0].length) return m[1].split("|")[0].split("#")[0].trim() || null;
  }
  return null;
}

const ehLinhaTabela = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const ehSeparador = (c: string) => /^\s*:?-+:?\s*$/.test(c);

/** Linhas [início, fim) da tabela em volta de `pos`, ou null fora de uma tabela. */
function tabelaEm(doc: string, pos: number): { ini: number; fim: number; linhas: string[]; linha: number } | null {
  const todas = doc.split("\n");
  let off = 0;
  let i = 0;
  for (; i < todas.length; i++) {
    if (pos <= off + todas[i].length) break;
    off += todas[i].length + 1;
  }
  if (i >= todas.length || !ehLinhaTabela(todas[i])) return null;
  let a = i;
  let b = i;
  while (a > 0 && ehLinhaTabela(todas[a - 1])) a--;
  while (b + 1 < todas.length && ehLinhaTabela(todas[b + 1])) b++;
  const ini = todas.slice(0, a).reduce((s, l) => s + l.length + 1, 0);
  const linhas = todas.slice(a, b + 1);
  return { ini, fim: ini + linhas.join("\n").length, linhas, linha: i - a };
}

export const naTabela = (doc: string, pos: number) => tabelaEm(doc, pos) !== null;

const celulas = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

function montar(linhas: string[][]): string {
  const n = Math.max(...linhas.map((l) => l.length));
  const cheias = linhas.map((l) => [...l, ...Array(n - l.length).fill("")]);
  const larg = Array.from({ length: n }, (_, j) => Math.max(3, ...cheias.map((l) => (ehSeparador(l[j]) ? 3 : [...l[j]].length))));
  return cheias
    .map((l) =>
      "| " +
      l
        .map((c, j) => {
          if (ehSeparador(c)) {
            const esq = c.trim().startsWith(":");
            const dir = c.trim().endsWith(":");
            return (esq ? ":" : "-") + "-".repeat(larg[j] - 2) + (dir ? ":" : "-");
          }
          return c + " ".repeat(larg[j] - [...c].length);
        })
        .join(" | ") +
      " |",
    )
    .join("\n");
}

/** Alinha as colunas da tabela sob o cursor (o cursor vai para o início da mesma linha). */
export function formatarTabela(t: Trecho): Trecho {
  const tb = tabelaEm(t.doc, t.de);
  if (!tb) return t;
  const texto = montar(tb.linhas.map(celulas));
  const doc = t.doc.slice(0, tb.ini) + texto + t.doc.slice(tb.fim);
  const pos = tb.ini + texto.split("\n").slice(0, tb.linha).reduce((s, l) => s + l.length + 1, 0) + 2;
  return { doc, de: pos, ate: pos };
}

/** Linha vazia logo abaixo da linha do cursor (abaixo do cabeçalho, se o cursor estiver nele). */
export function adicionarLinha(t: Trecho): Trecho {
  const tb = tabelaEm(t.doc, t.de);
  if (!tb) return t;
  const cel = tb.linhas.map(celulas);
  const depois = tb.linha <= 1 && cel.length > 1 && cel[1].every(ehSeparador) ? 2 : tb.linha + 1;
  cel.splice(depois, 0, Array(cel[0].length).fill(""));
  const texto = montar(cel);
  const doc = t.doc.slice(0, tb.ini) + texto + t.doc.slice(tb.fim);
  const pos = tb.ini + texto.split("\n").slice(0, depois).reduce((s, l) => s + l.length + 1, 0) + 2;
  return { doc, de: pos, ate: pos };
}

/** Coluna nova à direita da célula do cursor. */
export function adicionarColuna(t: Trecho): Trecho {
  const tb = tabelaEm(t.doc, t.de);
  if (!tb) return t;
  const linhaTxt = tb.linhas[tb.linha];
  const ateCursor = linhaTxt.slice(0, t.de - (tb.ini + tb.linhas.slice(0, tb.linha).reduce((s, l) => s + l.length + 1, 0)));
  const col = Math.max(0, (ateCursor.match(/\|/g)?.length ?? 1) - 1);
  const cel = tb.linhas.map((l, i) => {
    const c = celulas(l);
    c.splice(col + 1, 0, i === 0 ? `Coluna ${c.length + 1}` : c.every(ehSeparador) ? "---" : "");
    return c;
  });
  const texto = montar(cel);
  const doc = t.doc.slice(0, tb.ini) + texto + t.doc.slice(tb.fim);
  return { doc, de: tb.ini + 2, ate: tb.ini + 2 };
}
