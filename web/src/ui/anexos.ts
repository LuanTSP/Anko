// Envio de imagens para anexos/ (POST /api/anexos), usado pelo editor e pelos flashcards da nota.
// Fica fora do editor para não puxar o CodeMirror para a página da nota.
import { ErroApi } from "../api/cliente";
import { queryClient } from "../api/consultas";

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

export const imagensDe = (lista: FileList | null | undefined) => [...(lista ?? [])].filter((f) => f.type.startsWith("image/"));

/** Endereço de um anexo (o mesmo que o servidor põe no <img> de ![[nome]]). */
export const urlArquivo = (nome: string) => "/arquivo/" + nome.split("/").map(encodeURIComponent).join("/");

const EXT_IMAGEM = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
/** As imagens ![[nome.png]] (ou ![[nome.png|300]]) de um texto, na ordem. */
export function imagensDoTexto(texto: string): string[] {
  return [...texto.matchAll(/!\[\[([^[\]\n|#]+?)(?:\|[^\]\n]*)?\]\]/g)].map((m) => m[1].trim()).filter((n) => EXT_IMAGEM.test(n));
}
