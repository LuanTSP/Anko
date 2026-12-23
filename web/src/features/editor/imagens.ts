// Imagens no editor: colar ou arrastar um arquivo de imagem envia para anexos/ (POST /api/anexos)
// e insere ![[nome]] onde estava o cursor (ou onde caiu o arquivo).
import { EditorView } from "@codemirror/view";
import { textoDoErro } from "../../api/cliente";
import { enviarImagem, imagensDe } from "../../ui/anexos";
import { avisar } from "../../ui/dialogo";

export { nomeDoArquivo } from "../../ui/anexos";

/** Envia as imagens e insere ![[nome]] em `pos` (erros viram aviso). */
export async function inserirImagens(view: EditorView, arquivos: File[], pos: number) {
  const nomes: string[] = [];
  for (const f of arquivos) {
    try {
      nomes.push(await enviarImagem(f));
    } catch (e) {
      avisar(textoDoErro(e));
    }
  }
  if (!nomes.length) return;
  const texto = nomes.map((n) => `![[${n}]]`).join("\n");
  view.dispatch({ changes: { from: pos, insert: texto }, selection: { anchor: pos + texto.length } });
  view.focus();
}

export const colarImagens = EditorView.domEventHandlers({
  paste(e, view) {
    const arquivos = imagensDe(e.clipboardData?.files);
    if (!arquivos.length) return false;
    e.preventDefault();
    const { from, to } = view.state.selection.main;
    if (to > from) view.dispatch({ changes: { from, to } });
    void inserirImagens(view, arquivos, from);
    return true;
  },
  drop(e, view) {
    const arquivos = imagensDe(e.dataTransfer?.files);
    if (!arquivos.length) return false;
    e.preventDefault();
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
    void inserirImagens(view, arquivos, pos);
    return true;
  },
});
