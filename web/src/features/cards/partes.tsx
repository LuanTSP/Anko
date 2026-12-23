// Peças comuns das visões de cards: trilha, segmentos Revisar/Todos e o estado de um card.
import { Trilha } from "../../app/layout/partes";
import { useNotas } from "../notas/consultas";
import { useFila } from "./consultas";
import { comuns, qs, type FiltrosCards } from "./filtros";

export const ESTADOS: Record<string, string> = { pendentes: "Pendentes", novos: "Novos", aprendendo: "Aprendendo", revisao: "Em revisão" };
export const ROTULOS: Record<string, string> = { "1": "De novo", "2": "Difícil", "3": "Bom", "4": "Fácil" };

/** Título da nota do filtro (slug ou caminho). */
export function useNotaDoFiltro(nota: string) {
  const notas = useNotas().data ?? [];
  return nota ? notas.find((n) => n.slug === nota || n.path === nota) : undefined;
}

export function TrilhaCards({ visao, f }: { visao: "revisar" | "todos"; f: FiltrosCards }) {
  const nota = useNotaDoFiltro(f.nota);
  return <Trilha partes={["Cards"]} atual={visao === "revisar" ? "Revisar" : "Todos os cards"} extra={nota?.titulo ?? (f.nota || undefined)} />;
}

export function NavCards({ visao, f }: { visao: "revisar" | "todos"; f: FiltrosCards }) {
  const r = useFila(f).data?.resumo;
  const q = qs(comuns(f));
  const aRevisar = (r?.pendentes ?? 0) + (r?.novos ?? 0);
  return (
    <nav className="segmentos alternador" aria-label="Visões dos cards">
      <a href={"/cards" + q} className={visao === "revisar" ? "ativo" : undefined} aria-current={visao === "revisar" ? "page" : undefined}>
        Revisar{aRevisar > 0 && <span className="contagem atencao-4">{aRevisar}</span>}
      </a>
      <a href={"/cards/todos" + q} className={visao === "todos" ? "ativo" : undefined} aria-current={visao === "todos" ? "page" : undefined}>
        Todos os cards <span className="contagem">{r?.total ?? 0}</span>
      </a>
    </nav>
  );
}

export function EstadoCard({ estado, pendente }: { estado: string; pendente?: boolean }) {
  if (pendente) return <span className="estado estado-pendente">pendente</span>;
  if (estado === "novo") return <span className="estado estado-novo">novo</span>;
  if (estado === "aprendendo") return <span className="estado estado-aprendendo">aprendendo</span>;
  return <span className="estado estado-revisao">em revisão</span>;
}
