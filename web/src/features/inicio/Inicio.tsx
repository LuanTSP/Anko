// Início: teia de conhecimento (estatísticas do grafo), revisão de hoje, recentes, tags e alertas.
import { useState } from "react";
import { textoDoErro } from "../../api/cliente";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { dataHora } from "../../ui/formatos";
import { useSessao } from "../auth/consultas";
import { useInicio, useReindexar } from "./consultas";

export function Inicio() {
  useTitulo("Início");
  const { data } = useInicio();
  const sessao = useSessao().data;
  const reindexar = useReindexar();
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function aoReindexar() {
    try {
      const r = await reindexar.mutateAsync();
      setMsg({ ok: true, texto: `Índice refeito: ${r.alteracoes} alteração(ões).` });
    } catch (e) {
      setMsg({ ok: false, texto: textoDoErro(e) });
    }
  }

  const corpo = data && (() => {
    const e = data.estatisticas;
    const f = data.fila;
    return (
      <>
        <section className="metricas" aria-label="Teia de conhecimento">
          {[
            [e.notas, "notas"],
            [e.links, "links"],
            [e.ilhas, "ilhas"],
            [e.isoladas.length, "isoladas"],
          ].map(([v, r]) => (
            <div className="metrica" key={r}>
              <span className="valor">{v}</span>
              <span className="rotulo">{r}</span>
            </div>
          ))}
          <div className={"metrica" + (e.quebrados.length ? " alerta" : "")}>
            <span className="valor">{e.quebrados.length}</span>
            <span className="rotulo">links quebrados</span>
          </div>
        </section>

        <div className="grade">
          <section className="cartao">
            <h2>Revisão de hoje</h2>
            {f.pendentes || f.novos ? (
              <>
                <p className="grande">
                  <strong className="atencao">{f.pendentes}</strong> para revisar · <strong>{f.novos}</strong> novos
                </p>
                <a className="botao primario pilula" data-abrir-atividade="cards" href="/cards">
                  Começar revisão
                </a>
              </>
            ) : f.total ? (
              <p>
                Tudo em dia. 🎉
                {f.aprendendo_em_breve ? ` (${f.aprendendo_em_breve} em aprendizado nos próximos minutos)` : ""}
              </p>
            ) : (
              <p className="sutil">
                Nenhum flashcard ainda. Escreva <code>pergunta :: resposta</code> numa nota.
              </p>
            )}
            <p className="sutil">
              {f.revisados_hoje} revisões hoje ·{" "}
              <a data-abrir-atividade="cards" href="/cards/todos">
                {f.total} cartões no total
              </a>
            </p>
          </section>

          <section className="cartao">
            <h2>Estrutura</h2>
            <dl className="pares">
              <dt>Maior ilha</dt>
              <dd>{e.maior_ilha} notas</dd>
            </dl>
            <a href="/grafo">Ver grafo →</a>
          </section>

          <section className="cartao">
            <h2>Editadas recentemente</h2>
            <ul className="lista-simples">
              {data.recentes.map((n) => (
                <li key={n.path}>
                  <a href={urlNota(n.slug)}>{n.titulo}</a> <span className="sutil">{dataHora(n.modificada)}</span>
                </li>
              ))}
              {!data.recentes.length && (
                <li className="sutil">
                  Nenhuma nota. <a href="/nova">Criar a primeira</a>.
                </li>
              )}
            </ul>
          </section>

          <section className="cartao">
            <h2>
              Tags mais usadas{" "}
              <a className="pequeno" href="/tags">
                gerenciar →
              </a>
            </h2>
            <p className="nuvem">
              {data.tags.map((t) => (
                <a key={t.tag} className="tag" data-tag={t.tag} href="#">
                  #{t.tag} <small>{t.n}</small>
                </a>
              ))}
              {!data.tags.length && <span className="sutil">Nenhuma tag.</span>}
            </p>
          </section>

          {e.quebrados.length > 0 && (
            <section className="cartao">
              <h2>Links quebrados</h2>
              <ul className="lista-simples">
                {e.quebrados.slice(0, 30).map((q, i) => (
                  <li key={i}>
                    <a href={urlNota(q.origem.slug)}>{q.origem.titulo}</a> →{" "}
                    <a className="quebrado" href={"/nova?titulo=" + encodeURIComponent(q.alvo)}>
                      {q.alvo}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {e.isoladas.length > 0 && (
            <section className="cartao">
              <h2>
                Notas isoladas <span className="sutil">(sem links)</span>
              </h2>
              <ul className="lista-simples">
                {e.isoladas.slice(0, 30).map((n) => (
                  <li key={n.path}>
                    <a href={urlNota(n.slug)}>{n.titulo}</a>
                  </li>
                ))}
              </ul>
              {e.isoladas.length > 30 && <p className="sutil">… e mais {e.isoladas.length - 30}.</p>}
            </section>
          )}

          {(data.conflitos.length > 0 || data.com_erro.length > 0) && (
            <section className="cartao alerta">
              <h2>Atenção</h2>
              {data.conflitos.length > 0 && (
                <>
                  <p>Conflitos do Syncthing (resolva e apague a cópia):</p>
                  <ul className="lista-simples">
                    {data.conflitos.map((c) => (
                      <li key={c}>
                        <code>{c}</code>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {data.com_erro.length > 0 && (
                <>
                  <p>Notas com frontmatter inválido:</p>
                  <ul className="lista-simples">
                    {data.com_erro.map((n) => (
                      <li key={n.path}>
                        <a href={urlNota(n.slug)}>{n.titulo}</a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
      </>
    );
  })();

  return (
    <div className="centro-conteudo" data-modo="inicio">
      <CentroTopo trilha={<Trilha atual="Início" />} />
      <div className="centro-pagina">
        {msg && <p className={"aviso " + (msg.ok ? "ok" : "erro")}>{msg.texto}</p>}
        {corpo}
        <div className="rodape-acoes">
          <span className="sutil">Dispositivo: {sessao?.dispositivo}</span>
          <button className="botao" type="button" onClick={aoReindexar} disabled={reindexar.isPending}>
            <Icone nome="atualizar" />
            <span>Reindexar agora</span>
          </button>
        </div>
      </div>
    </div>
  );
}
