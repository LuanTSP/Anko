// Painel direito do grafo: busca (#tag @categoria filtram; texto destaca), isoladas e ilhas.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { CabecalhoPainel } from "../../app/layout/partes";
import { useAtrasado, useCampo } from "../../ui/campo";
import { useGrafoEstado } from "./estado";

export function PainelGrafo() {
  const [params, setParams] = useSearchParams();
  const { isoladas, info, ilhas, focar, definir } = useGrafoEstado();
  const [busca, setBusca] = useState(params.get("q") ?? "");
  const campo = useCampo(busca, setBusca);
  const atrasada = useAtrasado(busca.trim(), 300);

  // a busca vai para a URL (?q=), de onde o grafo lê
  useEffect(() => {
    if ((params.get("q") ?? "") === atrasada) return;
    setParams(atrasada ? { q: atrasada } : {}, { replace: true });
  }, [atrasada, params, setParams]);

  return (
    <>
      <CabecalhoPainel titulo="Filtros do grafo" />
      <form className="filtros-grafo" id="grafo-filtros" onSubmit={(e) => e.preventDefault()}>
        <label>
          Filtrar
          <input type="search" id="grafo-busca" name="q" ref={campo} placeholder="#tag @categoria texto" autoComplete="off" />
          <small className="sutil caption">#tag e @categoria filtram (incluindo filhas); o texto destaca.</small>
        </label>
        <label className="chip">
          <input type="checkbox" id="grafo-orfas" checked={isoladas} onChange={(e) => definir({ isoladas: e.target.checked })} /> Mostrar isoladas
        </label>
        <p id="grafo-info" className="sutil pequeno">
          {info}
        </p>
      </form>
      <section className="ilhas">
        <h3>Ilhas</h3>
        <p className="sutil pequeno">Clique para focar.</p>
        <ul id="grafo-ilhas" className="lista-ilhas">
          {ilhas.map((i) => (
            <li key={String(i.grupo)}>
              <button type="button" className="ilha" onClick={() => focar(i.grupo)}>
                <span className="ilha-cor" style={{ background: i.cor }} />
                <span className="ilha-texto">{i.rotulo}</span>
                <small>{i.sub}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
