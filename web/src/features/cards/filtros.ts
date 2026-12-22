// Filtros dos cards ficam na URL (tag e cat repetíveis, nota, q, estado), para a aba lembrar.
import { useSearchParams } from "react-router";

export interface FiltrosCards {
  tag: string[];
  cat: string[];
  nota: string;
  q: string;
  estado: string;
}

export function lerFiltros(p: URLSearchParams): FiltrosCards {
  return { tag: p.getAll("tag"), cat: p.getAll("cat"), nota: p.get("nota") ?? "", q: p.get("q") ?? "", estado: p.get("estado") ?? "" };
}

/** Querystring sem parâmetros vazios ("?tag=a&cat=b"), ou "". */
export function qs(f: Partial<FiltrosCards>): string {
  const p = new URLSearchParams();
  for (const t of f.tag ?? []) p.append("tag", t);
  for (const c of f.cat ?? []) p.append("cat", c);
  if (f.nota) p.set("nota", f.nota);
  if (f.q) p.set("q", f.q);
  if (f.estado) p.set("estado", f.estado);
  const s = p.toString();
  return s ? "?" + s : "";
}

export function useFiltrosCards(): FiltrosCards {
  const [p] = useSearchParams();
  return lerFiltros(p);
}

/** Só os filtros que valem para as duas visões (Revisar e Todos). */
export const comuns = (f: FiltrosCards) => ({ tag: f.tag, cat: f.cat, nota: f.nota });
