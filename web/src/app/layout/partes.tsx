// Peças comuns das telas: topo do centro (trilha + ações), cabeçalho dos painéis e o título da tela.
import { Fragment, useEffect, type ReactNode } from "react";
import { Icone } from "../../ui/Icone";
import { definirTitulo } from "../navegacao";
import { filtrarExplorador } from "../../features/explorador/estado";
import { alternarPainel, ehCelular, usePaineis, type Lado } from "./paineis";

/** Mostra/oculta um painel lateral; aberto fica "ligado" (cor de destaque + contorno). */
function BotaoPainel({ lado }: { lado: Lado }) {
  const aberto = usePaineis((s) => (ehCelular() ? s.gaveta === lado : !s.oculto[lado]));
  const nome = lado === "esq" ? "explorador" : "painel direito";
  return (
    <button
      type="button"
      className="icone-botao botao-painel"
      data-lado={lado}
      aria-pressed={aberto}
      aria-label={(aberto ? "Fechar " : "Abrir ") + nome}
      title={(aberto ? "Fechar o " : "Abrir o ") + nome}
      onClick={() => alternarPainel(lado)}
    >
      <Icone nome={lado === "esq" ? "painel-esq" : "painel-dir"} />
    </button>
  );
}

/** Headerbar do centro: botão do explorador, trilha, ações e botão do painel direito. */
export function CentroTopo({ trilha, acoes }: { trilha: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="centro-topo barra">
      <BotaoPainel lado="esq" />
      <nav className="trilha" aria-label="Caminho">
        {trilha}
      </nav>
      <span className="centro-topo-espaco" />
      {acoes}
      <BotaoPainel lado="dir" />
    </div>
  );
}

/** Trilha "a › b › **c**"; `categoria` (pasta da nota) vira uma etiqueta que filtra o explorador por ela. */
export function Trilha({ partes, categoria, atual, extra }: { partes?: string[]; categoria?: string; atual: string; extra?: string }) {
  return (
    <>
      {categoria && (
        <>
          <button
            type="button"
            className="trilha-categoria"
            title={`Mostrar no explorador as notas de @${categoria}`}
            onClick={() => filtrarExplorador("@" + categoria.replace(/\s+/g, "-"))}
          >
            <Icone nome="pasta" />
            <span className="trilha-categoria-texto">
              {categoria.split("/").map((c, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="sep">›</span>}
                  {c}
                </Fragment>
              ))}
            </span>
          </button>
          <span className="sep">›</span>
        </>
      )}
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
