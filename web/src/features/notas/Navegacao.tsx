// Painel direito da nota: navegação pelos títulos #, ## e ### em árvore; o título em que a
// leitura está fica na cor de destaque (acompanha a rolagem do centro).
import "./navegacao.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import { CabecalhoPainel } from "../../app/layout/partes";
import { arvore, NIVEL_MAXIMO, type No } from "./arvore";
import { useNota } from "./consultas";

/** O título atual: o último que já passou do topo do centro (ignora os escondidos numa seção recolhida). */
function useAtual(ids: string[]): string | null {
  const [atual, setAtual] = useState<string | null>(null);
  useEffect(() => {
    const centro = document.getElementById("centro");
    if (!centro || !ids.length) return setAtual(null);
    let quadro = 0;
    const atualizar = () => {
      quadro = 0;
      const caixa = centro.getBoundingClientRect();
      // no fim da rolagem, os últimos títulos não chegam ao topo: vale o último que aparece na tela
      const noFim = centro.scrollTop > 0 && centro.scrollTop + centro.clientHeight >= centro.scrollHeight - 2;
      const limite = noFim ? caixa.bottom - 24 : caixa.top + 64; // 64: um pouco abaixo do scroll-margin-top (50) dos títulos
      let id: string | null = null;
      for (const i of ids) {
        const h = document.getElementById(i);
        if (!h || !centro.contains(h) || h.offsetParent === null) continue;
        if (id === null || h.getBoundingClientRect().top <= limite) id = i;
        else break;
      }
      setAtual(id);
    };
    const pedir = () => {
      if (!quadro) quadro = window.requestAnimationFrame(atualizar);
    };
    pedir();
    centro.addEventListener("scroll", pedir, { passive: true });
    // recolher/abrir uma seção muda o que está visível sem rolar
    const obs = new MutationObserver(pedir);
    obs.observe(centro, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true });
    return () => {
      window.cancelAnimationFrame(quadro);
      centro.removeEventListener("scroll", pedir);
      obs.disconnect();
    };
  }, [ids]);
  return atual;
}

function Ramo({ nos, atual }: { nos: No[]; atual: string | null }) {
  return (
    <ul>
      {nos.map((n) => (
        <li key={n.id}>
          <a
            href={"#" + encodeURIComponent(n.id)}
            data-alvo={n.id}
            title={n.texto}
            className={n.id === atual ? "ativo" : undefined}
            aria-current={n.id === atual ? "location" : undefined}
          >
            {n.texto}
          </a>
          {n.filhos.length > 0 && <Ramo nos={n.filhos} atual={atual} />}
        </li>
      ))}
    </ul>
  );
}

export function Navegacao() {
  const slug = useParams().slug ?? "";
  const { data } = useNota(slug);
  const nos = useMemo(() => arvore(data?.topicos ?? []), [data]);
  const ids = useMemo(() => (data?.topicos ?? []).filter((t) => t.nivel <= NIVEL_MAXIMO).map((t) => t.id), [data]);
  const atual = useAtual(ids);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.querySelector(".ativo")?.scrollIntoView({ block: "nearest" });
  }, [atual]);

  return (
    <>
      <CabecalhoPainel titulo="Navegação" />
      {nos.length > 0 && (
        <nav className="navegacao" aria-label="Navegação da nota" ref={ref}>
          <Ramo nos={nos} atual={atual} />
        </nav>
      )}
      {data && !nos.length && <p className="sutil pequeno painel-vazio">Esta nota não tem títulos.</p>}
    </>
  );
}

/** Painel direito das outras telas (grafo, cards, início…): em branco por enquanto. */
export function PainelEmBranco() {
  return <CabecalhoPainel titulo="" />;
}
