// Seção Flashcards da nota (nos dois modos): lista os cards escritos no texto, com o estado de cada um,
// e cria, edita e apaga sem a sintaxe. Os cards continuam no .md (`frente :: verso` ou o bloco com `?`);
// tudo passa pela sessão de edição (`trocarCorpo`), então grava com o autosave e o aviso de conflito.
// Na leitura o texto não mostra os cards: esta seção é o lugar deles.
import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { textoDoErro, type Esquemas } from "../../api/cliente";
import { enviarImagem, imagensDe, imagensDoTexto, urlArquivo } from "../../ui/anexos";
import { abrirDialogo, avisar } from "../../ui/dialogo";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { EstadoCard } from "../cards/partes";
import { acharCards, acrescentarCard, apagarCard, chaveFrente, inserirImagens, tirarImagem, trocarCard, type CardTexto } from "../cards/texto";
import type { Edicao } from "../editor/sessao";

type CardItem = Esquemas["CardItem"];

interface PropsForm {
  inicial?: CardTexto;
  aoSalvar: (frente: string, verso: string) => void;
  aoCancelar: () => void;
}

interface PropsCampo {
  nome: "frente" | "verso";
  rotulo: string;
  dica: string;
  valor: string;
  mudar: (v: string) => void;
  campo: RefObject<HTMLTextAreaElement | null>;
  aoTecla: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  aoEnviar: (n: number) => void; // +1 começou um envio, -1 terminou
  autoFocus?: boolean;
}

/** Frente ou verso: texto com imagens (colar, arrastar ou o botão), que viram ![[nome]] no card e aparecem em miniatura. */
function CampoCard({ nome, rotulo, dica, valor, mudar, campo, aoTecla, aoEnviar, autoFocus }: PropsCampo) {
  const arquivo = useRef<HTMLInputElement>(null);
  const atual = useRef(valor);
  atual.current = valor;
  const [soltando, setSoltando] = useState(false);
  const imagens = imagensDoTexto(valor);

  async function enviar(arquivos: File[]) {
    if (!arquivos.length) return;
    const t = campo.current;
    const sel = t && document.activeElement === t ? [t.selectionStart, t.selectionEnd] : [atual.current.length, atual.current.length];
    aoEnviar(1);
    const nomes: string[] = [];
    for (const f of arquivos) {
      try {
        nomes.push(await enviarImagem(f));
      } catch (e) {
        avisar(textoDoErro(e));
      }
    }
    aoEnviar(-1);
    if (!nomes.length) return;
    const v = atual.current; // o texto pode ter mudado durante o envio
    const de = Math.min(sel[0], v.length);
    const r = inserirImagens(v, de, Math.min(Math.max(sel[1], de), v.length), nomes);
    mudar(r.valor);
    requestAnimationFrame(() => {
      campo.current?.focus();
      campo.current?.setSelectionRange(r.cursor, r.cursor);
    });
  }

  return (
    <div className={"flashcard-campo" + (soltando ? " soltando" : "")}>
      <label htmlFor={"card-" + nome}>{rotulo}</label>
      <div className="flashcard-campo-caixa">
        <textarea
          id={"card-" + nome}
          ref={campo}
          name={nome}
          rows={1}
          autoFocus={autoFocus}
          placeholder={dica}
          value={valor}
          onChange={(e) => mudar(e.target.value)}
          onKeyDown={aoTecla}
          onPaste={(e) => {
            const arquivos = imagensDe(e.clipboardData.files);
            if (!arquivos.length) return;
            e.preventDefault();
            void enviar(arquivos);
          }}
          onDragOver={(e) => {
            if (![...e.dataTransfer.items].some((i) => i.kind === "file")) return;
            e.preventDefault();
            setSoltando(true);
          }}
          onDragLeave={() => setSoltando(false)}
          onDrop={(e) => {
            setSoltando(false);
            const arquivos = imagensDe(e.dataTransfer.files);
            if (!arquivos.length) return;
            e.preventDefault();
            void enviar(arquivos);
          }}
        />
        <button type="button" className="icone-botao flashcard-imagem" aria-label={"Imagem na " + rotulo.toLowerCase()} title="Pôr uma imagem (ou cole / arraste)" onClick={() => arquivo.current?.click()}>
          <Icone nome="imagem" />
        </button>
        <input
          ref={arquivo}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void enviar(imagensDe(e.target.files));
            e.target.value = "";
          }}
        />
      </div>
      {imagens.length > 0 && (
        <ul className="flashcard-miniaturas">
          {imagens.map((n, i) => (
            <li key={n + i}>
              <img src={urlArquivo(n)} alt={n} title={n} />
              <button type="button" className="flashcard-tirar" aria-label={"Tirar a imagem " + n} title="Tirar a imagem" onClick={() => mudar(tirarImagem(atual.current, n))}>
                <Icone nome="fechar" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FormCard({ inicial, aoSalvar, aoCancelar }: PropsForm) {
  const [frente, setFrente] = useState(inicial?.frente ?? "");
  const [verso, setVerso] = useState(inicial?.verso ?? "");
  const refFrente = useRef<HTMLTextAreaElement>(null);
  const refVerso = useRef<HTMLTextAreaElement>(null);
  const [enviando, setEnviando] = useState(0);
  const pronto = frente.trim() !== "" && verso.trim() !== "" && enviando === 0;
  const mudouPergunta = inicial && chaveFrente(frente) !== chaveFrente(inicial.frente);

  function salvar() {
    if (!pronto) {
      if (enviando === 0) (frente.trim() ? refVerso : refFrente).current?.focus();
      return;
    }
    aoSalvar(frente, verso);
    if (!inicial) {
      setFrente("");
      setVerso("");
      refFrente.current?.focus(); // emenda o próximo
    }
  }

  // Enter passa da frente para o verso e, no verso, salva; Shift+Enter quebra a linha; Esc cancela.
  function tecla(e: KeyboardEvent<HTMLTextAreaElement>, campo: "frente" | "verso") {
    if (e.key === "Escape") {
      e.preventDefault();
      aoCancelar();
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (campo === "frente" && !(e.ctrlKey || e.metaKey)) refVerso.current?.focus();
      else salvar();
    }
  }

  return (
    <form
      className="flashcard-form"
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <CampoCard nome="frente" rotulo="Frente" dica="A pergunta" valor={frente} mudar={setFrente} campo={refFrente} aoTecla={(e) => tecla(e, "frente")} aoEnviar={(n) => setEnviando((x) => x + n)} autoFocus />
      <CampoCard nome="verso" rotulo="Verso" dica="A resposta" valor={verso} mudar={setVerso} campo={refVerso} aoTecla={(e) => tecla(e, "verso")} aoEnviar={(n) => setEnviando((x) => x + n)} />
      <div className="flashcard-form-acoes">
        <span className="sutil pequeno">
          {enviando > 0 ? (
            "Enviando a imagem…"
          ) : mudouPergunta ? (
            <span className="atencao">Mudar a pergunta recomeça o histórico deste card.</span>
          ) : (
            <>
              <kbd>Enter</kbd> avança e salva · <kbd>Shift</kbd>+<kbd>Enter</kbd> quebra a linha · cole ou arraste imagens
            </>
          )}
        </span>
        <button type="button" className="botao plano pequeno" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className="botao primario pequeno" disabled={!pronto}>
          {inicial ? "Salvar" : "Adicionar"}
        </button>
      </div>
    </form>
  );
}

/** Frente ou verso: o HTML do servidor (com KaTeX) quando o índice já tem este texto, senão o texto cru. */
function Lado({ texto, html, className }: { texto: string; html?: string; className: string }) {
  if (html !== undefined) return <Markdown className={className + " markdown"} html={html} />;
  const partes = texto.split(/(!\[\[[^[\]\n]+?\]\])/);
  return (
    <p className={className + " cru"}>
      {partes.map((p, i) => {
        const img = imagensDoTexto(p)[0];
        return <Fragment key={i}>{img ? <img src={urlArquivo(img)} alt={img} /> : p}</Fragment>;
      })}
    </p>
  );
}

interface Props {
  slug: string;
  cards: CardTexto[] | null; // null = o texto da nota ainda não carregou
  doServidor: CardItem[];
  edicao: Edicao;
}

export function FlashcardsNota({ slug, cards, doServidor, edicao }: Props) {
  const [editando, setEditando] = useState<number | "novo" | null>(null);
  const estado = useMemo(() => new Map(doServidor.map((c) => [chaveFrente(c.frente), c])), [doServidor]);
  const lista = cards ?? [];
  const pendentes = lista.filter((c) => estado.get(chaveFrente(c.frente))?.pendente).length;

  const mudar = (f: (texto: string) => string) => edicao.trocarCorpo(f(edicao.corpoAtual()));

  function apagar(c: CardTexto) {
    abrirDialogo({
      titulo: "Apagar este flashcard?",
      texto: `“${c.frente.split("\n")[0]}” sai do texto da nota. O histórico de revisões fica guardado.`,
      ok: "Apagar",
      perigo: true,
      acao: () => {
        // procura de novo: o texto pode ter mudado enquanto o diálogo estava aberto
        const atual = edicao.corpoAtual();
        const achado = acharIgual(atual, c);
        if (achado) edicao.trocarCorpo(apagarCard(atual, achado));
        setEditando(null);
      },
    });
  }

  return (
    <section id="flashcards" className="nota-flashcards" aria-label="Flashcards da nota">
      <div className="flashcards-topo">
        <h2 className="painel-secao">
          Flashcards <span className="contagem">{lista.length}</span>
        </h2>
        {pendentes > 0 && (
          <span className="contagem atencao-4" title="Para revisar agora">
            {pendentes} para revisar
          </span>
        )}
        <span className="barra-espaco" />
        {lista.length > 0 && (
          <a className="botao pequeno" data-abrir-atividade="cards" href={"/cards?nota=" + encodeURIComponent(slug)} title="Revisar só os cards desta nota">
            <Icone nome="cards" />
            Revisar
          </a>
        )}
      </div>
      {lista.length > 0 && (
        <ol className="flashcards-lista">
          {lista.map((c, i) => {
            if (editando === i)
              return (
                <li key={"f" + i}>
                  <FormCard
                    inicial={c}
                    aoCancelar={() => setEditando(null)}
                    aoSalvar={(frente, verso) => {
                      const atual = edicao.corpoAtual();
                      const achado = acharIgual(atual, c);
                      if (achado) edicao.trocarCorpo(trocarCard(atual, achado, frente, verso));
                      setEditando(null);
                    }}
                  />
                </li>
              );
            const s = estado.get(chaveFrente(c.frente));
            const igual = s && s.verso === c.verso; // o índice ainda pode estar com o texto antigo
            return (
              <li key={c.de + ":" + c.frente} className="flashcard-item">
                <div className="flashcard-textos">
                  <Lado className="flashcard-frente" texto={c.frente} html={s?.frente_html} />
                  <Lado className="flashcard-verso" texto={c.verso} html={igual ? s.verso_html : undefined} />
                </div>
                <div className="flashcard-lado">
                  <span className="flashcard-estado">
                    {s ? <EstadoCard estado={s.estado} pendente={s.pendente} /> : <span className="estado estado-novo">novo</span>}
                    {s && s.quando !== "—" && <span className="sutil">{s.quando}</span>}
                  </span>
                  <span className="flashcard-acoes">
                    <button type="button" className="icone-botao" aria-label="Editar flashcard" title="Editar" onClick={() => setEditando(i)}>
                      <Icone nome="renomear" />
                    </button>
                    <button type="button" className="icone-botao" aria-label="Apagar flashcard" title="Apagar" onClick={() => apagar(c)}>
                      <Icone nome="lixeira" />
                    </button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {editando === "novo" ? (
        <FormCard aoCancelar={() => setEditando(null)} aoSalvar={(frente, verso) => mudar((t) => acrescentarCard(t, frente, verso))} />
      ) : (
        <button type="button" className="botao plano flashcard-novo" disabled={cards === null} onClick={() => setEditando("novo")}>
          <Icone nome="adicionar" />
          Novo flashcard
        </button>
      )}
      {lista.length === 0 && editando !== "novo" && <p className="sutil pequeno flashcards-vazio">Crie perguntas e respostas sobre esta nota para revisar depois na aba Cards.</p>}
    </section>
  );
}

/** O mesmo card no texto atual (pela frente e pelo verso; se o verso mudou, só pela frente). */
function acharIgual(texto: string, c: CardTexto): CardTexto | undefined {
  const todos = acharCards(texto);
  return todos.find((x) => x.frente === c.frente && x.verso === c.verso) ?? todos.find((x) => chaveFrente(x.frente) === chaveFrente(c.frente));
}
