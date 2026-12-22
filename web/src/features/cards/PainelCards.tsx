// Painel direito dos cards: resumo de hoje, previsão de 7 dias e filtros (nota, tags, categorias).
import { useLocation } from "react-router";
import { CabecalhoPainel } from "../../app/layout/partes";
import { navegar, urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { useCategorias } from "../explorador/consultas";
import { useTags } from "../tags/consultas";
import { useFila, usePrevisao } from "./consultas";
import { qs, useFiltrosCards, type FiltrosCards } from "./filtros";
import { useNotaDoFiltro } from "./partes";

export function PainelCards() {
  const { pathname } = useLocation();
  const base = pathname === "/cards/todos" ? "/cards/todos" : "/cards";
  const f = useFiltrosCards();
  const r = useFila(f).data?.resumo;
  const previsao = usePrevisao(f).data ?? [];
  const tags = useTags().data ?? [];
  const categorias = useCategorias().data ?? [];
  const nota = useNotaDoFiltro(f.nota);
  const url = (m: Partial<FiltrosCards>) => base + qs({ ...f, ...m });
  const alternar = (lista: string[], v: string, on: boolean) => (on ? [...lista, v] : lista.filter((x) => x !== v));

  return (
    <>
      <CabecalhoPainel titulo="Cards" />
      <section id="cards-resumo" className="painel-secao cards-resumo">
        <h3>
          Hoje{(f.tag.length > 0 || !!f.nota) && <span className="sutil"> · filtrado</span>}
        </h3>
        <dl className="metricas-cards">
          {(
            [
              ["Para revisar", r?.pendentes],
              ["Novos", r?.novos],
              ["Feitas hoje", r?.revisados_hoje],
              ["Total", r?.total],
            ] as const
          ).map(([rotulo, v]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd>{v ?? 0}</dd>
            </div>
          ))}
        </dl>
        {!!r?.aprendendo_em_breve && <p className="sutil pequeno">{r.aprendendo_em_breve} em aprendizado voltam em alguns minutos.</p>}
        {r && !r.novos_restantes && !!r.total && <p className="sutil pequeno">Limite diário de novos atingido.</p>}
      </section>
      <section className="painel-secao">
        <h3>Próximos 7 dias</h3>
        <ul id="cards-previsao" className="previsao">
          {previsao.map((d, i) => (
            <li key={d.rotulo} className={i === 0 && d.n ? "atencao-1" : undefined}>
              <span>{d.rotulo}</span>
              <span className={d.n ? undefined : "sutil"}>{d.n}</span>
            </li>
          ))}
        </ul>
      </section>
      <form id="cards-filtros" className="painel-secao filtros-cards" onSubmit={(e) => e.preventDefault()}>
        {f.nota && (
          <>
            <h3>Nota</h3>
            <p className="filtro-nota">
              <a href={urlNota(nota?.slug ?? f.nota)} title={nota?.path}>
                {nota?.titulo ?? f.nota}
              </a>
              <a className="icone-botao pequeno" href={url({ nota: "" })} title="Remover filtro de nota" aria-label="Remover filtro de nota">
                <Icone nome="fechar" />
              </a>
            </p>
          </>
        )}
        <h3>Tags</h3>
        <ul className="lista-tags">
          {tags.map((t) => (
            <li key={t.tag}>
              <label>
                <input
                  type="checkbox"
                  name="tag"
                  value={t.tag}
                  checked={f.tag.includes(t.tag)}
                  onChange={(e) => navegar(url({ tag: alternar(f.tag, t.tag, e.target.checked) }), { replace: true })}
                />
                <span>#{t.tag}</span>
                <small>{t.n}</small>
              </label>
            </li>
          ))}
          {!tags.length && <li className="sutil pequeno">Nenhuma tag.</li>}
        </ul>
        {f.tag.length > 0 && (
          <a className="pequeno" href={url({ tag: [] })}>
            Limpar tags
          </a>
        )}
        <h3>Categorias</h3>
        <ul className="lista-tags lista-categorias">
          {categorias.map((c) => (
            <li key={c} style={{ "--nivel": c.split("/").length - 1 } as React.CSSProperties}>
              <label title={"@" + c}>
                <input
                  type="checkbox"
                  name="cat"
                  value={c}
                  checked={f.cat.includes(c)}
                  onChange={(e) => navegar(url({ cat: alternar(f.cat, c, e.target.checked) }), { replace: true })}
                />
                <Icone nome="pasta" />
                <span>{c.split("/").pop()}</span>
              </label>
            </li>
          ))}
          {!categorias.length && <li className="sutil pequeno">Nenhuma categoria. Crie pastas no explorador.</li>}
        </ul>
        {f.cat.length > 0 && (
          <a className="pequeno" href={url({ cat: [] })}>
            Limpar categorias
          </a>
        )}
      </form>
    </>
  );
}
