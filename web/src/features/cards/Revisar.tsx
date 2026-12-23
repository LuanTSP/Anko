// Revisão (FSRS), pensada primeiro para o celular: o progresso do dia em cima, o card ocupando a tela
// (tocar nele mostra a resposta) e as respostas numa barra embaixo, ao alcance do polegar.
// No computador: a mesma coluna, centrada; Espaço/Enter mostra a resposta e 1–4 respondem.
import "./cards.css";
import { useEffect, useRef, useState } from "react";
import { CentroTopo, useTitulo } from "../../app/layout/partes";
import { urlNota } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { avisar } from "../../ui/dialogo";
import { useFila, useResponder } from "./consultas";
import { useFiltrosCards } from "./filtros";
import { progresso } from "./fila";
import { FiltroNota, ROTULOS, TrilhaCards } from "./partes";
import type { Esquemas } from "../../api/cliente";

type Resumo = Esquemas["ResumoFila"];

const TIPO: Record<string, string> = { novo: "novo", aprendendo: "aprendendo" };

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

  const slug = carta.path.split("/").pop()!.replace(/\.md$/, "");
  return (
    <>
      <article
        className={"flashcard" + (verso ? " virado" : "")}
        data-inicio
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("a, button")) mostrar();
        }}
      >
        <input type="hidden" name="card_id" value={carta.id} />
        <header className="card-meta">
          <a className="card-nota" href={urlNota(slug)} title="Abrir a nota">
            <Icone nome="nota" />
            {carta.titulo}
          </a>
          <span className={"estado estado-" + (TIPO[carta.tipo] ?? "revisao")}>{carta.tipo}</span>
        </header>
        <div className="flashcard-corpo">
          <Markdown className="frente" html={carta.frente_html} />
          {verso && (
            <div className="verso">
              <Markdown html={carta.verso_html} />
            </div>
          )}
        </div>
        {!verso && (
          <p className="flashcard-dica">
            <span className="so-toque">Toque para ver a resposta</span>
            <span className="so-teclado">
              <kbd>Espaço</kbd> mostra a resposta
            </span>
          </p>
        )}
      </article>
      <div className="revisao-doca">
        {!verso ? (
          <button type="button" className="botao primario mostrar" data-mostrar onClick={mostrar}>
            Mostrar resposta
          </button>
        ) : (
          <form className="respostas" ref={respostas} onSubmit={(e) => e.preventDefault()}>
            {Object.entries(ROTULOS).map(([n, rotulo]) => (
              <button key={n} type="button" className={"botao nota-" + n} data-tecla={n} disabled={responder.isPending} onClick={() => responderCom(Number(n))}>
                <span className="resposta-rotulo">
                  <kbd className="so-teclado">{n}</kbd>
                  {rotulo}
                </span>
                <small>{carta.intervalos[n]}</small>
              </button>
            ))}
          </form>
        )}
      </div>
    </>
  );
}

function Progresso({ r }: { r: Resumo }) {
  const p = progresso(r);
  return (
    <div className="revisao-progresso">
      <div className="progresso-barra" role="progressbar" aria-label="Progresso de hoje" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.fracao * 100)}>
        <span style={{ width: `${p.fracao * 100}%` }} />
      </div>
      <p className="contadores">
        <span>
          {r.pendentes > 0 && (
            <span className="atencao" title="Cards vencidos para revisar agora">
              <strong>{r.pendentes}</strong> para revisar
            </span>
          )}
          {r.pendentes > 0 && r.novos > 0 && " · "}
          {r.novos > 0 && (
            <span title="Cards novos que ainda cabem hoje">
              <strong>{r.novos}</strong> {r.novos === 1 ? "novo" : "novos"}
            </span>
          )}
          {p.faltam === 0 && "Nada para agora"}
        </span>
        <span className="sutil" title="Revisões feitas hoje">
          <strong>{p.feitas}</strong> {p.feitas === 1 ? "feita" : "feitas"} hoje
        </span>
      </p>
    </div>
  );
}

function Fim({ r, filtrada }: { r: Resumo; filtrada: boolean }) {
  if (!r.total)
    return (
      <div className="revisao-fim">
        <Icone nome="cards" className="status-icone" />
        <h2>Nenhum flashcard{filtrada ? " aqui" : " ainda"}</h2>
        <p className="sutil">
          Abra uma nota e use <strong>Novo flashcard</strong>, na seção Flashcards dela. Os cards aparecem aqui para estudar.
        </p>
        {filtrada && (
          <a className="botao pilula" href="/cards">
            Revisar todas as notas
          </a>
        )}
      </div>
    );
  return (
    <div className="revisao-fim">
      <Icone nome="vazio" className="status-icone" />
      <h2>Tudo em dia</h2>
      <p className="sutil">
        {r.revisados_hoje > 0 ? `${r.revisados_hoje} ${r.revisados_hoje === 1 ? "revisão feita" : "revisões feitas"} hoje. ` : ""}
        {r.aprendendo_em_breve > 0
          ? `${r.aprendendo_em_breve} ${r.aprendendo_em_breve === 1 ? "card em aprendizado volta" : "cards em aprendizado voltam"} em alguns minutos.`
          : "Volte amanhã para a próxima revisão."}
      </p>
      {!r.novos_restantes && <p className="sutil pequeno">O limite diário de cards novos foi atingido.</p>}
      {filtrada && (
        <a className="botao pilula" href="/cards">
          Revisar todas as notas
        </a>
      )}
    </div>
  );
}

export function Revisar() {
  useTitulo("Cards");
  const f = useFiltrosCards();
  const { data } = useFila(f);
  const r = data?.resumo;
  return (
    <div className="centro-conteudo" data-modo="cards" data-visao="revisar">
      <CentroTopo trilha={<TrilhaCards f={f} />} acoes={<FiltroNota f={f} />} />
      {r && (
        <section id="carta" className="tela-revisao">
          {r.total > 0 && <Progresso r={r} />}
          {data.carta ? <Flashcard key={data.carta.id} carta={data.carta} /> : <Fim r={r} filtrada={!!(f.nota || f.tag.length || f.cat.length)} />}
        </section>
      )}
    </div>
  );
}
