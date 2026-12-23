// Painel direito da nota: navegação pelos títulos (# a ######) em árvore; o título em que a
// leitura está fica na cor de destaque (acompanha a rolagem do centro). No modo de edição, os
// títulos, o atual e o "ir até" vêm do editor (navegacaoEdicao.ts), ao vivo enquanto se digita.
import "./navegacao.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import { ehCelular, usePaineis } from "../../app/layout/paineis";
import { CabecalhoPainel } from "../../app/layout/partes";
import { Icone } from "../../ui/Icone";
import { arvore, indiceAtual, NIVEL_MAXIMO, type No } from "./arvore";
import { useNota } from "./consultas";
import { useNavegacaoEdicao } from "./navegacaoEdicao";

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
      const tops = ids.map((i) => {
        const h = document.getElementById(i);
        return h && centro.contains(h) && h.offsetParent !== null ? h.getBoundingClientRect().top : null;
      });
      const k = indiceAtual(tops, limite);
      const id = k >= 0 ? ids[k] : null;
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

function escolher(ir: (id: string) => void, id: string) {
  if (ehCelular()) usePaineis.getState().fecharGavetas();
  ir(id);
}

function Ramo({ nos, atual, ir }: { nos: No[]; atual: string | null; ir?: (id: string) => void }) {
  return (
    <ul>
      {nos.map((n) => (
        <li key={n.id}>
          <a
            // na leitura é uma âncora (o interceptador de links rola); na edição, um botão que chama o editor
            {...(ir
              ? {
                  role: "button",
                  tabIndex: 0,
                  onClick: () => escolher(ir, n.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    escolher(ir, n.id);
                  },
                }
              : { href: "#" + encodeURIComponent(n.id) })}
            data-alvo={n.id}
            title={n.texto}
            className={n.id === atual ? "ativo" : undefined}
            aria-current={n.id === atual ? "location" : undefined}
          >
            <Icone nome={"h" + n.nivel} />
            <span className="navegacao-texto">{n.texto}</span>
          </a>
          {n.filhos.length > 0 && <Ramo nos={n.filhos} atual={atual} ir={ir} />}
        </li>
      ))}
    </ul>
  );
}

export function Navegacao() {
  const slug = useParams().slug ?? "";
  const { data } = useNota(slug);
  const edicao = useNavegacaoEdicao();
  const editando = edicao.ativo;
  const topicos = editando ? edicao.titulos : data?.topicos;
  const nos = useMemo(() => arvore(topicos ?? []), [topicos]);
  const ids = useMemo(() => (editando ? [] : (data?.topicos ?? []).filter((t) => t.nivel <= NIVEL_MAXIMO).map((t) => t.id)), [data, editando]);
  const atualLeitura = useAtual(ids);
  const atual = editando ? edicao.atual : atualLeitura;
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    ref.current?.querySelector(".ativo")?.scrollIntoView({ block: "nearest" });
  }, [atual]);

  return (
    <>
      <CabecalhoPainel titulo="Navegação" />
      {nos.length > 0 && (
        <nav className="navegacao" aria-label="Navegação da nota" ref={ref}>
          <Ramo nos={nos} atual={atual} ir={editando ? edicao.ir : undefined} />
        </nav>
      )}
      {(data || editando) && !nos.length && <p className="sutil pequeno painel-vazio">Esta nota não tem títulos.</p>}
    </>
  );
}

/** Painel direito das outras telas (grafo, cards, início…): em branco por enquanto. */
export function PainelEmBranco() {
  return <CabecalhoPainel titulo="" />;
}
