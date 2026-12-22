// Estilo do texto no editor: cada trecho do markdown ganha uma classe (cm-h1, cm-marca…), e o
// editor.css dá a aparência pelos tokens do app. Títulos têm o tamanho da leitura; os sinais do
// markdown (#, **, [[ ]], $) ficam apagados, mas sempre visíveis e editáveis.
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { marcas } from "./markdown";

export const destaque = syntaxHighlighting(
  HighlightStyle.define([
    { tag: t.heading1, class: "cm-h1" },
    { tag: t.heading2, class: "cm-h2" },
    { tag: t.heading3, class: "cm-h3" },
    { tag: t.heading4, class: "cm-h4" },
    { tag: t.heading5, class: "cm-h5" },
    { tag: t.heading6, class: "cm-h6" },
    { tag: t.strong, class: "cm-forte" },
    { tag: t.emphasis, class: "cm-italico" },
    { tag: t.strikethrough, class: "cm-riscado" },
    { tag: t.processingInstruction, class: "cm-marca" },
    { tag: marcas.wikilink, class: "cm-wikilink" },
    { tag: [t.link, t.url], class: "cm-link" },
    { tag: t.monospace, class: "cm-codigo" },
    { tag: marcas.matematica, class: "cm-mat" },
    { tag: marcas.hashtag, class: "cm-tag" },
    { tag: t.quote, class: "cm-citacao" },
    { tag: t.contentSeparator, class: "cm-hr" },
    { tag: t.atom, class: "cm-tarefa" },
  ]),
);

/** Textos das peças do CodeMirror que aparecem na tela (busca, autocompletar). */
export const frases = {
  Find: "Buscar",
  Replace: "Substituir",
  next: "próximo",
  previous: "anterior",
  all: "todos",
  "match case": "maiúsculas",
  regexp: "regex",
  "by word": "palavra inteira",
  replace: "substituir",
  "replace all": "substituir todos",
  close: "fechar",
  "current match": "ocorrência atual",
  "replaced match on line $": "substituído na linha $",
  "replaced $ matches": "$ substituições",
  "on line": "na linha",
  "Go to line": "Ir para a linha",
  go: "ir",
  "Completions": "Sugestões",
};
