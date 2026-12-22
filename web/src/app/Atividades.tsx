// Barra de atividades: Notas (explorador), Grafo e Cards; Sair quando há login.
import { useLocation } from "react-router";
import { atividadeDe, modoDe, type Atividade } from "./abas/modelo";
import { abrirAtividade } from "./navegacao";
import { Icone } from "../ui/Icone";
import { useSair } from "../features/auth/consultas";

const ITENS: [Atividade, string, string][] = [
  ["nota", "Notas (explorador)", "Notas"],
  ["grafo", "Grafo", "Grafo"],
  ["cards", "Cards (revisão e flashcards)", "Cards"],
];

export function Atividades({ comLogin }: { comLogin: boolean }) {
  const atual = atividadeDe(modoDe(useLocation().pathname));
  const sair = useSair();
  return (
    <nav className="atividades barra vertical" aria-label="Atividades">
      <a className="logo-mini" href="/" title="Início">
        A
      </a>
      {ITENS.map(([atv, titulo, rotulo]) => (
        <button
          key={atv}
          type="button"
          className={"atividade" + (atv === atual ? " ativo" : "")}
          data-atividade={atv}
          title={titulo}
          aria-label={rotulo}
          aria-pressed={atv === atual}
          onClick={() => abrirAtividade(atv)}
        >
          <Icone nome={atv} />
        </button>
      ))}
      <span className="atividades-espaco" />
      {comLogin && (
        <button type="button" className="atividade" title="Sair" aria-label="Sair" onClick={() => sair.mutate()}>
          <Icone nome="sair" />
        </button>
      )}
    </nav>
  );
}
