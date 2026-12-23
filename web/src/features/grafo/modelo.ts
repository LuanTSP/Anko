// Regras puras do grafo (testadas): nós com raio e vizinhança, links mútuos, visão da URL.
import { casaSequencia, casaTexto } from "../../ui/fuzzy";

export type Visao = "notas" | "categorias" | "tags";
export const VISOES: { visao: Visao; rotulo: string }[] = [
  { visao: "notas", rotulo: "Notas" },
  { visao: "categorias", rotulo: "Categorias" },
  { visao: "tags", rotulo: "Tags" },
];
export const visaoDe = (v: string | null): Visao => (v === "categorias" || v === "tags" ? v : "notas");

/** URL do grafo mantendo a busca; a visão padrão (notas) não vai para a URL. */
export function urlGrafo(visao: Visao, busca: string): string {
  const p = new URLSearchParams();
  if (visao !== "notas") p.set("visao", visao);
  if (busca) p.set("q", busca);
  const s = p.toString();
  return "/grafo" + (s ? "?" + s : "");
}

export interface NoApi {
  id: string;
  tipo: string;
  rotulo: string;
  grupo: number;
  slug?: string | null;
  categoria?: string | null;
  tags?: string[];
}
export interface ArestaApi {
  origem: string;
  destino: string;
  tipo?: string;
}

export interface No {
  id: string;
  tipo: "nota" | "categoria" | "tag";
  rotulo: string;
  grupo: number;
  slug?: string | null;
  categoria: string;
  tags: string[];
  grau: number; // ligações (entrando + saindo)
  nivel: number; // categoria: 1 = primeiro nível; tag: 1; nota: 0
  notas: number; // categoria: notas dentro dela (com as subcategorias); tag: notas marcadas com ela
  r: number; // raio em unidades do grafo
  x?: number;
  y?: number;
}
export interface Ligacao {
  source: string | No;
  target: string | No;
  tipo: string; // link | subcategoria | contem | marcada
  mutua: boolean; // existe a volta (B → A): as duas setas se curvam para não se sobrepor
}

export const idDe = (x: string | No) => (typeof x === "string" ? x : x.id);

/** Categoria e tag são desenhadas como anel; nota, como ponto cheio. */
export const ehAnel = (n: Pick<No, "tipo">) => n.tipo !== "nota";

/** Raio: nota cresce pouco com o grau; nas visões por categorias e por tags toda nota é um ponto pequeno. */
export function raio(n: Pick<No, "tipo" | "grau" | "nivel" | "notas">, visao: Visao): number {
  if (ehAnel(n)) return 6 + 1.6 * Math.sqrt(n.notas) + (n.nivel === 1 ? 2 : 0);
  return visao === "notas" ? 3.5 + 1.4 * Math.sqrt(n.grau) : 3;
}

export function montar(visao: Visao, nos: NoApi[], arestas: ArestaApi[]): { nodes: No[]; links: Ligacao[] } {
  const grau = new Map<string, number>();
  const pares = new Set<string>();
  for (const a of arestas) {
    grau.set(a.origem, (grau.get(a.origem) ?? 0) + 1);
    grau.set(a.destino, (grau.get(a.destino) ?? 0) + 1);
    pares.add(a.origem + "\n" + a.destino);
  }
  const porCategoria = new Map<string, number>();
  for (const n of nos) {
    if (n.tipo !== "nota" || !n.categoria) continue;
    const partes = n.categoria.split("/");
    for (let i = 1; i <= partes.length; i++) {
      const c = partes.slice(0, i).join("/");
      porCategoria.set(c, (porCategoria.get(c) ?? 0) + 1);
    }
  }
  const nodes = nos.map((n): No => {
    const tipo = n.tipo === "categoria" || n.tipo === "tag" ? n.tipo : "nota";
    const categoria = n.categoria ?? "";
    const g = grau.get(n.id) ?? 0;
    const base = {
      tipo,
      grau: g,
      nivel: tipo === "categoria" ? categoria.split("/").length : tipo === "tag" ? 1 : 0,
      notas: tipo === "categoria" ? (porCategoria.get(categoria) ?? 0) : tipo === "tag" ? g : 0,
    } as const;
    // o nó de tag "tem" a própria tag, para a busca #tag destacá-lo pela mesma regra das notas
    const tags = tipo === "tag" ? [n.rotulo.replace(/^#/, "")] : (n.tags ?? []);
    return { id: n.id, rotulo: n.rotulo, grupo: n.grupo, slug: n.slug, categoria, tags, ...base, r: raio(base, visao) };
  });
  const links = arestas.map((a) => ({
    source: a.origem,
    target: a.destino,
    tipo: a.tipo ?? "link",
    mutua: pares.has(a.destino + "\n" + a.origem),
  }));
  return { nodes, links };
}

/** Vizinhos de cada nó, sem olhar a direção (para destacar ao passar o mouse). */
export function vizinhanca(links: Ligacao[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    if (!m.has(a)) m.set(a, new Set());
    m.get(a)!.add(b);
  };
  for (const l of links) {
    const a = idDe(l.source);
    const b = idDe(l.target);
    add(a, b);
    add(b, a);
  }
  return m;
}

// ---------------------------------------------------------------- busca (destaca, não filtra)
// Aproximada como em todas as caixas (ui/fuzzy.ts = a regra do servidor).

export interface Busca {
  tags: string[];
  categorias: string[];
  texto: string;
}
/** Mesma sintaxe das outras caixas: `#tag`, `@categoria` e texto; tudo precisa casar. */
export function lerBusca(q: string): Busca {
  const b: Busca = { tags: [], categorias: [], texto: "" };
  const texto: string[] = [];
  for (const w of q.split(/\s+/)) {
    if (!w) continue;
    if (w[0] === "#" && w.length > 1) b.tags.push(w.slice(1));
    else if (w[0] === "@" && w.length > 1) b.categorias.push(w.slice(1));
    else texto.push(w);
  }
  b.texto = texto.join(" ");
  return b;
}
export const buscaVazia = (b: Busca) => !b.tags.length && !b.categorias.length && !b.texto;

export function casa(n: Pick<No, "rotulo" | "tags" | "categoria">, b: Busca): boolean {
  if (buscaVazia(b)) return false;
  return (
    b.tags.every((t) => n.tags.some((x) => casaSequencia(x, t))) && // a tag e as filhas
    b.categorias.every((c) => !!n.categoria && casaSequencia(n.categoria, c)) && // a categoria e as filhas
    (!b.texto || casaTexto(b.texto, n.rotulo))
  );
}

// ---------------------------------------------------------------- ilhas
export interface Ilha {
  chave: string; // id do nó principal (estável entre recargas) ou "soltas"
  rotulo: string;
  ids: string[];
  notas: number;
  grupo: number; // cor do nó principal (ilha ou ramo)
  soltas: boolean; // notas sem nenhuma ligação, juntas num item só
  anel: boolean; // o principal é categoria ou tag (no painel, anel; nota, ponto cheio)
  principal: No["tipo"];
}

/** Componentes ligados, do maior para o menor; notas sem ligação vão juntas para "Notas soltas" no fim. */
export function ilhas(nodes: No[], links: Ligacao[]): Ilha[] {
  const pai = new Map(nodes.map((n) => [n.id, n.id]));
  const raiz = (x: string): string => {
    let r = x;
    while (pai.get(r) !== r) r = pai.get(r)!;
    pai.set(x, r);
    return r;
  };
  for (const l of links) {
    const a = raiz(idDe(l.source));
    const b = raiz(idDe(l.target));
    if (a !== b) pai.set(a, b);
  }
  const grupos = new Map<string, No[]>();
  for (const n of nodes) {
    const r = raiz(n.id);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r)!.push(n);
  }
  // principal: a categoria mais alta e maior (ou a tag com mais notas); senão, a nota mais ligada
  const peso = (n: No) => (ehAnel(n) ? 1e6 - n.nivel * 1e4 + n.notas : n.grau);
  const out: Ilha[] = [];
  const soltas: No[] = [];
  for (const membros of grupos.values()) {
    if (membros.length === 1 && membros[0].tipo === "nota") {
      soltas.push(membros[0]);
      continue;
    }
    const p = membros.reduce((a, b) => (peso(b) > peso(a) || (peso(b) === peso(a) && b.rotulo < a.rotulo) ? b : a));
    out.push({
      chave: p.id,
      rotulo: p.rotulo,
      ids: membros.map((n) => n.id),
      notas: membros.filter((n) => n.tipo === "nota").length,
      grupo: p.grupo,
      soltas: false,
      anel: ehAnel(p),
      principal: p.tipo,
    });
  }
  out.sort((a, b) => b.ids.length - a.ids.length || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  if (soltas.length)
    out.push({ chave: "soltas", rotulo: "Notas soltas", ids: soltas.map((n) => n.id), notas: soltas.length, grupo: -1, soltas: true, anel: false, principal: "nota" });
  return out;
}
