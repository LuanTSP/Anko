// Flashcards no texto da nota: achar, acrescentar, trocar e apagar. Cópia da regra do parser do servidor
// (anko/core/parser.py: mask_code + extract_cards), com os mesmos casos de teste: mudou uma, mude a outra.
//   frente :: verso                      (uma linha; prefixo de lista permitido)
//   frente (linhas) / "?" / verso        (o verso vai até a linha em branco)
// Cards dentro de blocos e trechos de código são ignorados.

export interface CardTexto {
  frente: string;
  verso: string;
  de: number; // primeira linha (0-based) do card no texto
  ate: number; // última linha (0-based), inclusive
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const CODIGO_INLINE = /(`+)[^\n]*?\1/g;
const PREFIXO_LISTA = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/;
const UMA_LINHA = /^(.*\S)\s+::\s+(\S.*)$/;

const brancos = (s: string) => " ".repeat(s.length);

/** As linhas com o código trocado por espaços (mesmas posições). */
function mascarar(linhas: string[]): string[] {
  let cerca: string | null = null;
  return linhas.map((l) => {
    const m = FENCE.exec(l);
    if (cerca === null && m) {
      cerca = m[1][0].repeat(3);
      return brancos(l);
    }
    if (cerca !== null) {
      if (l.trim().startsWith(cerca)) cerca = null;
      return brancos(l);
    }
    return l.replace(CODIGO_INLINE, brancos);
  });
}

const linhasDe = (texto: string) => texto.replace(/\r\n?/g, "\n").split("\n");

export function acharCards(texto: string): CardTexto[] {
  const orig = linhasDe(texto);
  const masc = mascarar(orig);
  const usadas = new Set<number>();
  const cards: CardTexto[] = [];

  masc.forEach((linha, i) => {
    if (linha.trim() !== "?") return;
    let ini = i;
    while (ini > 0 && masc[ini - 1].trim() && masc[ini - 1].trim() !== "?") ini--;
    let fim = i + 1;
    while (fim < masc.length && masc[fim].trim()) fim++;
    if (ini === i || fim === i + 1) return;
    for (let n = ini; n < fim; n++) if (usadas.has(n)) return;
    for (let n = ini; n < fim; n++) usadas.add(n);
    cards.push({ frente: orig.slice(ini, i).join("\n").trim(), verso: orig.slice(i + 1, fim).join("\n").trim(), de: ini, ate: fim - 1 });
  });

  masc.forEach((linha, i) => {
    if (usadas.has(i) || !linha.includes("::")) return;
    const semPrefixo = orig[i].replace(PREFIXO_LISTA, "");
    const m = UMA_LINHA.exec(linha.replace(PREFIXO_LISTA, ""));
    if (!m) return;
    const frente = semPrefixo.slice(0, m[1].length).trim();
    const verso = semPrefixo.slice(m[1].length).replace(/^\s+::\s+/, "").trim();
    if (frente.startsWith("#")) return;
    cards.push({ frente, verso, de: i, ate: i });
  });

  return cards.sort((a, b) => a.de - b.de);
}

/** O texto de um card: uma linha se der, senão o bloco com "?". */
export function formatarCard(frente: string, verso: string): string {
  const f = frente.trim();
  const v = verso.trim();
  if (!f.includes("\n") && !v.includes("\n") && !f.includes("::") && f !== "?" && !f.startsWith("#")) return `${f} :: ${v}`;
  // no bloco, uma linha em branco terminaria o card: some com elas
  const semVazias = (s: string) =>
    s
      .split("\n")
      .filter((l) => l.trim())
      .join("\n");
  return `${semVazias(f)}\n?\n${semVazias(v)}`;
}

/** Acrescenta o card no fim do texto, separado por uma linha em branco. */
export function acrescentarCard(texto: string, frente: string, verso: string): string {
  const base = texto.replace(/\s+$/, "");
  return (base ? base + "\n\n" : "") + formatarCard(frente, verso) + "\n";
}

/** Troca as linhas do card (mantém o prefixo de lista de um card de uma linha). */
export function trocarCard(texto: string, card: CardTexto, frente: string, verso: string): string {
  const linhas = linhasDe(texto);
  let novo = formatarCard(frente, verso);
  const prefixo = card.de === card.ate ? (PREFIXO_LISTA.exec(linhas[card.de]) ?? [""])[0] : "";
  if (prefixo && !novo.includes("\n")) novo = prefixo + novo;
  // um bloco precisa de linha em branco em volta, senão engole as linhas vizinhas
  if (novo.includes("\n")) {
    if (card.de > 0 && linhas[card.de - 1].trim()) novo = "\n" + novo;
    if (card.ate + 1 < linhas.length && linhas[card.ate + 1].trim()) novo += "\n";
  }
  linhas.splice(card.de, card.ate - card.de + 1, ...novo.split("\n"));
  return linhas.join("\n");
}

/** Tira as linhas do card (e uma linha em branco que sobraria dobrada). */
export function apagarCard(texto: string, card: CardTexto): string {
  const linhas = linhasDe(texto);
  let de = card.de;
  let ate = card.ate;
  const vazia = (n: number) => n >= 0 && n < linhas.length && !linhas[n].trim();
  if (vazia(ate + 1) && (de === 0 || vazia(de - 1))) ate++;
  else if (vazia(de - 1) && ate + 1 >= linhas.length) de--;
  linhas.splice(de, ate - de + 1);
  return linhas.join("\n");
}

/** Mesma normalização do card_id do servidor: espaços colapsados, minúsculas. */
export const chaveFrente = (frente: string) => frente.split(/\s+/).filter(Boolean).join(" ").toLowerCase();

/** Põe ![[nome]] no lugar da seleção [de, ate), com espaço em volta se encostar em texto. Devolve o texto e o cursor. */
export function inserirImagens(valor: string, de: number, ate: number, nomes: string[]): { valor: string; cursor: number } {
  const antes = valor.slice(0, de);
  const depois = valor.slice(ate);
  const meio = (antes && !/\s$/.test(antes) ? " " : "") + nomes.map((n) => `![[${n}]]`).join(" ") + (depois && !/^\s/.test(depois) ? " " : "");
  return { valor: antes + meio + depois, cursor: antes.length + meio.length };
}

/** Tira a primeira ![[nome]] (com ou sem |tamanho) do texto, sem deixar espaços dobrados. */
export function tirarImagem(valor: string, nome: string): string {
  const esc = nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return valor
    .replace(new RegExp(`[ \\t]*!\\[\\[${esc}(?:\\|[^\\]\\n]*)?\\]\\]`), "")
    .replace(/^[ \t]+/gm, "")
    .trim();
}
