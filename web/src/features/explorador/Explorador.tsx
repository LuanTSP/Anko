// Explorador (painel esquerdo): categorias (pastas de notas/) e notas, ou os resultados da busca
// (#tag @categoria texto). Botão direito abre o menu; arrastar move.
import "./explorador.css";
import { useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router";
import { Icone } from "../../ui/Icone";
import { abrirMenu } from "../../ui/menu";
import { useAtrasado, useCampo } from "../../ui/campo";
import { useRolagem } from "../../ui/rolagem";
import { itensNota, itensPasta, novaPasta } from "./acoes";
import { useArrastar } from "./arrastar";
import { useArvore, useBusca, type ItemArvore } from "./consultas";
import { useExplorador } from "./estado";

function contarNotas(itens: ItemArvore[]): number {
  return itens.reduce((n, it) => n + (it.tipo === "nota" ? 1 : contarNotas(it.filhos)), 0);
}

function acharPasta(itens: ItemArvore[], cat: string): ItemArvore[] | null {
  for (const it of itens) {
    if (it.tipo !== "pasta") continue;
    if (it.path === cat) return it.filhos;
    const f = acharPasta(it.filhos, cat);
    if (f) return f;
  }
  return null;
}

/** Caminhos das pastas acima da nota com este slug. */
function pastasDe(itens: ItemArvore[], slug: string, acima: string[] = []): string[] | null {
  for (const it of itens) {
    if (it.tipo === "nota" && it.nota.slug === slug) return acima;
    if (it.tipo === "pasta") {
      const r = pastasDe(it.filhos, slug, [...acima, it.path]);
      if (r) return r;
    }
  }
  return null;
}

function Lista({ itens, ativa }: { itens: ItemArvore[]; ativa: string | null }) {
  const { abertas, definirAberta } = useExplorador();
  return (
    <ul className="arvore-lista">
      {itens.map((it) =>
        it.tipo === "pasta" ? (
          <li key={"p:" + it.path}>
            <details
              data-pasta={it.path}
              open={abertas.includes(it.path)}
              onToggle={(e) => definirAberta(it.path, (e.currentTarget as HTMLDetailsElement).open)}
            >
              <summary draggable="true" data-categoria={it.path} title={it.path}>
                <Icone nome="pasta" className="pasta-fechada" />
                <Icone nome="pasta-aberta" className="pasta-aberta" />
                <span className="arvore-nome">{it.nome}</span>
              </summary>
              {it.filhos.length > 0 && <Lista itens={it.filhos} ativa={ativa} />}
            </details>
          </li>
        ) : (
          <li key={"n:" + it.nota.path}>
            <a
              className={"arvore-item" + (it.nota.slug === ativa ? " ativo" : "")}
              draggable="true"
              href={"/nota/" + encodeURIComponent(it.nota.slug)}
              data-path={it.nota.path}
              data-slug={it.nota.slug}
              title={it.nota.titulo}
            >
              <Icone nome="nota" />
              <span className="arvore-nome">{it.nota.slug}</span>
            </a>
          </li>
        ),
      )}
    </ul>
  );
}

function Resultados({ q }: { q: string }) {
  const { data } = useBusca(q);
  if (!data) return null;
  const texto = data.consulta.texto;
  return (
    <>
      <p className="sutil pequeno contagem-busca">{data.resultados.length} resultado(s)</p>
      <ul className="arvore-lista resultados-busca">
        {data.resultados.map((r) => (
          <li key={r.nota.path}>
            <a
              className="arvore-item"
              draggable="true"
              href={"/nota/" + encodeURIComponent(r.nota.slug)}
              data-path={r.nota.path}
              data-slug={r.nota.slug}
              title={r.nota.path}
            >
              <Icone nome="nota" />
              <span className="arvore-nome">{r.nota.titulo}</span>
            </a>
            {r.trecho && <small className="trecho" dangerouslySetInnerHTML={{ __html: r.trecho }} />}
          </li>
        ))}
        {!data.resultados.length && (
          <li className="sutil pequeno">
            Nada encontrado.
            {texto && (
              <>
                {" "}
                <a href={"/nova?titulo=" + encodeURIComponent(texto)} data-nova-aba>
                  Criar “{texto}”
                </a>
              </>
            )}
          </li>
        )}
      </ul>
    </>
  );
}

export function Explorador() {
  const { filtro, definirFiltro, abrirCaminho } = useExplorador();
  const campo = useCampo(filtro, definirFiltro);
  const q = useAtrasado(filtro.trim(), 250);
  const arvore = useArvore();
  const ref = useRef<HTMLDivElement>(null);
  useRolagem(ref, "y", true);
  useArrastar(ref);

  const { pathname } = useLocation();
  const ativa = pathname.startsWith("/nota/") ? decodeURIComponent(pathname.slice(6)) : null;
  const itens = useMemo(() => arvore.data?.itens ?? [], [arvore.data]);

  // a nota aberta fica visível: pastas de cima abertas e a linha rolada até ela
  useEffect(() => {
    if (!ativa || q) return;
    const pastas = pastasDe(itens, ativa);
    if (pastas?.length) abrirCaminho(pastas[pastas.length - 1]);
    window.requestAnimationFrame(() => ref.current?.querySelector(".arvore-item.ativo")?.scrollIntoView({ block: "nearest" }));
  }, [ativa, itens, q, abrirCaminho]);

  function menu(e: React.MouseEvent) {
    const alvo = e.target as Element;
    if (alvo.closest("input")) return;
    e.preventDefault();
    const nota = alvo.closest<HTMLElement>("a.arvore-item[data-path]");
    const pasta = alvo.closest<HTMLElement>("summary[data-categoria]");
    if (nota) return abrirMenu(e.clientX, e.clientY, itensNota(nota.dataset.path!, nota.dataset.slug || nota.textContent!.trim()));
    const cat = pasta?.dataset.categoria ?? "";
    abrirMenu(e.clientX, e.clientY, itensPasta(cat, cat ? contarNotas(acharPasta(itens, cat) ?? []) : 0));
  }

  return (
    <aside className="painel painel-esq" id="explorador" aria-label="Explorador" onContextMenu={menu}>
      <header className="painel-cab barra">
        <span className="barra-titulo">Explorador</span>
        <span className="barra-espaco" />
        <a className="icone-botao" href="/nova" data-nova-aba title="Nova nota" aria-label="Nova nota">
          <Icone nome="nota-nova" />
        </a>
        <button type="button" className="icone-botao" title="Nova pasta (categoria)" aria-label="Nova pasta" onClick={() => novaPasta("")}>
          <Icone nome="pasta-nova" />
        </button>
      </header>
      <form id="explorador-busca" className="explorador-busca barra continua" onSubmit={(e) => e.preventDefault()}>
        <input id="filtro" ref={campo} type="search" name="q" placeholder="Filtrar… #tag @categoria texto" aria-label="Filtrar notas" autoComplete="off" />
      </form>
      <div id="arvore" className="arvore" ref={ref}>
        {q ? (
          <Resultados q={q} />
        ) : arvore.data && !itens.length ? (
          <p className="sutil pequeno vazio-arvore">
            O vault está vazio.{" "}
            <a href="/nova" data-nova-aba>
              Criar a primeira nota
            </a>
            .
          </p>
        ) : (
          <Lista itens={itens} ativa={ativa} />
        )}
      </div>
    </aside>
  );
}
