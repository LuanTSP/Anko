// Painel direito da nota: tópicos (cabeçalhos), com o atual destacado conforme a rolagem.
import "./topicos.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import { CabecalhoPainel } from "../../app/layout/partes";
import { useNota } from "./consultas";

export function Topicos() {
  const slug = useParams().slug ?? "";
  const { data, error } = useNota(slug);
  const topicos = useMemo(() => data?.topicos ?? [], [data]);
  const [atual, setAtual] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const centro = document.getElementById("centro");
    if (!centro || !topicos.length) return;
    let quadro = 0;
    const atualizar = () => {
      quadro = 0;
      const limite = centro.getBoundingClientRect().top + 96;
      let id: string | null = null;
      for (const t of topicos) {
        const h = document.getElementById(t.id);
        if (!h || !centro.contains(h)) continue;
        if (id === null || h.getBoundingClientRect().top <= limite) id = t.id;
        else break;
      }
      setAtual(id);
    };
    const aoRolar = () => {
      if (!quadro) quadro = window.requestAnimationFrame(atualizar);
    };
    const inicio = window.requestAnimationFrame(atualizar);
    centro.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.cancelAnimationFrame(inicio);
      window.cancelAnimationFrame(quadro);
      centro.removeEventListener("scroll", aoRolar);
    };
  }, [topicos]);

  useEffect(() => {
    ref.current?.querySelector(".ativo")?.scrollIntoView({ block: "nearest" });
  }, [atual]);

  if (error) return <PainelVazio />;
  const minimo = Math.min(...topicos.map((t) => t.nivel));
  return (
    <>
      <CabecalhoPainel titulo="Tópicos" />
      {topicos.length ? (
        <nav className="topicos" aria-label="Tópicos da nota" ref={ref}>
          <ul>
            {topicos.map((t) => (
              <li key={t.id} className={"nivel-" + (t.nivel - minimo)}>
                <a href={"#" + encodeURIComponent(t.id)} data-alvo={t.id} title={t.texto} className={t.id === atual ? "ativo" : undefined}>
                  {t.texto}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <p className="sutil pequeno painel-vazio">{data ? "Esta nota não tem cabeçalhos." : ""}</p>
      )}
    </>
  );
}

export function PainelVazio() {
  return (
    <>
      <CabecalhoPainel titulo="Tópicos" />
      <p className="sutil pequeno painel-vazio">Abra uma nota no explorador para ver os tópicos dela aqui.</p>
    </>
  );
}
