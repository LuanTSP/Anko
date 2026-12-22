// Grafo interativo (force-graph): notas ligadas por [[links]], sem direção; cor = ilha.
// Clicar num nó abre a nota em outra aba (o grafo fica na aba dele). Filtros no painel direito.
import "./grafo.css";
import ForceGraph from "force-graph";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { abrirEmAba, urlNota } from "../../app/navegacao";
import { MAX_CORES, corIlha, corOutras, useTema } from "./cores";
import { useGrafo } from "./consultas";
import { partesDaBusca, useGrafoEstado, type Ilha } from "./estado";

interface No {
  id: string;
  rotulo: string;
  grupo: number;
  slug?: string | null;
  tags: string[];
  grau: number;
  x?: number;
  y?: number;
}
type Ligacao = { source: string; target: string };

const css = (nome: string, padrao: string) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || padrao;

function legenda(nos: No[], tema: ReturnType<typeof useTema>): Ilha[] {
  const grupos = new Map<number, { total: number; exemplo: No }>();
  for (const n of nos) {
    const g = grupos.get(n.grupo) ?? { total: 0, exemplo: n };
    g.total += 1;
    if (n.grau > g.exemplo.grau) g.exemplo = n;
    grupos.set(n.grupo, g);
  }
  const ordenados = [...grupos.entries()].sort((a, b) => a[0] - b[0]);
  const ilhas: Ilha[] = ordenados
    .filter(([g]) => g < MAX_CORES)
    .map(([g, v]) => ({ grupo: g, rotulo: v.exemplo.rotulo, sub: v.total + (v.total === 1 ? " nota" : " notas"), cor: corIlha(g, tema) }));
  const outras = ordenados.filter(([g]) => g >= MAX_CORES);
  if (outras.length) {
    const total = outras.reduce((s, [, v]) => s + v.total, 0);
    ilhas.push({ grupo: "outras", rotulo: "Outras ilhas", sub: `${outras.length} ilhas · ${total} notas`, cor: corOutras(tema) });
  }
  return ilhas;
}

export function GrafoPagina() {
  useTitulo("Grafo");
  const [params] = useSearchParams();
  const busca = params.get("q") ?? "";
  const { filtro, texto } = partesDaBusca(busca);
  const isoladas = useGrafoEstado((s) => s.isoladas);
  const { data } = useGrafo(filtro, isoladas);
  const tema = useTema();
  const el = useRef<HTMLDivElement>(null);
  const grafo = useRef<ForceGraph<No, Ligacao> | null>(null);
  const destaque = useRef(new Set<string>());
  const ajustar = useRef(true);

  // cria o force-graph uma vez
  useEffect(() => {
    const div = el.current!;
    const textoCor = css("--grafo-texto", "#333");
    const linkCor = css("--grafo-link", "#999");
    const acento = css("--accent-bg", "#e95420");
    const fonte = css("--fonte", "system-ui, sans-serif");
    const g = new ForceGraph<No, Ligacao>(div)
      .backgroundColor("rgba(0,0,0,0)")
      .nodeId("id")
      .nodeLabel((n) => n.rotulo + (n.tags.length ? "  #" + n.tags.join(" #") : ""))
      .nodeVal((n) => 1 + n.grau)
      .linkColor(() => linkCor)
      .cooldownTime(4000)
      .onNodeClick((n) => {
        if (n.slug) abrirEmAba(urlNota(n.slug), n.rotulo, "nota");
      })
      .onEngineStop(() => {
        if (ajustar.current && !destaque.current.size) g.zoomToFit(400, 60);
        ajustar.current = false;
      })
      .nodeCanvasObjectMode(() => "after")
      .nodeCanvasObject((n, ctx, escala) => {
        const marcado = destaque.current.has(n.id);
        const r = Math.sqrt(1 + n.grau) * 4;
        if (marcado) {
          ctx.beginPath();
          ctx.arc(n.x!, n.y!, r + 4, 0, 2 * Math.PI);
          ctx.strokeStyle = acento;
          ctx.lineWidth = 2 / escala;
          ctx.stroke();
        }
        if (escala < 1.6 && !marcado) return;
        ctx.font = `${12 / escala}px ${fonte}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = textoCor;
        ctx.fillText(n.rotulo, n.x!, n.y! + r / 2 + 4);
      });
    grafo.current = g;
    const obs = new ResizeObserver(() => {
      if (div.clientWidth) g.width(div.clientWidth).height(div.clientHeight);
    });
    obs.observe(div);
    useGrafoEstado.getState().definir({
      focar: (grupo) => g.zoomToFit(500, 60, (n) => (grupo === "outras" ? n.grupo >= MAX_CORES : n.grupo === grupo)),
    });
    return () => {
      obs.disconnect();
      g.pauseAnimation();
      g._destructor();
      grafo.current = null;
      useGrafoEstado.getState().definir({ focar: () => {}, ilhas: [], info: "" });
    };
  }, []);

  // cores conforme o tema
  useEffect(() => {
    grafo.current?.nodeColor((n) => corIlha(n.grupo, tema));
  }, [tema]);

  // dados novos (filtro ou vault mudou)
  useEffect(() => {
    const g = grafo.current;
    if (!g || !data) return;
    const grau = new Map<string, number>();
    for (const a of data.arestas) {
      grau.set(a.origem, (grau.get(a.origem) ?? 0) + 1);
      grau.set(a.destino, (grau.get(a.destino) ?? 0) + 1);
    }
    const nos: No[] = data.nos.map((n) => ({ id: n.id, rotulo: n.rotulo, grupo: n.grupo, slug: n.slug, tags: n.tags ?? [], grau: grau.get(n.id) ?? 0 }));
    const ligacoes: Ligacao[] = data.arestas.map((a) => ({ source: a.origem, target: a.destino }));
    ajustar.current = true;
    g.graphData({ nodes: nos, links: ligacoes });
    const ilhas = new Set(nos.map((n) => n.grupo)).size;
    useGrafoEstado.getState().definir({
      info: `${nos.length} notas · ${ligacoes.length} links · ${ilhas} ilhas`,
      ilhas: legenda(nos, tema),
    });
    const t = window.setTimeout(() => {
      if (ajustar.current && !destaque.current.size) g.zoomToFit(400, 60);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [data, tema]);

  // texto da busca destaca (e centraliza no primeiro)
  useEffect(() => {
    const g = grafo.current;
    destaque.current.clear();
    const q = texto.trim().toLowerCase();
    if (!g || !q) return;
    let primeiro: No | null = null;
    for (const n of g.graphData().nodes) {
      if (n.rotulo.toLowerCase().includes(q)) {
        destaque.current.add(n.id);
        primeiro ??= n;
      }
    }
    if (primeiro?.x !== undefined) {
      g.centerAt(primeiro.x, primeiro.y, 600);
      g.zoom(3, 600);
    }
  }, [texto, data]);

  return (
    <div className="centro-conteudo centro-grafo" data-modo="grafo">
      <CentroTopo trilha={<Trilha atual="Grafo" />} />
      <div id="grafo" aria-label="Grafo de notas" ref={el} />
    </div>
  );
}
