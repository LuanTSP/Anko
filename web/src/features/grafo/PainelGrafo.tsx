// Painel direito do grafo: busca que destaca (#tag @categoria texto, na URL ?q=) e a lista de ilhas;
// clicar numa ilha dá o zoom nela (o centro observa useEstadoGrafo). Ilha de categoria ou tag = anel,
// de notas = ponto cheio, notas soltas = ponto cinza (a mesma linguagem do desenho).
import { useRef } from "react";
import { useSearchParams } from "react-router";
import { CabecalhoPainel } from "../../app/layout/partes";
import { navegar } from "../../app/navegacao";
import { useCampo } from "../../ui/campo";
import { corIlha, corOutras, useTema } from "./cores";
import { useEstadoGrafo } from "./estado";
import { buscaVazia, lerBusca, urlGrafo, visaoDe, type Ilha } from "./modelo";
import "./painel.css";

export function PainelGrafo() {
  const [params] = useSearchParams();
  const busca = params.get("q") ?? "";
  const { ilhas, focada, achados, focar } = useEstadoGrafo();
  const tema = useTema();
  const timer = useRef(0);
  // a URL muda ~250 ms depois de parar de digitar (a visão é lida na hora, pode ter mudado)
  const campo = useCampo(busca, (v) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const visao = visaoDe(new URLSearchParams(location.search).get("visao"));
      navegar(urlGrafo(visao, v.trim() ? v : ""), { replace: true });
    }, 250);
  });
  const buscando = !buscaVazia(lerBusca(busca));
  const ligadas = ilhas.filter((i) => !i.soltas).length;
  const cor = (i: Ilha) => (i.soltas ? corOutras(tema) : corIlha(i.grupo, tema));

  return (
    <>
      <CabecalhoPainel titulo="Grafo" />
      <form className="painel-busca barra continua" onSubmit={(e) => e.preventDefault()}>
        <input id="busca-grafo" ref={campo} type="search" name="q" placeholder="Destacar… #tag @categoria texto" aria-label="Destacar no grafo" autoComplete="off" />
      </form>
      {buscando && (
        <p className="painel-busca-resumo pequeno" aria-live="polite">
          {achados.size ? (
            <>
              <span className="contagem atencao-4">{achados.size}</span> em destaque
            </>
          ) : (
            <span className="sutil">Nada encontrado</span>
          )}
        </p>
      )}
      <section className="ilhas" aria-labelledby="ilhas-titulo">
        <h2 id="ilhas-titulo" className="painel-secao">
          Ilhas <span className="contagem">{ligadas}</span>
        </h2>
        {ilhas.length ? (
          <ul>
            {ilhas.map((i) => {
              const k = buscando ? i.ids.filter((id) => achados.has(id)).length : 0;
              const classe = ["ilha-item", focada === i.chave && "ativo", buscando && !k && "apagada"].filter(Boolean).join(" ");
              const titulo = i.soltas
                ? `${i.notas} nota${i.notas === 1 ? "" : "s"} sem nenhuma ligação`
                : i.anel
                  ? `${i.principal === "tag" ? "Tag" : "Categoria"} ${i.rotulo}: ${i.notas} nota${i.notas === 1 ? "" : "s"}`
                  : `Ilha de ${i.notas} notas em volta de ${i.rotulo}`;
              return (
                <li key={i.chave}>
                  <button type="button" className={classe} data-ilha={i.chave} title={titulo} aria-pressed={focada === i.chave} onClick={() => focar(i.chave)}>
                    <span className={"ilha-marca" + (i.anel ? " anel" : "")} style={i.anel ? { borderColor: cor(i) } : { background: cor(i) }} />
                    <span className="ilha-nome">{i.rotulo}</span>
                    {k > 0 ? <span className="contagem atencao-4">{k}</span> : <span className="contagem">{i.notas}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="sutil pequeno ilhas-vazio">Nenhuma nota no grafo.</p>
        )}
      </section>
    </>
  );
}
