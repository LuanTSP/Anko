// Página única estilo VS Code: atividades · explorador · abas + centro · painel direito.
// Painéis redimensionáveis/recolhíveis; no celular viram gavetas.
import "./shell.css";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router";
import { useEventos } from "../../api/eventos";
import { Explorador } from "../../features/explorador/Explorador";
import { Dialogo } from "../../ui/dialogo";
import { Sprite } from "../../ui/Icone";
import { MenuContexto } from "../../ui/menu";
import { useRolagem } from "../../ui/rolagem";
import { Atividades } from "../Atividades";
import { chave } from "../abas/modelo";
import { useAbas } from "../abas/store";
import { BarraAbas } from "../abas/BarraAbas";
import { tratarClique } from "../links";
import { registrarNavegador, sincronizarAbaAtiva } from "../navegacao";
import { Centro, Direita } from "../rotas";
import { Divisoria } from "./Divisoria";
import { ehCelular, usePaineis } from "./paineis";
import { REVELAR } from "../../ui/dobras";

/** Espera a condição valer por até ~2 s (o conteúdo chega depois da troca de URL). */
function quando(cond: () => boolean, fazer: () => void): () => void {
  let n = 0;
  let id = 0;
  const passo = () => {
    if (cond() || ++n > 120) fazer();
    else id = window.requestAnimationFrame(passo);
  };
  id = window.requestAnimationFrame(passo);
  return () => window.cancelAnimationFrame(id);
}

function irParaHash(centro: HTMLElement): () => void {
  const id = decodeURIComponent(window.location.hash.slice(1));
  const alvo = () => document.getElementById(id);
  return quando(
    () => !!alvo() && centro.contains(alvo()),
    () => {
      alvo()?.dispatchEvent(new CustomEvent(REVELAR, { bubbles: true })); // abre a seção recolhida que a esconde
      alvo()?.scrollIntoView();
    },
  );
}

/** Depois de cada navegação: aba ativa em dia, rolagem (salva da aba, âncora ou topo), gavetas. */
function useAoNavegar(centro: React.RefObject<HTMLElement | null>) {
  const loc = useLocation();
  const anterior = useRef<string | null>(null);
  useLayoutEffect(() => {
    sincronizarAbaAtiva();
    const el = centro.current;
    if (!el) return;
    const k = chave(loc.pathname + loc.search);
    const mesma = anterior.current === k;
    anterior.current = k;
    if (ehCelular()) usePaineis.getState().fecharGavetas();
    if (mesma) return loc.hash ? irParaHash(el) : undefined;
    const y = useAbas.getState().rolagemPendente;
    useAbas.getState().definirRolagemPendente(null);
    if (y) {
      return quando(
        () => el.scrollHeight - el.clientHeight >= y,
        () => (el.scrollTop = y),
      );
    }
    if (loc.hash) return irParaHash(el);
    el.scrollTop = 0;
  }, [loc, centro]);
}

export function Shell({ comLogin }: { comLogin: boolean }) {
  const navigate = useNavigate();
  const { largura, oculto, gaveta, redimensionando, fecharGavetas } = usePaineis();
  const centro = useRef<HTMLElement>(null);
  const direita = useRef<HTMLElement>(null);
  useRolagem(centro, "y");
  useRolagem(direita, "y");
  useEventos(true);

  useLayoutEffect(() => registrarNavegador((url, o) => navigate(url, o)), [navigate]);
  useAoNavegar(centro);

  // o CSS antigo usa classes no <body> (painéis fechados, gavetas, arrasto)
  useEffect(() => {
    const b = document.body.classList;
    b.toggle("sem-esq", oculto.esq);
    b.toggle("sem-dir", oculto.dir);
    b.toggle("gaveta-esq", gaveta === "esq");
    b.toggle("gaveta-dir", gaveta === "dir");
    b.toggle("redimensionando", redimensionando);
  }, [oculto, gaveta, redimensionando]);

  useEffect(() => {
    document.body.className = "shell-body";
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") usePaineis.getState().fecharGavetas();
    };
    const mudouTela = () => usePaineis.getState().fecharGavetas();
    const m = window.matchMedia("(max-width: 899px)");
    document.addEventListener("click", tratarClique, true);
    document.addEventListener("keydown", esc);
    m.addEventListener("change", mudouTela);
    return () => {
      document.removeEventListener("click", tratarClique, true);
      document.removeEventListener("keydown", esc);
      m.removeEventListener("change", mudouTela);
    };
  }, []);

  const estilo = { "--w-esq": largura.esq + "px", "--w-dir": largura.dir + "px" } as CSSProperties;
  return (
    <>
      <Sprite />
      <div className="shell" id="shell" style={estilo}>
        <Atividades comLogin={comLogin} />
        <Explorador />
        <Divisoria lado="esq" />
        <div className="coluna-centro">
          <BarraAbas />
          <main id="centro" className="centro" ref={centro}>
            <Centro />
          </main>
        </div>
        <Divisoria lado="dir" />
        <aside id="direita" className="painel painel-dir" ref={direita}>
          <Direita />
        </aside>
      </div>
      <div className="veu" data-fechar-gavetas onClick={fecharGavetas} />
      <MenuContexto />
      <Dialogo />
    </>
  );
}
