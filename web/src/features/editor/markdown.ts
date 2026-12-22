// Extensões do parser markdown do CodeMirror (@lezer/markdown) para a sintaxe do Anko:
// [[wikilinks]] e ![[embeds]], $math$ e $$math$$ (inline e em bloco) e #tags. Só servem para o
// estilo do editor: quem renderiza de verdade é o servidor (anko/core/render.py).
// Sem elas, um "_" dentro de $a_b$ viraria itálico e o [[link]] seria lido como dois colchetes.
import { Tag, tags as t } from "@lezer/highlight";
import type { BlockContext, InlineContext, Line, MarkdownConfig } from "@lezer/markdown";

/** Marcas de estilo próprias (o tema dá uma classe para cada uma). */
export const marcas = {
  wikilink: Tag.define(t.link),
  matematica: Tag.define(t.monospace),
  hashtag: Tag.define(t.labelName),
};

const DOLAR = 36;
const ABRE = 91; // [
const EXCLAMA = 33;
const CERQUILHA = 35;

function wikilink(cx: InlineContext, next: number, pos: number): number {
  const embed = next === EXCLAMA && cx.char(pos + 1) === ABRE && cx.char(pos + 2) === ABRE;
  if (!embed && !(next === ABRE && cx.char(pos + 1) === ABRE)) return -1;
  const ini = pos + (embed ? 3 : 2);
  const resto = cx.slice(ini, cx.end);
  const fim = resto.indexOf("]]");
  if (fim <= 0 || /[[\n]/.test(resto.slice(0, fim))) return -1;
  const end = ini + fim + 2;
  return cx.addElement(cx.elt("WikiLink", pos, end, [cx.elt("WikiLinkMark", pos, ini), cx.elt("WikiLinkMark", end - 2, end)]));
}

function matematicaInline(cx: InlineContext, next: number, pos: number): number {
  if (next !== DOLAR) return -1;
  const duplo = cx.char(pos + 1) === DOLAR;
  const ini = pos + (duplo ? 2 : 1);
  const resto = cx.slice(ini, cx.end);
  const fecha = duplo ? "$$" : "$";
  let fim = -1;
  for (let i = 0; i < resto.length; i++) {
    if (resto[i] === "\\") {
      i++; // \$ escapado
      continue;
    }
    if (resto.startsWith(fecha, i) && (duplo || resto[i + 1] !== "$")) {
      fim = i;
      break;
    }
  }
  if (fim <= 0) return -1;
  const end = ini + fim + fecha.length;
  return cx.addElement(cx.elt("InlineMath", pos, end, [cx.elt("MathMark", pos, ini), cx.elt("MathMark", end - fecha.length, end)]));
}

const LETRA_TAG = /[\p{L}\p{N}_]/u;
const RESTO_TAG = /^[\p{L}\p{N}_/-]+/u;

function hashtag(cx: InlineContext, next: number, pos: number): number {
  if (next !== CERQUILHA) return -1;
  const antes = pos > cx.offset ? cx.slice(pos - 1, pos) : "";
  if (antes && !/\s|[([{]/.test(antes)) return -1; // "a#b" não é tag
  const m = RESTO_TAG.exec(cx.slice(pos + 1, cx.end));
  if (!m || !LETRA_TAG.test(m[0][0]) || /^\d+$/.test(m[0].replace(/\//g, ""))) return -1;
  const tag = m[0].replace(/[/-]+$/, "");
  return cx.addElement(cx.elt("Hashtag", pos, pos + 1 + tag.length));
}

/** $$ sozinho numa linha abre um bloco até o próximo $$ (como no renderizador do servidor). */
function blocoMatematica(cx: BlockContext, line: Line): boolean {
  if (!line.text.startsWith("$$", line.pos)) return false;
  const from = cx.lineStart + line.pos;
  const resto = line.text.slice(line.pos + 2);
  const marcasMat = [cx.elt("MathMark", from, from + 2)];
  const fimNaLinha = resto.indexOf("$$");
  if (fimNaLinha >= 0) {
    // $$ ... $$ numa linha só
    const fecha = from + 2 + fimNaLinha;
    if (resto.slice(fimNaLinha + 2).trim()) return false; // texto depois: é matemática inline
    marcasMat.push(cx.elt("MathMark", fecha, fecha + 2));
    cx.nextLine();
    cx.addElement(cx.elt("BlockMath", from, fecha + 2, marcasMat));
    return true;
  }
  let fim = -1;
  while (cx.nextLine()) {
    const i = line.text.indexOf("$$");
    if (i >= 0) {
      fim = cx.lineStart + i + 2;
      marcasMat.push(cx.elt("MathMark", fim - 2, fim));
      cx.nextLine();
      break;
    }
  }
  cx.addElement(cx.elt("BlockMath", from, fim >= 0 ? fim : cx.prevLineEnd(), marcasMat));
  return true;
}

export const sintaxeAnko: MarkdownConfig = {
  defineNodes: [
    { name: "WikiLink", style: marcas.wikilink },
    { name: "WikiLinkMark", style: t.processingInstruction },
    { name: "InlineMath", style: marcas.matematica },
    { name: "BlockMath", block: true, style: marcas.matematica },
    { name: "MathMark", style: t.processingInstruction },
    { name: "Hashtag", style: marcas.hashtag },
  ],
  parseInline: [
    { name: "WikiLink", parse: wikilink, before: "Link" },
    { name: "InlineMath", parse: matematicaInline, before: "Emphasis" },
    { name: "Hashtag", parse: hashtag, before: "Emphasis" },
  ],
  parseBlock: [{ name: "BlockMath", parse: blocoMatematica, before: "FencedCode" }],
};
