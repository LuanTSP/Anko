// Uma nota: modo leitura (markdown renderizado pelo servidor) ou edição (?modo=editar, CodeMirror).
import "./nota.css";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router";
import { ErroApi } from "../../api/cliente";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { navegar } from "../../app/navegacao";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { useEdicao, type Status } from "../editor/sessao";
import { useCardsDaNota } from "../cards/consultas";
import { acharCards } from "../cards/texto";
import { CabecalhoNota } from "./CabecalhoNota";
import { FlashcardsNota } from "./FlashcardsNota";
import { renomearNota } from "./acoes";
import { contarTarefas, posicaoNoTexto } from "./leitura";
import { ligarLeitura } from "./leituraDom";
import { RodapeNota } from "./RodapeNota";
import { useNota } from "./consultas";

function NaoEncontrada({ slug }: { slug: string }) {
  useTitulo("Não encontrada");
  return (
    <div className="centro-conteudo" data-modo="nota">
      <CentroTopo trilha={<Trilha atual="Não encontrada" />} />
      <div className="centro-pagina status">
        <Icone nome="busca" className="status-icone" />
        <h1>Nota não encontrada</h1>
        <p>
          Não existe nenhuma nota chamada <strong>{slug}</strong>.
        </p>
        <a className="botao primario pilula" href={"/nova?titulo=" + encodeURIComponent(slug)}>
          Criar “{slug}”
        </a>
      </div>
    </div>
  );
}

const Editor = lazy(() => import("../editor/Editor"));

const TEXTO_ESTADO: Record<Status, string> = {
  salvo: "Salvo",
  pendente: "Alterado",
  salvando: "Salvando…",
  erro: "Erro ao salvar: tentando de novo",
  conflito: "Conflito: escolha uma versão",
};

/** URL da nota no modo pedido (o modo fica na URL: vale para a aba e para o recarregar). */
function urlNoModo(editar: boolean): string {
  const u = new URL(window.location.href);
  if (editar) u.searchParams.set("modo", "editar");
  else u.searchParams.delete("modo");
  return u.pathname + u.search;
}

export function NotaPagina() {
  const slug = useParams().slug ?? "";
  return <Nota key={slug} slug={slug} />; // cada nota com a sua sessão de edição
}

function Nota({ slug }: { slug: string }) {
  const { data: nota, error } = useNota(slug);
  const [busca] = useSearchParams();
  const editando = busca.get("modo") === "editar";
  const edicao = useEdicao(slug);
  const menuEditor = useRef<((x: number, y: number) => void) | null>(null);
  const doServidor = useCardsDaNota(nota?.path ?? "").data?.cards;
  const criada = (useLocation().state as { criada?: string } | null)?.criada;
  useTitulo(nota?.titulo ?? (error ? undefined : slug));

  // onde o cursor do editor nasce quando se entra nele por um clique duplo na leitura
  const [selecaoEditor, setSelecaoEditor] = useState<{ de: number; ate: number } | undefined>();

  const alternar = useCallback(() => {
    if (editando) edicao.salvarAgora();
    else setSelecaoEditor(undefined); // Ctrl+E e o botão Editar abrem no começo, como sempre
    navegar(urlNoModo(!editando), { replace: true });
  }, [editando, edicao]);

  // leitura interativa: estável (a sessão muda a cada render; o ligar lê sempre a atual)
  const sessao = useRef(edicao);
  sessao.current = edicao;
  const ligar = useCallback(
    (raiz: HTMLElement) =>
      ligarLeitura(raiz, {
        slug,
        corpo: () => sessao.current.corpoAtual(),
        trocar: (c) => sessao.current.trocarCorpo(c),
        editarEm: (linha, palavra) => {
          setSelecaoEditor(posicaoNoTexto(sessao.current.corpoAtual(), linha, palavra));
          navegar(urlNoModo(true), { replace: true });
        },
      }),
    [slug],
  );

  // Ctrl+E alterna (no editor quem trata é o próprio CodeMirror, que marca o evento como usado)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "e" || e.altKey || e.shiftKey) return;
      e.preventDefault();
      alternar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alternar]);

  if (error instanceof ErroApi && error.status === 404) return <NaoEncontrada slug={slug} />;
  if (!nota) return <div className="centro-conteudo" data-modo="nota" />;

  // os cards vêm do texto da sessão (na edição, acompanham a digitação a cada gravação)
  const cards = edicao.externo.n > 0 ? acharCards(edicao.corpoAtual()) : null;
  const tarefas = edicao.externo.n > 0 ? contarTarefas(edicao.corpoAtual()) : null;
  const servidor = doServidor ?? [];
  const pendentes = servidor.filter((c) => c.pendente).length;
  const partes = nota.path.split("/");
  if (partes[0] === "notas") partes.shift();
  const acoes = (
    <>
      {editando && <span className={"estado-gravacao " + edicao.status}>{TEXTO_ESTADO[edicao.status]}</span>}
      {editando && (
        <button
          type="button"
          className="icone-botao botao-formatar"
          aria-label="Formatar"
          title="Formatar (ou botão direito no texto)"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            menuEditor.current?.(r.left, r.bottom + 4);
          }}
        >
          <Icone nome="formatar" />
        </button>
      )}
      <span className="alternador modo-nota" role="group" aria-label="Modo">
        <button type="button" aria-pressed={!editando} title="Ler (Ctrl+E)" onClick={() => editando && alternar()}>
          Ler
        </button>
        <button type="button" aria-pressed={editando} title="Editar (Ctrl+E)" onClick={() => !editando && alternar()}>
          Editar
        </button>
      </span>
    </>
  );
  return (
    <div className="centro-conteudo" data-modo="nota" data-path={nota.path} data-editando={editando ? "1" : undefined}>
      <CentroTopo trilha={<Trilha categoria={partes.slice(0, -1).join("/") || undefined} atual={nota.slug} />} acoes={acoes} />
      <article className="nota">
        {criada && (
          <p className="aviso ok">
            Nota criada em <code>{criada}</code>.
          </p>
        )}
        {nota.erro && <p className="aviso erro">{nota.erro}</p>}
        <CabecalhoNota
          titulo={nota.titulo}
          criada={nota.criada}
          modificada={nota.modificada}
          links={nota.links.length}
          backlinks={nota.backlinks.length}
          cards={cards?.length ?? nota.cards}
          pendentes={pendentes}
          tarefas={tarefas}
          tagsYaml={edicao.tags}
          tagsTexto={nota.tags}
          aoMudarTags={edicao.definirTags}
          aoRenomear={() => {
            edicao.salvarAgora(); // nada pendente vai para o nome antigo
            renomearNota(nota.path, nota.slug);
          }}
        />
        {editando ? (
          edicao.externo.n > 0 && (
            <Suspense fallback={<p className="sutil">Abrindo o editor…</p>}>
              <Editor
                inicial={edicao.corpoAtual()}
                externo={edicao.externo}
                aoMudar={edicao.definirCorpo}
                aoSalvar={edicao.salvarAgora}
                aoAlternarModo={alternar}
                menu={menuEditor}
                selecao={selecaoEditor}
              />
            </Suspense>
          )
        ) : (
          // o título já está no cabeçalho: o "# título" do começo do texto fica escondido (continua na Navegação)
          <div className={"nota-corpo" + (nota.tem_titulo ? " com-titulo" : "")}>
            <Markdown html={nota.html} dobras={nota.slug} ligar={ligar} />
          </div>
        )}
        <FlashcardsNota slug={nota.slug} cards={cards} doServidor={servidor} edicao={edicao} />
        <RodapeNota links={nota.links} backlinks={nota.backlinks} />
      </article>
    </div>
  );
}
