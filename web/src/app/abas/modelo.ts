// Modelo das abas, em funções puras (testadas em modelo.test.ts). Cada aba guarda a URL do que
// mostra; a aba ativa é sempre a URL do navegador. A store (store.ts) só aplica estas funções.

export type Modo = "inicio" | "nota" | "grafo" | "cards" | "nova" | "tags";
export type Atividade = "nota" | "grafo" | "cards";

export interface Aba {
  id: string;
  url: string;
  titulo: string;
  modo: Modo;
  scroll: number;
  uso: number; // última vez ativada (para achar "a aba mais recente da atividade")
}

export interface EstadoAbas {
  lista: Aba[];
  ativa: string | null;
}

export const ICONE_MODO: Record<Modo, string> = {
  inicio: "inicio",
  nota: "nota",
  grafo: "grafo",
  cards: "cards",
  nova: "adicionar",
  tags: "nota",
};

/** Abrir uma atividade sem aba dela cria esta. */
export const ATIVIDADES: Record<Atividade, { url: string; titulo: string; modo: Modo }> = {
  nota: { url: "/", titulo: "Início", modo: "inicio" },
  grafo: { url: "/grafo", titulo: "Grafo", modo: "grafo" },
  cards: { url: "/cards", titulo: "Cards", modo: "cards" },
};

export function modoDe(pathname: string): Modo {
  if (pathname.startsWith("/nota/")) return "nota";
  if (pathname === "/grafo") return "grafo";
  if (pathname === "/cards" || pathname.startsWith("/cards/")) return "cards";
  if (pathname === "/nova") return "nova";
  if (pathname === "/tags") return "tags";
  return "inicio";
}

/** Tudo o que não é grafo nem cards conta como "notas". */
export function atividadeDe(modo: Modo): Atividade {
  return modo === "grafo" || modo === "cards" ? modo : "nota";
}

/** Chave que identifica o conteúdo de uma aba: caminho + busca (a âncora não distingue). */
export function chave(url: string): string {
  const u = new URL(url, "http://x");
  u.searchParams.delete("modo"); // ler ou editar: é a mesma nota, a mesma aba
  return u.pathname + u.search;
}

function urlValida(url: unknown): url is string {
  return typeof url === "string" && url.charAt(0) === "/" && url.charAt(1) !== "/";
}

export const abaAtiva = (s: EstadoAbas): Aba | null => s.lista.find((a) => a.id === s.ativa) ?? null;
export const acharAba = (s: EstadoAbas, url: string): Aba | null =>
  s.lista.find((a) => chave(a.url) === chave(url)) ?? null;

/** A aba usada mais recentemente de uma atividade. */
export function abaDaAtividade(s: EstadoAbas, atv: Atividade): Aba | null {
  let melhor: Aba | null = null;
  for (const a of s.lista) if (atividadeDe(a.modo) === atv && (!melhor || a.uso > melhor.uso)) melhor = a;
  return melhor;
}

let seq = 0;
function novoId(): string {
  return Date.now().toString(36) + (seq++).toString(36);
}

/** Nova aba ao lado da ativa (como no VS Code), já ativa. */
export function comNovaAba(s: EstadoAbas, url: string, titulo: string, modo: Modo, agora = Date.now()): EstadoAbas {
  const aba: Aba = { id: novoId(), url, titulo: titulo || url, modo, scroll: 0, uso: agora };
  const i = s.lista.findIndex((a) => a.id === s.ativa);
  const lista = [...s.lista];
  lista.splice(i === -1 ? lista.length : i + 1, 0, aba);
  return { lista, ativa: aba.id };
}

export function comAtiva(s: EstadoAbas, id: string, agora = Date.now()): EstadoAbas {
  return { lista: s.lista.map((a) => (a.id === id ? { ...a, uso: agora } : a)), ativa: id };
}

/** Fecha a aba; se era a ativa, a vizinha da direita (ou a última) passa a ser. */
export function semAba(s: EstadoAbas, id: string): EstadoAbas {
  const i = s.lista.findIndex((a) => a.id === id);
  if (i === -1) return s;
  const lista = s.lista.filter((a) => a.id !== id);
  if (s.ativa !== id) return { lista, ativa: s.ativa };
  return { lista, ativa: lista.length ? lista[Math.min(i, lista.length - 1)].id : null };
}

export function comAbaMovida(s: EstadoAbas, id: string, delta: number): EstadoAbas {
  const i = s.lista.findIndex((a) => a.id === id);
  const j = i + delta;
  if (i === -1 || j < 0 || j >= s.lista.length) return s;
  const lista = [...s.lista];
  const [a] = lista.splice(i, 1);
  lista.splice(j, 0, a);
  return { ...s, lista };
}

export function comOrdem(s: EstadoAbas, ids: string[]): EstadoAbas {
  return { ...s, lista: [...s.lista].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) };
}

export function comAba(s: EstadoAbas, id: string, mudanca: Partial<Aba>): EstadoAbas {
  return { ...s, lista: s.lista.map((a) => (a.id === id ? { ...a, ...mudanca } : a)) };
}

/** Uma nota mudou de URL (renomeada): as abas dela passam a usar a nova, mantendo a âncora. */
export function comUrlRenomeada(s: EstadoAbas, de: string, para: string, titulo?: string): EstadoAbas {
  const k = chave(de);
  return {
    ...s,
    lista: s.lista.map((a) => {
      if (chave(a.url) !== k) return a;
      const h = a.url.indexOf("#");
      return { ...a, url: para + (h === -1 ? "" : a.url.slice(h)), titulo: titulo || a.titulo };
    }),
  };
}

export function carregar(texto: string | null): EstadoAbas {
  try {
    const s = JSON.parse(texto ?? "null") as EstadoAbas | null;
    if (s && Array.isArray(s.lista)) {
      const lista = s.lista
        .filter((a) => a && urlValida(a.url))
        .map((a) => ({ ...a, modo: a.modo || modoDe(new URL(a.url, "http://x").pathname), scroll: a.scroll || 0, uso: a.uso || 0 }));
      const ativa = lista.some((a) => a.id === s.ativa) ? s.ativa : (lista[0]?.id ?? null);
      return { lista, ativa };
    }
  } catch {
    /* estado corrompido: começa vazio */
  }
  return { lista: [], ativa: null };
}
