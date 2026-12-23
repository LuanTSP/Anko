// Busca aproximada no cliente: a MESMA regra do servidor (anko/categorias/servico.py: normalizar,
// parecido, casa_sequencia, casa_texto). Mudou lá? Mude aqui (os testes usam os mesmos casos).

/** Forma de comparação: sem acento, minúsculas, espaços/_ viram hífen. */
export function normalizar(nome: string): string {
  return nome
    .trim()
    .replace(/^@+/, "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/^[-/]+|[-/]+$/g, "");
}

/** fuzz.ratio do rapidfuzz: 200 × LCS / (|a| + |b|), de 0 a 100. */
export function razao(a: string, b: string): number {
  if (!a.length && !b.length) return 100;
  let ant = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? ant[j - 1] + 1 : Math.max(ant[j], cur[j - 1]);
    ant = cur;
  }
  return (200 * ant[b.length]) / (a.length + b.length);
}

const LIMIAR = 80;

/** O segmento digitado casa com o nome (ambos normalizados)? Igual; começo (3+ letras); parecido (4+). */
export function parecido(digitado: string, nome: string): boolean {
  if (digitado === nome) return true;
  if (digitado.length < 3) return false;
  if (nome.startsWith(digitado)) return true;
  if (digitado.length < 4) return false;
  return razao(digitado, nome) >= LIMIAR || (nome.length > digitado.length && razao(digitado, nome.slice(0, digitado.length)) >= LIMIAR);
}

const segmentos = (caminho: string) => normalizar(caminho).split("/").filter(Boolean);

/** Os segmentos do filtro aparecem em sequência no caminho (em qualquer altura), cada um aproximado? */
export function casaSequencia(caminho: string, filtro: string): boolean {
  const alvo = segmentos(filtro);
  const segs = segmentos(caminho);
  if (!alvo.length) return false;
  for (let i = 0; i + alvo.length <= segs.length; i++) if (alvo.every((a, j) => parecido(a, segs[i + j]))) return true;
  return false;
}

const palavras = (texto: string) => normalizar(texto).split(/[^0-9a-z]+/).filter(Boolean);

/** Cada palavra digitada casa (aproximado) com alguma palavra do texto, ou aparece inteira no meio dele. */
export function casaTexto(digitado: string, texto: string): boolean {
  const alvo = palavras(digitado);
  if (!alvo.length) return false;
  const ps = palavras(texto);
  const corpo = ps.join("-");
  return alvo.every((a) => corpo.includes(a) || ps.some((p) => parecido(a, p)));
}
