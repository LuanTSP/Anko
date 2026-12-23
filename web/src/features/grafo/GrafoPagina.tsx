// Grafo interativo (force-graph), em duas visões (?visao=):
// - notas: cada nó é uma nota (cor = ilha); setas de quem cita para a citada.
// - categorias: anéis = categorias (cor = ramo de primeiro nível), setas da filha para a mãe;
//   pontos cinza = notas, ligadas à pasta onde estão.
// Linguagem visual comum: ponto cheio = nota, anel = categoria; laranja (destaque) só para o que o
// usuário aponta (mouse, busca). Clicar numa nota abre em outra aba; numa categoria, filtra o explorador.
import ForceGraph from "force-graph";
import { forceCollide, forceX, forceY } from "d3-force-3d";
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { abrirEmAba, urlNota } from "../../app/navegacao";
import { filtrarExplorador } from "../explorador/estado";
import { corIlha, corOutras, useTema, type Tema } from "./cores";
import { useGrafo } from "./consultas";
import { partesDaBusca } from "./estado";
import { idDe, montar, urlGrafo, visaoDe, VISOES, vizinhanca, type Ligacao, type No, type Visao } from "./modelo";

const css = (nome: string, padrao: string) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || padrao;

// forças: perto, mas sem encostar (colisão pelo raio + folga), e tudo puxado devagar para o centro
const FOLGA = 2.5;
const DISTANCIA: Record<string, number> = { link: 22, subcategoria: 34, contem: 14 };

interface Cores {
  texto: string;
  link: string;
  seta: string;
  acento: string;
  superficie: string;
  fonte: string;
}

export function GrafoPagina() {
  const [params] = useSearchParams();
  const busca = params.get("q") ?? "";
  const visao = visaoDe(params.get("visao"));
  const rotuloVisao = VISOES.find((v) => v.visao === visao)!.rotulo;
  useTitulo("Grafo");
  const { filtro, texto } = partesDaBusca(busca);
  const { data } = useGrafo(filtro, true, visao);
  const tema = useTema();
  const el = useRef<HTMLDivElement>(null);
  const grafo = useRef<ForceGraph<No, Ligacao> | null>(null);
  const destaque = useRef(new Set<string>());
  const vizinhos = useRef(new Map<string, Set<string>>());
  const sobre = useRef<string | null>(null);
  const estado = useRef<{ visao: Visao; tema: Tema; cores: Cores | null }>({ visao, tema, cores: null });
  const ajustar = useRef(true);
  estado.current.visao = visao;
  estado.current.tema = tema;

  // cria o force-graph uma vez; o desenho lê visão, tema e cores de `estado`
  useEffect(() => {
    const div = el.current!;
    const cor = (n: No) => {
      const { visao, tema } = estado.current;
      if (n.tipo === "nota" && visao === "categorias") return corOutras(tema);
      return corIlha(n.grupo, tema);
    };
    // o que está em foco: o nó sob o mouse e seus vizinhos (sem mouse, tudo)
    const emFoco = (id: string) => {
      const s = sobre.current;
      return !s || s === id || !!vizinhos.current.get(s)?.has(id);
    };
    const tocaFoco = (l: Ligacao) => {
      const s = sobre.current;
      return !!s && (idDe(l.source) === s || idDe(l.target) === s);
    };
    const corLigacao = (l: Ligacao, ponta: boolean) => {
      const c = estado.current.cores!;
      if (tocaFoco(l)) return c.acento;
      if (l.tipo === "subcategoria") {
        const origem = typeof l.source === "string" ? null : l.source;
        return origem ? cor(origem) : c.seta;
      }
      return ponta || l.tipo === "contem" ? c.seta : c.link; // nota → categoria: linha curta, um pouco mais forte
    };

    const g = new ForceGraph<No, Ligacao>(div)
      .backgroundColor("rgba(0,0,0,0)")
      .nodeId("id")
      .nodeRelSize(1)
      .nodeVal((n) => n.r * n.r) // raio = √val × 1: a ponta da seta para na borda do nó
      .nodeLabel((n) =>
        n.tipo === "categoria"
          ? `Categoria ${n.categoria} · ${n.notas} nota${n.notas === 1 ? "" : "s"}`
          : n.rotulo + (n.tags.length ? "  #" + n.tags.join(" #") : ""),
      )
      .linkColor((l) => corLigacao(l, false))
      .linkWidth((l) => (l.tipo === "subcategoria" ? 1.6 : 1) + (tocaFoco(l) ? 0.8 : 0))
      .linkCurvature((l) => (l.mutua ? 0.25 : 0))
      .linkDirectionalArrowLength((l) => (l.tipo === "contem" ? 0 : 5))
      .linkDirectionalArrowRelPos(1)
      .linkDirectionalArrowColor((l) => corLigacao(l, true))
      .linkVisibility((l) => !sobre.current || tocaFoco(l) || l.tipo === "subcategoria")
      .d3AlphaDecay(0.012) // esfria devagar: os grupos vão se juntando com o tempo
      .d3VelocityDecay(0.35)
      .cooldownTime(15000)
      .onNodeHover((n) => {
        sobre.current = n?.id ?? null;
        div.style.cursor = n ? "pointer" : "";
      })
      .onNodeClick((n) => {
        if (n.tipo === "categoria") filtrarExplorador("@" + n.categoria.replace(/\s+/g, "-"));
        else if (n.slug) abrirEmAba(urlNota(n.slug), n.rotulo, "nota");
      })
      .onEngineStop(() => {
        if (ajustar.current && !destaque.current.size) g.zoomToFit(400, 60);
        ajustar.current = false;
      })
      .nodePointerAreaPaint((n, c, ctx) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(n.x!, n.y!, n.r + 2, 0, 2 * Math.PI);
        ctx.fill();
      })
      .nodeCanvasObjectMode(() => "replace")
      .nodeCanvasObject((n, ctx, escala) => {
        const c = estado.current.cores!;
        const x = n.x!;
        const y = n.y!;
        const marcado = destaque.current.has(n.id) || sobre.current === n.id;
        ctx.globalAlpha = emFoco(n.id) ? 1 : 0.2;
        ctx.beginPath();
        ctx.arc(x, y, n.r, 0, 2 * Math.PI);
        if (n.tipo === "categoria") {
          // anel: superfície por dentro, um véu da cor do ramo e a borda grossa na cor do ramo
          ctx.fillStyle = c.superficie;
          ctx.fill();
          const a = ctx.globalAlpha;
          ctx.globalAlpha = a * 0.18;
          ctx.fillStyle = cor(n);
          ctx.fill();
          ctx.globalAlpha = a;
          ctx.strokeStyle = cor(n);
          ctx.lineWidth = n.nivel === 1 ? 3 : 2.2;
          ctx.stroke();
        } else {
          // ponto cheio com um contorno da superfície, para separar vizinhos
          ctx.fillStyle = cor(n);
          ctx.fill();
          ctx.strokeStyle = c.superficie;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (marcado) {
          ctx.beginPath();
          ctx.arc(x, y, n.r + 3 / escala + 1, 0, 2 * Math.PI);
          ctx.strokeStyle = c.acento;
          ctx.lineWidth = 2 / escala;
          ctx.stroke();
        }
        // rótulos: categorias sempre; notas com zoom, sob o mouse (e vizinhas) ou na busca
        const s = sobre.current;
        const perto = escala >= (estado.current.visao === "categorias" ? 2.2 : 1.6);
        const mostra = n.tipo === "categoria" || marcado || (s ? emFoco(n.id) : perto);
        if (mostra) {
          const tam = (n.tipo === "categoria" && n.nivel === 1 ? 13 : 12) / escala;
          const peso = n.tipo === "categoria" ? (n.nivel === 1 ? 700 : 600) : marcado ? 600 : 400;
          ctx.font = `${peso} ${tam}px ${c.fonte}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          const ty = y + n.r + 3 / escala;
          ctx.lineJoin = "round";
          ctx.lineWidth = 3 / escala;
          ctx.strokeStyle = c.superficie;
          ctx.strokeText(n.rotulo, x, ty);
          ctx.fillStyle = marcado ? c.acento : c.texto;
          ctx.fillText(n.rotulo, x, ty);
        }
        ctx.globalAlpha = 1;
      });
    g.d3Force("collide", forceCollide<No>((n) => n.r + FOLGA).strength(0.9).iterations(2));
    g.d3Force("x", forceX<No>(0).strength(0.05));
    g.d3Force("y", forceY<No>(0).strength(0.05));
    grafo.current = g;
    const obs = new ResizeObserver(() => {
      if (div.clientWidth) g.width(div.clientWidth).height(div.clientHeight);
    });
    obs.observe(div);
    return () => {
      obs.disconnect();
      g.pauseAnimation();
      g._destructor();
      grafo.current = null;
    };
  }, []);

  // cores dos tokens (claro/escuro): o canvas não lê variáveis CSS
  useEffect(() => {
    estado.current.cores = {
      texto: css("--grafo-texto", "#333"),
      link: css("--grafo-link", "#999"),
      seta: css("--grafo-seta", "#666"),
      acento: css("--accent-bg", "#e95420"),
      superficie: css("--view-bg", "#fff"),
      fonte: css("--fonte", "system-ui, sans-serif"),
    };
    grafo.current?.nodeColor(grafo.current.nodeColor()); // redesenha
  }, [tema]);

  // dados novos (visão, filtro ou vault mudou)
  useEffect(() => {
    const g = grafo.current;
    if (!g || !data) return;
    const { nodes, links } = montar(visao, data.nos, data.arestas);
    vizinhos.current = vizinhanca(links);
    sobre.current = null;
    const link = g.d3Force("link") as unknown as { distance(d: (l: Ligacao) => number): void } | undefined;
    link?.distance((l) => DISTANCIA[l.tipo] ?? DISTANCIA.link);
    const carga = g.d3Force("charge") as unknown as { strength(s: (n: No) => number): { distanceMax(d: number): void } } | undefined;
    carga?.strength((n) => (n.tipo === "categoria" ? -70 : -22)).distanceMax(160);
    ajustar.current = true;
    g.graphData({ nodes, links });
    const t = window.setTimeout(() => {
      if (ajustar.current && !destaque.current.size) g.zoomToFit(400, 60);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [data, visao]);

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
      <CentroTopo
        trilha={<Trilha partes={["Grafo"]} atual={rotuloVisao} />}
        acoes={
          <nav className="alternador" aria-label="Visões do grafo">
            {VISOES.map((v) => (
              <a key={v.visao} href={urlGrafo(v.visao, busca)} aria-current={v.visao === visao ? "page" : undefined}>
                {v.rotulo}
              </a>
            ))}
          </nav>
        }
      />
      <div id="grafo" data-visao={visao} aria-label={visao === "notas" ? "Grafo de notas" : "Grafo de categorias"} ref={el} />
    </div>
  );
}
