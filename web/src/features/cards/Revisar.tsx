// Revisão (FSRS): mostra a frente, Espaço/Enter mostra a resposta, 1–4 respondem.
import "./cards.css";
import { useEffect, useRef, useState } from "react";
import { CentroTopo, useTitulo } from "../../app/layout/partes";
import { urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { avisar } from "../../ui/dialogo";
import { useFila, useResponder } from "./consultas";
import { useFiltrosCards } from "./filtros";
import { NavCards, ROTULOS, TrilhaCards } from "./partes";
import type { Esquemas } from "../../api/cliente";

const MENSAGEM_VAZIA = (
  <p className="sutil">
    Numa nota, escreva <code>pergunta :: resposta</code>, ou a pergunta, uma linha com <code>?</code> e a resposta.
  </p>
);

function Flashcard({ carta }: { carta: Esquemas["Carta"] }) {
  const [verso, setVerso] = useState(false);
  const inicio = useRef(Date.now());
  const responder = useResponder();
  const respostas = useRef<HTMLFormElement>(null);

  function mostrar() {
    if (verso) return false;
    setVerso(true);
    window.setTimeout(() => respostas.current?.querySelector<HTMLButtonElement>("button[data-tecla='3']")?.focus({ preventScroll: true }), 0);
    return true;
  }
  function responderCom(nota: number) {
    if (responder.isPending) return;
    responder.mutate({ card_id: carta.id, nota, ms: Date.now() - inicio.current }, { onError: (e) => avisar(e.message) });
  }

  const ref = useRef({ mostrar, responderCom, verso });
  useEffect(() => {
    ref.current = { mostrar, responderCom, verso };
  });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === " " || e.key === "Enter") {
        if ((e.target as HTMLElement).closest?.("button, a") && ref.current.verso) return;
        if (ref.current.mostrar()) e.preventDefault();
      } else if (/^[1-4]$/.test(e.key) && ref.current.verso) {
        e.preventDefault();
        ref.current.responderCom(Number(e.key));
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, []);

  const tipo = carta.tipo === "novo" || carta.tipo === "aprendendo" ? carta.tipo : "revisao";
  return (
    <article className="flashcard" data-inicio>
      <p className="card-meta">
        <span className={"estado estado-" + tipo}>{carta.tipo}</span>
        <a href={urlNota(carta.path.split("/").pop()!.replace(/\.md$/, ""))}>{carta.titulo}</a>
      </p>
      <Markdown className="frente" html={carta.frente_html} />
      <div className="verso markdown" hidden={!verso}>
        <hr />
        {verso && <Markdown html={carta.verso_html} />}
      </div>
      {!verso && (
        <button type="button" className="botao primario pilula mostrar" data-mostrar onClick={mostrar}>
          Mostrar resposta
        </button>
      )}
      <form className="respostas" hidden={!verso} ref={respostas} onSubmit={(e) => e.preventDefault()}>
        <input type="hidden" name="card_id" value={carta.id} />
        {Object.entries(ROTULOS).map(([n, rotulo]) => (
          <button key={n} type="button" className={"botao nota-" + n} data-tecla={n} disabled={responder.isPending} onClick={() => responderCom(Number(n))}>
            {rotulo}
            <small>{carta.intervalos[n]}</small>
          </button>
        ))}
      </form>
    </article>
  );
}

export function Revisar() {
  useTitulo("Cards");
  const f = useFiltrosCards();
  const { data } = useFila(f);
  const r = data?.resumo;
  return (
    <div className="centro-conteudo" data-modo="cards" data-visao="revisar">
      <CentroTopo trilha={<TrilhaCards visao="revisar" f={f} />} acoes={<NavCards visao="revisar" f={f} />} />
      <div className="centro-pagina tela-revisao">
        {r && (
          <section id="carta" className="carta-area">
            <p className="contadores">
              <span title="Para revisar" className={r.pendentes ? "atencao" : undefined}>
                <strong>{r.pendentes}</strong> para revisar
              </span>
              <span title="Novos (limite diário)">
                <strong>{r.novos}</strong> novos
              </span>
              <span title="Revisões feitas hoje" className="sutil">
                <strong>{r.revisados_hoje}</strong> feitas hoje
              </span>
            </p>
            {data.carta ? (
              <Flashcard key={data.carta.id} carta={data.carta} />
            ) : r.total ? (
              <div className="flashcard vazio">
                <Icone nome="vazio" className="status-icone" />
                <p className="title-2">Revisão concluída por hoje. 🎉</p>
                {r.aprendendo_em_breve > 0 && <p className="sutil">{r.aprendendo_em_breve} cartão(ões) em aprendizado voltam em alguns minutos.</p>}
                {!r.novos_restantes && <p className="sutil">Limite diário de cartões novos atingido.</p>}
              </div>
            ) : (
              <div className="flashcard vazio">
                <Icone nome="cards" className="status-icone" />
                <p className="title-2">Nenhum flashcard{f.tag.length || f.cat.length || f.nota ? " com esses filtros" : ""}.</p>
                {MENSAGEM_VAZIA}
              </div>
            )}
          </section>
        )}
        <p className="sutil pequeno atalhos">
          Atalhos: <kbd>Espaço</kbd> mostra a resposta · <kbd>1</kbd>–<kbd>4</kbd> respondem.
        </p>
      </div>
    </div>
  );
}

export { MENSAGEM_VAZIA };
