// Menu de botão direito do editor (e do botão "Aa" no celular, onde o toque longo é do sistema),
// mais os atalhos Ctrl+B/I/K. As transformações de texto ficam em comandos.ts.
import { startCompletion } from "@codemirror/autocomplete";
import { EditorView, keymap } from "@codemirror/view";
import { textoDoErro } from "../../api/cliente";
import { abrirNovaAba, navegar, urlNota } from "../../app/navegacao";
import { abrirDialogo, avisar } from "../../ui/dialogo";
import { abrirMenu, type ItemMenu } from "../../ui/menu";
import * as c from "./comandos";
import { inserirImagens } from "./imagens";

/** Roda um comando puro sobre o editor, trocando só o trecho que mudou (um passo no desfazer). */
export function aplicar(view: EditorView, fn: (t: c.Trecho) => c.Trecho): void {
  const doc = view.state.doc.toString();
  const { from, to } = view.state.selection.main;
  const r = fn({ doc, de: from, ate: to });
  let a = 0;
  while (a < doc.length && a < r.doc.length && doc[a] === r.doc[a]) a++;
  let b = 0;
  while (b < doc.length - a && b < r.doc.length - a && doc[doc.length - 1 - b] === r.doc[r.doc.length - 1 - b]) b++;
  view.dispatch({
    changes: doc === r.doc ? [] : { from: a, to: doc.length - b, insert: r.doc.slice(a, r.doc.length - b) },
    selection: { anchor: r.de, head: r.ate },
    scrollIntoView: true,
    userEvent: "input.format",
  });
  view.focus();
}

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const atalho = (tecla: string) => (MAC ? "⌘" : "Ctrl+") + tecla;

function linkExterno(view: EditorView) {
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to);
  abrirDialogo({
    titulo: "Link externo",
    texto: "Endereço da página:",
    valor: /^https?:\/\//.test(sel) ? sel : "https://",
    ok: "Inserir",
    aoCancelar: () => view.focus(),
    acao: (url) => {
      const u = url.trim();
      if (!/^https?:\/\/\S+$/.test(u)) throw new Error("Use um endereço que comece com http:// ou https://.");
      aplicar(view, (t) => c.linkExterno(t, u));
    },
  });
}

function imagemDaInternet(view: EditorView) {
  abrirDialogo({
    titulo: "Imagem da internet",
    texto: "Endereço da imagem:",
    valor: "https://",
    ok: "Inserir",
    aoCancelar: () => view.focus(),
    acao: (url) => {
      const u = url.trim();
      if (!/^https:\/\/\S+$/.test(u)) throw new Error("Use um endereço que comece com https://.");
      aplicar(view, (t) => c.imagemUrl(t, u));
    },
  });
}

function enviarArquivo(view: EditorView) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = true;
  input.addEventListener("change", () => {
    const arquivos = [...(input.files ?? [])];
    if (arquivos.length) void inserirImagens(view, arquivos, view.state.selection.main.head);
  });
  input.click();
}

async function colar(view: EditorView) {
  try {
    const texto = await navigator.clipboard.readText();
    view.dispatch(view.state.replaceSelection(texto));
    view.focus();
  } catch {
    avisar(`O navegador não deixou colar pelo menu. Use ${atalho("V")}.`);
  }
}

async function copiar(view: EditorView, recortar: boolean) {
  const { from, to } = view.state.selection.main;
  try {
    await navigator.clipboard.writeText(view.state.sliceDoc(from, to));
    if (recortar) view.dispatch({ changes: { from, to }, userEvent: "delete.cut" });
    view.focus();
  } catch (e) {
    avisar(textoDoErro(e));
  }
}

/** Itens do menu para a posição do cursor (com os de contexto: link sob o cursor, tabela). */
export function itensDoMenu(view: EditorView): (ItemMenu | null)[] {
  const { from, to, head } = view.state.selection.main;
  const doc = view.state.doc.toString();
  const ap = (fn: (t: c.Trecho) => c.Trecho) => () => aplicar(view, fn);
  const itens: (ItemMenu | null)[] = [];

  const alvo = c.linkEm(doc, head);
  if (alvo) {
    itens.push(
      { icone: "nota", rotulo: `Abrir “${alvo}”`, acao: () => navegar(urlNota(alvo)) },
      { icone: "nova-aba", rotulo: "Abrir em nova aba", acao: () => abrirNovaAba(urlNota(alvo), alvo, "nota") },
      null,
    );
  }
  if (c.naTabela(doc, head)) {
    itens.push(
      { icone: "tabela", rotulo: "Formatar tabela", acao: ap(c.formatarTabela) },
      { icone: "adicionar-linha", rotulo: "Adicionar linha", acao: ap(c.adicionarLinha) },
      { icone: "adicionar-coluna", rotulo: "Adicionar coluna", acao: ap(c.adicionarColuna) },
      null,
    );
  }
  if (to > from) {
    itens.push(
      { icone: "recortar", rotulo: "Recortar", atalho: atalho("X"), acao: () => void copiar(view, true) },
      { icone: "copiar", rotulo: "Copiar", atalho: atalho("C"), acao: () => void copiar(view, false) },
    );
  }
  itens.push(
    { icone: "colar", rotulo: "Colar", atalho: atalho("V"), acao: () => void colar(view) },
    null,
    { icone: "negrito", rotulo: "Negrito", atalho: atalho("B"), acao: ap((t) => c.envolver(t, "**")) },
    { icone: "italico", rotulo: "Itálico", atalho: atalho("I"), acao: ap((t) => c.envolver(t, "*")) },
    { icone: "riscado", rotulo: "Riscado", acao: ap((t) => c.envolver(t, "~~")) },
    { icone: "codigo", rotulo: "Código", acao: ap((t) => c.envolver(t, "`")) },
    {
      icone: "titulo",
      rotulo: "Título",
      sub: [
        { icone: "h1", rotulo: "Título 1", acao: ap((t) => c.prefixar(t, "h1")) },
        { icone: "h2", rotulo: "Título 2", acao: ap((t) => c.prefixar(t, "h2")) },
        { icone: "h3", rotulo: "Título 3", acao: ap((t) => c.prefixar(t, "h3")) },
        { icone: "h4", rotulo: "Título 4", acao: ap((t) => c.prefixar(t, "h4")) },
        { icone: "h5", rotulo: "Título 5", acao: ap((t) => c.prefixar(t, "h5")) },
        { icone: "h6", rotulo: "Título 6", acao: ap((t) => c.prefixar(t, "h6")) },
        { icone: "paragrafo", rotulo: "Texto normal", acao: ap((t) => c.prefixar(t, "normal")) },
      ],
    },
    {
      icone: "lista",
      rotulo: "Lista",
      sub: [
        { icone: "lista", rotulo: "Lista", acao: ap((t) => c.prefixar(t, "lista")) },
        { icone: "lista-numerada", rotulo: "Lista numerada", acao: ap((t) => c.prefixar(t, "numerada")) },
        { icone: "tarefa", rotulo: "Tarefa", acao: ap((t) => c.prefixar(t, "tarefa")) },
        { icone: "citacao", rotulo: "Citação", acao: ap((t) => c.prefixar(t, "citacao")) },
      ],
    },
    null,
    {
      icone: "link",
      rotulo: "Link para nota",
      acao: () => {
        aplicar(view, (t) => c.linkNota(t));
        startCompletion(view);
      },
    },
    { icone: "link-externo", rotulo: "Link externo…", atalho: atalho("K"), acao: () => linkExterno(view) },
    {
      icone: "imagem",
      rotulo: "Imagem",
      sub: [
        {
          icone: "imagem",
          rotulo: "Dos anexos",
          acao: () => {
            aplicar(view, (t) => c.imagemAnexo(t));
            startCompletion(view);
          },
        },
        { icone: "enviar", rotulo: "Enviar arquivo…", acao: () => enviarArquivo(view) },
        { icone: "internet", rotulo: "Da internet…", acao: () => imagemDaInternet(view) },
      ],
    },
    {
      icone: "adicionar",
      rotulo: "Inserir",
      sub: [
        { icone: "formula", rotulo: "Fórmula na linha", acao: ap(c.formulaInline) },
        { icone: "formula-bloco", rotulo: "Fórmula em bloco", acao: ap(c.formulaBloco) },
        { icone: "codigo", rotulo: "Bloco de código", acao: ap(c.blocoCodigo) },
        { icone: "tabela", rotulo: "Tabela", acao: ap(c.tabela) },
        { icone: "cards", rotulo: "Card (frente :: verso)", acao: ap(c.card) },
        { icone: "linha", rotulo: "Linha horizontal", acao: ap(c.linhaHorizontal) },
      ],
    },
  );
  return itens;
}

export function abrirMenuEditor(view: EditorView, x: number, y: number): void {
  abrirMenu(x, y, itensDoMenu(view), () => view.focus());
}

export const menuEditor = [
  EditorView.domEventHandlers({
    contextmenu(e, view) {
      // toque longo é do sistema (seleção, lupa): lá o menu sai pelo botão "Aa"
      if ((e as PointerEvent).pointerType === "touch") return false;
      e.preventDefault();
      const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
      const { from, to } = view.state.selection.main;
      if (pos !== null && (pos < from || pos > to)) view.dispatch({ selection: { anchor: pos } });
      abrirMenuEditor(view, e.clientX, e.clientY);
      return true;
    },
  }),
  keymap.of([
    { key: "Mod-b", preventDefault: true, run: (v) => (aplicar(v, (t) => c.envolver(t, "**")), true) },
    { key: "Mod-i", preventDefault: true, run: (v) => (aplicar(v, (t) => c.envolver(t, "*")), true) },
    { key: "Mod-k", preventDefault: true, run: (v) => (linkExterno(v), true) },
  ]),
];
