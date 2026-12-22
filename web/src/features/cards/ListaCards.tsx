// Todos os cards: busca (#tag @categoria texto) e estado; cada card abre e mostra o verso.
import "./cards.css";
import { useEffect, useState } from "react";
import { CentroTopo, useTitulo } from "../../app/layout/partes";
import { navegar, urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { useAtrasado, useCampo } from "../../ui/campo";
import { plural } from "../../ui/formatos";
import { useListaCards } from "./consultas";
import { qs, useFiltrosCards } from "./filtros";
import { ESTADOS, EstadoCard, NavCards, TrilhaCards } from "./partes";
import { MENSAGEM_VAZIA } from "./Revisar";

const slugDe = (path: string) => path.split("/").pop()!.replace(/\.md$/, "");

export function ListaCards() {
  useTitulo("Cards");
  const f = useFiltrosCards();
  const { data } = useListaCards(f);
  const [q, setQ] = useState(f.q);
  const campo = useCampo(q, setQ);
  const qAtrasado = useAtrasado(q.trim(), 250);

  useEffect(() => {
    if (qAtrasado !== f.q) navegar("/cards/todos" + qs({ ...f, q: qAtrasado }), { replace: true });
  }, [qAtrasado, f]);

  const contagem = data?.contagem ?? {};
  return (
    <div className="centro-conteudo" data-modo="cards" data-visao="todos">
      <CentroTopo trilha={<TrilhaCards visao="todos" f={f} />} acoes={<NavCards visao="todos" f={f} />} />
      <div className="centro-pagina cards-pagina">
        <form id="cards-busca" className="cards-busca barra" onSubmit={(e) => e.preventDefault()}>
          <input id="cards-q" ref={campo} type="search" name="q" placeholder="Buscar… #tag @categoria texto" aria-label="Buscar cards" autoComplete="off" />
          <select
            id="cards-estado"
            name="estado"
            aria-label="Estado"
            value={f.estado}
            onChange={(e) => navegar("/cards/todos" + qs({ ...f, estado: e.target.value }), { replace: true })}
          >
            <option value="">Todos ({contagem.todos ?? 0})</option>
            {Object.entries(ESTADOS).map(([k, nome]) => (
              <option key={k} value={k}>
                {nome} ({contagem[k] ?? 0})
              </option>
            ))}
          </select>
        </form>
        <div id="cards-lista">
          {data && (
            <>
              <p className="sutil pequeno cards-total">{data.cards.length} card(s)</p>
              {data.cards.length > 0 ? (
                <ul className="cards-lista">
                  {data.cards.map((c) => (
                    <li key={c.id}>
                      <details className="card-item">
                        <summary>
                          <Markdown className="card-frente" html={c.frente_html} />
                          <div className="card-meta">
                            <EstadoCard estado={c.estado} pendente={c.pendente} />
                            <a className="card-nota" href={urlNota(slugDe(c.path))} title={c.path}>
                              {c.titulo}
                            </a>
                            {c.vence && (
                              <span className={c.pendente ? "atencao" : undefined} title={"Próxima revisão: " + new Date(c.vence).toLocaleString("pt-BR")}>
                                {c.quando}
                              </span>
                            )}
                            {c.repeticoes > 0 && (
                              <span>
                                {c.repeticoes} {plural(c.repeticoes, "revisão", "revisões")}
                                {c.lapsos > 0 && ` · ${c.lapsos} ${plural(c.lapsos, "erro", "erros")}`}
                              </span>
                            )}
                          </div>
                        </summary>
                        <Markdown className="card-verso" html={c.verso_html} />
                      </details>
                    </li>
                  ))}
                </ul>
              ) : !contagem.todos && !f.q ? (
                <div className="flashcard vazio">
                  <Icone nome="cards" className="status-icone" />
                  <p className="title-2">Nenhum flashcard aqui.</p>
                  {MENSAGEM_VAZIA}
                </div>
              ) : (
                <p className="sutil">Nenhum card com esses filtros.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
