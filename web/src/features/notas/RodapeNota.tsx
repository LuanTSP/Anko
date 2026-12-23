// Rodapé da nota (nos dois modos): cartão como o do cabeçalho, automático e não editável, com as
// ligações vindas do índice: "Liga para" (os [[links]] da nota; quebrados aparecem marcados, com
// "Criar") e "Ligada por" (as notas que ligam para ela).
import type { ReactNode } from "react";
import type { Esquemas } from "../../api/cliente";
import { urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";

type NotaRef = Esquemas["NotaRef"];
type LinkSaida = Esquemas["LinkSaida"];

/** "notas/Física/Ondas/Som.md" -> "Física › Ondas" (vazio na raiz). */
const pasta = (n: NotaRef) => (n.categoria ? n.categoria.split("/").join(" › ") : "");

function ItemNota({ nota }: { nota: NotaRef }) {
  return (
    <li>
      <a className="ligacao" href={urlNota(nota.slug)} data-slug={nota.slug}>
        <Icone nome="nota" />
        <span className="ligacao-titulo">{nota.titulo}</span>
        {pasta(nota) && <span className="ligacao-pasta">{pasta(nota)}</span>}
      </a>
    </li>
  );
}

function Lista({ titulo, n, vazio, children }: { titulo: string; n: number; vazio: string; children: ReactNode }) {
  return (
    <section className="ligacoes-lista" aria-label={titulo}>
      <h2 className="painel-secao">
        {titulo} <span className="contagem">{n}</span>
      </h2>
      {n ? <ul>{children}</ul> : <p className="sutil pequeno ligacoes-vazio">{vazio}</p>}
    </section>
  );
}

export function RodapeNota({ links, backlinks }: { links: LinkSaida[]; backlinks: NotaRef[] }) {
  return (
    <footer id="ligacoes" className="nota-rodape" aria-label="Ligações da nota">
      <Lista titulo="Liga para" n={links.length} vazio="Esta nota não liga para nenhuma outra.">
        {links.map((l) =>
          l.nota ? (
            <ItemNota key={l.alvo} nota={l.nota} />
          ) : (
            <li key={l.alvo}>
              <span className="ligacao quebrada" title="Nenhuma nota tem esse nome">
                <Icone nome="nota" />
                <span className="ligacao-titulo">{l.alvo}</span>
                <span className="ligacao-pasta">não existe</span>
                <a className="ligacao-criar" href={"/nova?titulo=" + encodeURIComponent(l.alvo)}>
                  Criar
                </a>
              </span>
            </li>
          ),
        )}
      </Lista>
      <Lista titulo="Ligada por" n={backlinks.length} vazio="Nenhuma nota liga para esta.">
        {backlinks.map((n) => (
          <ItemNota key={n.path} nota={n} />
        ))}
      </Lista>
    </footer>
  );
}
