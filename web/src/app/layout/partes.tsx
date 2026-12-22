// Peças comuns das telas: topo do centro (trilha + ações), cabeçalho dos painéis e o título da tela.
import { Fragment, useEffect, type ReactNode } from "react";
import { Icone } from "../../ui/Icone";
import { definirTitulo } from "../navegacao";
import { alternarPainel, ehCelular, usePaineis } from "./paineis";

/** Headerbar do centro: botão do explorador (celular), trilha, ações e botão do painel direito. */
export function CentroTopo({ trilha, acoes }: { trilha: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="centro-topo barra">
      <button type="button" className="icone-botao so-celular" aria-label="Abrir explorador" title="Explorador" onClick={() => alternarPainel("esq")}>
        <Icone nome="painel-esq" />
      </button>
      <nav className="trilha" aria-label="Caminho">
        {trilha}
      </nav>
      <span className="centro-topo-espaco" />
      {acoes}
      <button type="button" className="icone-botao" aria-label="Abrir painel direito" title="Mostrar/ocultar painel direito" onClick={() => alternarPainel("dir")}>
        <Icone nome="painel-dir" />
      </button>
    </div>
  );
}

/** Trilha "a › b › **c**". */
export function Trilha({ partes, atual, extra }: { partes?: string[]; atual: string; extra?: string }) {
  return (
    <>
      {partes?.map((p, i) => (
        <Fragment key={i}>
          <span>{p}</span>
          <span className="sep">›</span>
        </Fragment>
      ))}
      <strong>{atual}</strong>
      {extra && (
        <>
          <span className="sep">·</span>
          <span>{extra}</span>
        </>
      )}
    </>
  );
}

/** Cabeçalho de painel lateral direito, com o botão de ocultar. */
export function CabecalhoPainel({ titulo }: { titulo: string }) {
  return (
    <header className="painel-cab barra">
      <span className="barra-titulo">{titulo}</span>
      <span className="barra-espaco" />
      <button
        type="button"
        className="icone-botao"
        title="Ocultar painel"
        aria-label="Ocultar painel"
        onClick={() => (ehCelular() ? usePaineis.getState().fecharGavetas() : usePaineis.getState().alternar("dir"))}
      >
        <Icone nome="fechar" />
      </button>
    </header>
  );
}

/** A tela informa seu título (aba + <title>). */
export function useTitulo(titulo: string | undefined): void {
  useEffect(() => {
    if (titulo) definirTitulo(titulo);
  }, [titulo]);
}
