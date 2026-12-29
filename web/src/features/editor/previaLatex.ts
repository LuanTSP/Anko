// Prévia do LaTeX no editor: com o cursor dentro de uma fórmula ($…$, $$…$$ ou o bloco $$), a fórmula
// desenhada pelo KaTeX (o mesmo da leitura) aparece logo abaixo da linha. O código continua visível
// (nada de WYSIWYG): a prévia é um acréscimo, e some quando o cursor sai da fórmula. Uma só por vez.
import { syntaxTree } from "@codemirror/language";
import { EditorState, StateField, type Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import katex from "katex";

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>;

export interface FormulaNoCursor {
  /** O LaTeX, sem os $. */
  tex: string;
  /** Bloco ($$ numa linha própria ou $$…$$ inline): desenha centrado e grande. */
  bloco: boolean;
  /** Onde a prévia entra: o fim da linha em que a fórmula termina. */
  pos: number;
}

function formulaEm(node: SyntaxNode | null): SyntaxNode | null {
  for (let n = node; n; n = n.parent) if (n.name === "InlineMath" || n.name === "BlockMath") return n;
  return null;
}

/** A fórmula em que o cursor está (inclusive encostado nos $ de fora), ou null. */
export function formulaNoCursor(state: EditorState): FormulaNoCursor | null {
  const { head } = state.selection.main;
  const arvore = syntaxTree(state);
  const n = formulaEm(arvore.resolveInner(head, -1)) ?? formulaEm(arvore.resolveInner(head, 1));
  if (!n) return null;
  const marcas = n.getChildren("MathMark");
  const de = marcas[0]?.to ?? n.from;
  const fechada = marcas.length > 1;
  const ate = fechada ? marcas[marcas.length - 1].from : n.to;
  const tex = state.sliceDoc(de, ate).trim();
  if (!tex) return null;
  const abre = state.sliceDoc(n.from, de);
  return { tex, bloco: n.name === "BlockMath" || abre === "$$", pos: state.doc.lineAt(n.to).to };
}

class Previa extends WidgetType {
  constructor(
    readonly tex: string,
    readonly bloco: boolean,
  ) {
    super();
  }
  eq(outra: Previa) {
    return outra.tex === this.tex && outra.bloco === this.bloco;
  }
  toDOM() {
    const el = document.createElement("div");
    el.className = "cm-previa-latex" + (this.bloco ? " bloco" : "");
    el.setAttribute("aria-hidden", "true"); // o texto da fórmula já está no editor
    try {
      katex.render(this.tex, el, { displayMode: this.bloco, throwOnError: true });
    } catch (e) {
      // a mensagem do KaTeX é em inglês: mostra em português onde está o problema (ele dá a posição)
      el.classList.add("erro");
      const pos = e instanceof katex.ParseError && typeof e.position === "number" ? e.position : null;
      const trecho = pos === null ? "" : this.tex.slice(Math.max(0, pos - 12), pos + 12).trim();
      el.textContent = trecho ? `Fórmula com erro perto de “${trecho}”` : "Fórmula com erro";
    }
    return el;
  }
  ignoreEvent() {
    return false; // clicar na prévia põe o cursor ali perto, como num texto
  }
}

function decorar(state: EditorState): DecorationSet {
  const f = formulaNoCursor(state);
  if (!f) return Decoration.none;
  const d: Range<Decoration> = Decoration.widget({ widget: new Previa(f.tex, f.bloco), block: true, side: 1 }).range(f.pos);
  return Decoration.set([d]);
}

/** Widgets de bloco precisam vir de um StateField (não de um ViewPlugin). */
export const previaLatex = StateField.define<DecorationSet>({
  create: decorar,
  update(atual, tr) {
    if (!tr.docChanged && !tr.selection && syntaxTree(tr.state) === syntaxTree(tr.startState)) return atual;
    return decorar(tr.state);
  },
  provide: (f) => EditorView.decorations.from(f),
});
