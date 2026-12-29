// Cabeçalho da nota (nos dois modos): uma seção à parte, acima do texto, com o título e as
// propriedades: tags (editáveis, gravam no YAML), criação, modificação, ligações, flashcards e tarefas.
import type { ReactNode } from "react";
import { Icone } from "../../ui/Icone";
import { dataHora } from "../../ui/formatos";
import { EtiquetasTags } from "../editor/EtiquetasTags";

const dois = (n: string | number) => String(n).padStart(2, "0");

/** "2026-12-01" ou "2026-12-01T10:30..." (o `criado` do YAML) -> "01/12/2026" / "01/12/2026 10:30". */
export function dataDoYaml(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s.trim());
  if (!m) return s;
  return `${m[3]}/${m[2]}/${m[1]}` + (m[4] ? ` ${dois(m[4])}:${m[5]}` : "");
}

function Propriedade({ icone, rotulo, children }: { icone: string; rotulo: string; children: ReactNode }) {
  return (
    <div className="nota-prop">
      <dt>
        <Icone nome={icone} />
        {rotulo}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

interface Props {
  titulo: string;
  criada?: string | null;
  modificada: number;
  links: number;
  backlinks: number;
  cards: number;
  pendentes: number;
  /** Tarefas (checkboxes) do texto; só aparece se houver alguma. */
  tarefas?: { feitas: number; total: number } | null;
  tagsYaml: string[];
  tagsTexto: string[];
  aoMudarTags: (tags: string[]) => void;
  /** Clicar no título renomeia a nota. */
  aoRenomear?: () => void;
}

export function CabecalhoNota({ titulo, criada, modificada, links, backlinks, cards, pendentes, tarefas, tagsYaml, tagsTexto, aoMudarTags, aoRenomear }: Props) {
  return (
    <header className="nota-cabecalho" aria-label="Propriedades da nota">
      <h1 className="nota-titulo">
        {aoRenomear ? (
          <button type="button" className="nota-titulo-botao" title="Renomear a nota" onClick={aoRenomear}>
            {titulo}
            <Icone nome="renomear" />
          </button>
        ) : (
          titulo
        )}
      </h1>
      <dl className="nota-props">
        <Propriedade icone="tag" rotulo="Tags">
          <EtiquetasTags yaml={tagsYaml} doTexto={tagsTexto} aoMudar={aoMudarTags} />
        </Propriedade>
        {criada && (
          <Propriedade icone="calendario" rotulo="Criada">
            {dataDoYaml(criada)}
          </Propriedade>
        )}
        <Propriedade icone="relogio" rotulo="Modificada">
          {dataHora(modificada)}
        </Propriedade>
        <Propriedade icone="link" rotulo="Ligações">
          <a className="nota-ligacoes" href="#ligacoes" title="Ver no rodapé">
            liga para {links} · ligada por {backlinks}
          </a>
        </Propriedade>
        <Propriedade icone="cards" rotulo="Flashcards">
          <a className="nota-ligacoes" href="#flashcards" title="Ver os flashcards da nota">
            {cards === 0 ? "nenhum" : cards === 1 ? "1 card" : `${cards} cards`}
          </a>
          {pendentes > 0 && <span className="contagem atencao-4 nota-pendentes">{pendentes} para revisar</span>}
        </Propriedade>
        {tarefas && tarefas.total > 0 && (
          <Propriedade icone="tarefa" rotulo="Tarefas">
            <span className="nota-tarefas">
              {tarefas.feitas} de {tarefas.total} {tarefas.total === 1 ? "feita" : "feitas"}
              <span className="nota-tarefas-barra" role="progressbar" aria-label="Tarefas feitas" aria-valuemin={0} aria-valuemax={tarefas.total} aria-valuenow={tarefas.feitas}>
                <span style={{ width: (100 * tarefas.feitas) / tarefas.total + "%" }} />
              </span>
            </span>
          </Propriedade>
        )}
      </dl>
    </header>
  );
}
