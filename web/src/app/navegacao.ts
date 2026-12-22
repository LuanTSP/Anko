// Navegação com abas, no modelo do VS Code. A aba ativa mostra sempre a URL do navegador:
// navegar() troca o conteúdo da aba atual; abrirEmAba() foca a aba que já mostra a URL ou abre
// outra ao lado. Funções comuns (não hooks): podem ser chamadas do explorador, do grafo etc.
import { useAbas } from "./abas/store";
import {
  ATIVIDADES,
  abaAtiva,
  abaDaAtividade,
  acharAba,
  atividadeDe,
  chave,
  comAba,
  comAtiva,
  comNovaAba,
  comUrlRenomeada,
  modoDe,
  semAba,
  type Atividade,
  type Modo,
} from "./abas/modelo";
import { ehCelular, usePaineis } from "./layout/paineis";

type Navegador = (url: string, opcoes?: { replace?: boolean; state?: unknown }) => void;
let navegador: Navegador = (url) => window.location.assign(url);

/** O Shell registra o navigate() do react-router. */
export function registrarNavegador(f: Navegador): void {
  navegador = f;
}

const st = () => useAbas.getState();
const centro = () => document.getElementById("centro");
export const urlAtual = () => window.location.pathname + window.location.search + window.location.hash;
export const urlNota = (slug: string) => "/nota/" + encodeURIComponent(slug);

export function tituloPadrao(pathname: string): string {
  const m = modoDe(pathname);
  if (m === "nota") return decodeURIComponent(pathname.slice(6));
  return { inicio: "Início", grafo: "Grafo", cards: "Cards", nova: "Nova nota", tags: "Tags" }[m];
}

/** Guarda na aba ativa a URL e a rolagem atuais (antes de trocar de aba). */
function guardarAtual(): void {
  const a = abaAtiva(st());
  if (a) st().aplicar((s) => comAba(s, a.id, { url: urlAtual(), scroll: centro()?.scrollTop ?? 0 }));
}

/** Troca o conteúdo da aba atual. */
export function navegar(url: string, opcoes?: { replace?: boolean; state?: unknown }): void {
  navegador(url, opcoes);
}

export function ativarAba(id: string): void {
  const s = st();
  const a = s.lista.find((x) => x.id === id);
  if (!a) return;
  if (a.id === s.ativa) {
    if (ehCelular()) usePaineis.getState().fecharGavetas();
    return;
  }
  guardarAtual();
  st().aplicar((x) => comAtiva(x, id));
  st().definirRolagemPendente(a.scroll || 0);
  navegador(a.url);
}

export function abrirNovaAba(url: string, titulo: string, modo: Modo): void {
  guardarAtual();
  st().aplicar((s) => comNovaAba(s, url, titulo, modo));
  st().definirRolagemPendente(null);
  navegador(url);
}

/** Foca a aba que já mostra a URL, ou abre uma nova. */
export function abrirEmAba(url: string, titulo: string, modo: Modo = "nota"): void {
  const ja = acharAba(st(), url);
  if (ja) ativarAba(ja.id);
  else abrirNovaAba(url, titulo, modo);
}

export function fecharAba(id: string): void {
  const s = st();
  if (!s.lista.some((a) => a.id === id)) return;
  const eraAtiva = id === s.ativa;
  const depois = semAba(s, id);
  st().aplicar(() => depois);
  if (!depois.lista.length) {
    abrirNovaAba("/", "Início", "inicio");
    return;
  }
  if (eraAtiva) {
    const nova = abaAtiva(depois)!;
    st().aplicar((x) => comAtiva(x, nova.id));
    st().definirRolagemPendente(nova.scroll || 0);
    navegador(nova.url);
  }
}

/** Botão da barra de atividades: vai para a aba mais recente da atividade (ou cria uma). Na própria
 * atividade, mostra/oculta o explorador. */
export function abrirAtividade(atv: Atividade): void {
  const atual = abaAtiva(st());
  if (atual && atividadeDe(atual.modo) === atv) {
    const p = usePaineis.getState();
    if (ehCelular()) p.alternarGaveta("esq");
    else p.alternar("esq");
    return;
  }
  const candidata = abaDaAtividade(st(), atv);
  if (candidata) return ativarAba(candidata.id);
  const n = ATIVIDADES[atv];
  abrirNovaAba(n.url, n.titulo, n.modo);
}

/** Link que pertence a uma atividade (ex.: "Começar revisão" -> aba Cards): usa a aba mais recente
 * dela, trocando a URL, ou abre uma nova. */
export function abrirNaAtividade(url: string, atv: Atividade): void {
  const aba = abaDaAtividade(st(), atv);
  if (!aba) return abrirEmAba(url, ATIVIDADES[atv].titulo, ATIVIDADES[atv].modo);
  if (aba.id === st().ativa) return navegar(url);
  guardarAtual();
  st().aplicar((s) => comAba(comAtiva(s, aba.id), aba.id, { url, scroll: 0 }));
  st().definirRolagemPendente(0);
  navegador(url);
}

/** Clique numa nota do explorador: foca a aba dela; senão abre outra (a aba "Início" é reaproveitada). */
export function abrirDoExplorador(url: string, titulo: string, sempreNova = false): void {
  const ja = sempreNova ? null : acharAba(st(), url);
  if (ja) return ativarAba(ja.id);
  const atual = abaAtiva(st());
  if (atual && atual.modo === "inicio") return navegar(url);
  abrirNovaAba(url, titulo, modoDe(new URL(url, "http://x").pathname));
}

/** Uma nota mudou de nome: as abas que a mostram passam a usar a URL nova. */
export function renomearUrl(de: string, para: string, titulo?: string): void {
  st().aplicar((s) => comUrlRenomeada(s, de, para, titulo));
  if (chave(urlAtual()) === chave(de)) navegar(para + window.location.hash, { replace: true });
}

/** Notas apagadas: fecha as abas delas. */
export function fecharUrls(urls: string[]): void {
  const ks = urls.map(chave);
  for (const a of st().lista.filter((x) => ks.includes(chave(x.url)))) fecharAba(a.id);
}

/** Depois de cada navegação: a aba ativa passa a mostrar a URL atual (ou nasce, se não há aba). */
export function sincronizarAbaAtiva(): void {
  if (window.location.pathname === "/login") return; // tela de passagem: nunca vira aba
  const url = urlAtual();
  const modo = modoDe(window.location.pathname);
  const a = abaAtiva(st());
  if (!a) st().aplicar((s) => comNovaAba(s, url, tituloPadrao(window.location.pathname), modo));
  else if (a.url !== url || a.modo !== modo) st().aplicar((s) => comAba(s, a.id, { url, modo }));
}

/** A tela aberta informa o título (aba e <title>). */
export function definirTitulo(titulo: string): void {
  document.title = titulo + " · Anko";
  const a = abaAtiva(st());
  if (a && a.titulo !== titulo) st().aplicar((s) => comAba(s, a.id, { titulo }));
}

/**
 * Antes de montar o app: decide qual aba representa a URL aberta. Abrir o app em "/" reabre a
 * última aba (como o VS Code); grafo/cards pelo endereço reaproveitam a aba daquela atividade;
 * recarregar mantém a aba ativa. Devolve a URL para onde ir (replaceState), se mudar.
 */
export function iniciarAbas(tipoNavegacao: string): string | null {
  const url = urlAtual();
  const { pathname, search } = window.location;
  if (pathname === "/login") return null; // tela de passagem: nunca vira aba (ver DepoisDoLogin)
  const modo = modoDe(pathname);
  const s = st();
  let achada = acharAba(s, url);
  if (!achada && atividadeDe(modo) !== "nota") achada = abaDaAtividade(s, atividadeDe(modo));
  if (achada) {
    const id = achada.id;
    st().aplicar((x) => comAtiva(x, id));
    return null;
  }
  const ativa = abaAtiva(s);
  if (tipoNavegacao === "navigate" && pathname === "/" && !search && ativa) {
    st().definirRolagemPendente(ativa.scroll || 0);
    return ativa.url;
  }
  if (tipoNavegacao === "navigate" || !ativa) st().aplicar((x) => comNovaAba(x, url, tituloPadrao(pathname), modo));
  return null;
}
