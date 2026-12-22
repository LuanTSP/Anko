// Interceptador global de cliques em links internos (como o shell antigo): todo <a href="/...">
// do app, inclusive os do HTML das notas, passa por aqui e vira navegação com abas.
import { acharAba, atividadeDe, chave, type Atividade } from "./abas/modelo";
import { useAbas } from "./abas/store";
import {
  abrirDoExplorador,
  abrirEmAba,
  abrirNaAtividade,
  abrirNovaAba,
  ativarAba,
  navegar,
  urlAtual,
} from "./navegacao";
import { ehCelular, usePaineis } from "./layout/paineis";
import { filtrarExplorador } from "../features/explorador/estado";

const EXTERNOS = ["/arquivo/", "/api/", "/static/", "/legado", "/health"];
const ehInterno = (href: string) => href.startsWith("/") && !href.startsWith("//") && !EXTERNOS.some((p) => href.startsWith(p));

export function tratarClique(evt: MouseEvent): void {
  if (evt.button !== 0 || evt.defaultPrevented) return;
  const alvo = evt.target as Element;
  const link = alvo.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
  const href = link.getAttribute("href") ?? "";
  const mod = evt.ctrlKey || evt.metaKey;
  const outroMod = evt.shiftKey || evt.altKey;
  const no = (sel: string) => !!link.closest(sel);
  const parar = () => {
    evt.preventDefault();
    evt.stopPropagation();
  };
  const titulo = link.dataset.titulo || link.textContent?.trim() || href;

  // tag (#x): filtra o explorador
  const tag = link.dataset.tag;
  if (link.classList.contains("tag") && tag && !mod) {
    parar();
    filtrarExplorador("#" + tag);
    return;
  }

  // âncora na própria página (tópicos, [[#Seção]])
  if (href.startsWith("#")) {
    parar();
    if (no("#direita") && ehCelular()) usePaineis.getState().fecharGavetas();
    navegar(window.location.pathname + window.location.search + href, { replace: true });
    return;
  }
  if (!ehInterno(href)) return;
  if (outroMod) return;
  const ehNota = href.startsWith("/nota/") || href === "/grafo";

  // Ctrl/Cmd+clique num link de nota ou do grafo: abre numa aba nova
  if (mod) {
    if (ehNota) {
      parar();
      abrirEmAba(href, titulo, href === "/grafo" ? "grafo" : "nota");
    }
    return;
  }

  // explorador (e "Nova nota" do cabeçalho)
  if (link.matches("#arvore a.arvore-item, [data-nova-aba]")) {
    parar();
    abrirDoExplorador(href, link.hasAttribute("data-nova-aba") ? "Nova nota" : titulo, link.hasAttribute("data-nova-aba"));
    return;
  }

  // link que pertence a uma atividade (ex.: "Começar revisão" -> aba Cards)
  const atv = link.dataset.abrirAtividade as Atividade | undefined;
  if (atv) {
    parar();
    abrirNaAtividade(href, atv);
    return;
  }

  // nota já aberta em outra aba: foca aquela aba. Nas abas Grafo e Cards a nota abre em outra aba.
  if (href.startsWith("/nota/") && no("#centro, #direita")) {
    const s = useAbas.getState();
    const outra = acharAba(s, href);
    const daqui = s.lista.find((a) => a.id === s.ativa);
    if (outra && outra.id !== s.ativa) {
      parar();
      ativarAba(outra.id);
      return;
    }
    if (!outra && daqui && atividadeDe(daqui.modo) !== "nota") {
      parar();
      abrirNovaAba(href, titulo, "nota");
      return;
    }
  }

  parar();
  // mesma nota com âncora só rola
  if (href.includes("#") && chave(href) === chave(urlAtual())) navegar(href, { replace: true });
  else navegar(href);
}
