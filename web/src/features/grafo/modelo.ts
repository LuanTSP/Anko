// Regras puras do grafo (testadas): nós com raio e vizinhança, links mútuos, visão da URL.
export type Visao = "notas" | "categorias";
export const VISOES: { visao: Visao; rotulo: string }[] = [
  { visao: "notas", rotulo: "Notas" },
  { visao: "categorias", rotulo: "Categorias" },
];
export const visaoDe = (v: string | null): Visao => (v === "categorias" ? "categorias" : "notas");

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
  tipo: "nota" | "categoria";
  rotulo: string;
  grupo: number;
  slug?: string | null;
  categoria: string;
  tags: string[];
  grau: number; // ligações (entrando + saindo)
  nivel: number; // categoria: 1 = primeiro nível; nota: 0
  notas: number; // categoria: notas dentro dela (com as subcategorias)
  r: number; // raio em unidades do grafo
  x?: number;
  y?: number;
}
export interface Ligacao {
  source: string | No;
  target: string | No;
  tipo: string; // link | subcategoria | contem
  mutua: boolean; // existe a volta (B → A): as duas setas se curvam para não se sobrepor
}

export const idDe = (x: string | No) => (typeof x === "string" ? x : x.id);

/** Raio: nota cresce pouco com o grau; na visão por categorias toda nota é um ponto pequeno. */
export function raio(n: Pick<No, "tipo" | "grau" | "nivel" | "notas">, visao: Visao): number {
  if (n.tipo === "categoria") return 6 + 1.6 * Math.sqrt(n.notas) + (n.nivel === 1 ? 2 : 0);
  return visao === "categorias" ? 3 : 3.5 + 1.4 * Math.sqrt(n.grau);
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
    const tipo = n.tipo === "categoria" ? "categoria" : "nota";
    const categoria = n.categoria ?? "";
    const base = {
      tipo,
      grau: grau.get(n.id) ?? 0,
      nivel: tipo === "categoria" ? categoria.split("/").length : 0,
      notas: tipo === "categoria" ? (porCategoria.get(categoria) ?? 0) : 0,
    } as const;
    return { id: n.id, rotulo: n.rotulo, grupo: n.grupo, slug: n.slug, categoria, tags: n.tags ?? [], ...base, r: raio(base, visao) };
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
