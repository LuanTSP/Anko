// Editor do texto da nota (CodeMirror 6): markdown estilizado, com o LaTeX e os sinais visíveis.
// Carregado sob demanda (React.lazy) para o modo leitura não baixar o CodeMirror.
import "./editor.css";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage, pasteURLAsLink } from "@codemirror/lang-markdown";
import { indentUnit } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { EditorState, Prec, Transaction } from "@codemirror/state";
import { drawSelection, dropCursor, EditorView, keymap, placeholder } from "@codemirror/view";
import { useEffect, useRef } from "react";
import { completarLinks, completarTags } from "./completar";
import { colarImagens } from "./imagens";
import { sintaxeAnko } from "./markdown";
import { abrirMenuEditor, menuEditor } from "./menu";
import { previaLatex } from "./previaLatex";
import { navegacaoEditor } from "./navegacao";
import { destaque, frases } from "./tema";

export interface PropsEditor {
  /** Texto com que o editor nasce (o atual da sessão, não o da primeira carga). */
  inicial: string;
  /** Quando `n` muda depois de montado, `corpo` substitui o texto (veio de fora: outro aparelho, conflito). */
  externo: { corpo: string; n: number };
  aoMudar: (corpo: string) => void;
  aoSalvar: () => void;
  aoAlternarModo: () => void;
  /** Recebe a função que abre o menu de formatação em (x, y): o botão "Aa" da tela a usa. */
  menu?: { current: ((x: number, y: number) => void) | null };
  /** Onde o cursor nasce (clique duplo na leitura): seleção no texto, centrada na tela. Só vale ao abrir. */
  selecao?: { de: number; ate: number };
}

export default function Editor({ inicial, externo, aoMudar, aoSalvar, aoAlternarModo, menu, selecao }: PropsEditor) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const nVisto = useRef(externo.n);
  const cb = useRef({ aoMudar, aoSalvar, aoAlternarModo });
  useEffect(() => {
    cb.current = { aoMudar, aoSalvar, aoAlternarModo };
  });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: inicial,
        extensions: [
          Prec.high(
            keymap.of([
              { key: "Mod-s", preventDefault: true, run: () => (cb.current.aoSalvar(), true) },
              { key: "Mod-e", preventDefault: true, run: () => (cb.current.aoAlternarModo(), true) },
            ]),
          ),
          Prec.high(menuEditor), // antes do defaultKeymap: Ctrl+I é itálico, não "selecionar o bloco"
          history(),
          drawSelection(),
          dropCursor(),
          search({ top: true }),
          highlightSelectionMatches(),
          markdown({ base: markdownLanguage, extensions: [sintaxeAnko], addKeymap: true }),
          pasteURLAsLink,
          colarImagens,
          navegacaoEditor,
          previaLatex,
          closeBrackets(),
          EditorState.languageData.of(() => [{ closeBrackets: { brackets: ["[", "("] } }]), // aspas não: atrapalham o texto
          autocompletion({ override: [completarLinks, completarTags], icons: false }),
          destaque,
          indentUnit.of("  "),
          EditorView.lineWrapping,
          EditorState.phrases.of(frases),
          placeholder("Escreva a nota em markdown…"),
          EditorView.contentAttributes.of({ spellcheck: "true", lang: "pt-BR", "aria-label": "Texto da nota" }),
          keymap.of([...closeBracketsKeymap, ...completionKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.aoMudar(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    if (menu) menu.current = (x, y) => abrirMenuEditor(v, x, y);
    v.focus();
    if (selecao) {
      const fim = v.state.doc.length;
      const de = Math.min(selecao.de, fim);
      const ate = Math.min(selecao.ate, fim);
      v.dispatch({ selection: { anchor: de, head: ate } });
      // depois do primeiro layout: quem rola é o #centro, e o CodeMirror rola os ancestrais também
      window.requestAnimationFrame(() => v.dispatch({ effects: EditorView.scrollIntoView(de, { y: "center" }) }));
    }
    return () => {
      if (menu) menu.current = null;
      v.destroy();
      view.current = null;
    };
    // o editor nasce uma vez; mudanças de fora chegam pelo efeito abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || externo.n === nVisto.current) return;
    nVisto.current = externo.n;
    if (v.state.doc.toString() === externo.corpo) return;
    // texto de fora (outro aparelho, conflito): não entra no desfazer
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: externo.corpo }, annotations: Transaction.addToHistory.of(false) });
  }, [externo]);

  return <div className="editor-nota" ref={host} />;
}
