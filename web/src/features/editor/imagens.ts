// Imagens no editor: colar ou arrastar um arquivo de imagem envia para anexos/ (POST /api/anexos)
// e insere ![[nome]] onde estava o cursor (ou onde caiu o arquivo).
import { EditorView } from "@codemirror/view";
import { ErroApi, textoDoErro } from "../../api/cliente";
import { queryClient } from "../../api/consultas";
import { avisar } from "../../ui/dialogo";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/avif": "avif", "image/bmp": "bmp" };

/** Nome para o arquivo: o original, ou "colado-<data>" quando o navegador inventa ("image.png"). */
export function nomeDoArquivo(f: { name: string; type: string }, agora = new Date()): string {
  const ext = EXT[f.type] ?? (f.name.split(".").pop() || "png");
  if (f.name && !/^image\.\w+$/i.test(f.name)) return f.name;
  const p = (n: number) => String(n).padStart(2, "0");
  const data = `${agora.getFullYear()}${p(agora.getMonth() + 1)}${p(agora.getDate())}-${p(agora.getHours())}${p(agora.getMinutes())}${p(agora.getSeconds())}`;
  return `colado-${data}.${ext}`;
}

export async function enviarImagem(f: File): Promise<string> {
  let r: Response;
  try {
    r = await fetch("/api/anexos?nome=" + encodeURIComponent(nomeDoArquivo(f)), {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": f.type || "application/octet-stream" },
      body: f,
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor.");
  }
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroApi(r.status, corpo.detail ?? "Não foi possível enviar a imagem.");
  void queryClient.invalidateQueries({ queryKey: ["anexos"] });
  return corpo.nome as string;
}

const imagensDe = (lista: FileList | null | undefined) => [...(lista ?? [])].filter((f) => f.type.startsWith("image/"));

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
