// Peças comuns dos cards: trilha da revisão, o filtro por nota e o estado de um card.
import { Trilha } from "../../app/layout/partes";
import { navegar } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { useNotas } from "../notas/consultas";
import type { FiltrosCards } from "./filtros";

export const ROTULOS: Record<string, string> = { "1": "De novo", "2": "Difícil", "3": "Bom", "4": "Fácil" };

/** Título da nota do filtro (slug ou caminho). */
export function useNotaDoFiltro(nota: string) {
  const notas = useNotas().data ?? [];
  return nota ? notas.find((n) => n.slug === nota || n.path === nota) : undefined;
}

export function TrilhaCards({ f }: { f: FiltrosCards }) {
  const nota = useNotaDoFiltro(f.nota);
  return <Trilha partes={["Cards"]} atual="Revisar" extra={nota?.titulo ?? (f.nota || undefined)} />;
}

/** Revisando só uma nota (vindo da seção Flashcards dela): etiqueta com × para revisar tudo. */
export function FiltroNota({ f }: { f: FiltrosCards }) {
  const nota = useNotaDoFiltro(f.nota);
  if (!f.nota) return null;
  return (
    <button type="button" className="botao pequeno filtro-nota" title="Revisar os cards de todas as notas" onClick={() => navegar("/cards", { replace: true })}>
      <Icone nome="nota" />
      Só {nota?.titulo ?? f.nota}
      <Icone nome="fechar" />
    </button>
  );
}

export function EstadoCard({ estado, pendente }: { estado: string; pendente?: boolean }) {
  if (pendente) return <span className="estado estado-pendente">pendente</span>;
  if (estado === "novo") return <span className="estado estado-novo">novo</span>;
  if (estado === "aprendendo") return <span className="estado estado-aprendendo">aprendendo</span>;
  return <span className="estado estado-revisao">em revisão</span>;
}
