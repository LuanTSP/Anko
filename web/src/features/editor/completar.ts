// Autocompletar do editor: [[ sugere notas, ![[ sugere imagens dos anexos e # sugere tags.
// As listas vêm do cache das consultas (as mesmas do resto do app; o SSE as invalida).
import type { Completion, CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import { api, dados } from "../../api/cliente";
import { queryClient } from "../../api/consultas";

const notas = () => queryClient.fetchQuery({ queryKey: ["notas"], queryFn: () => dados(api.GET("/api/notas")), staleTime: 30_000 });
const anexos = () => queryClient.fetchQuery({ queryKey: ["anexos"], queryFn: () => dados(api.GET("/api/anexos")), staleTime: 30_000 });
const tags = () => queryClient.fetchQuery({ queryKey: ["tags"], queryFn: () => dados(api.GET("/api/tags")), staleTime: 30_000 });

/** Aplica "Nome" e fecha com ]] (sem duplicar se o ]] já estiver depois do cursor). */
function fecharLink(nome: string) {
  return (view: import("@codemirror/view").EditorView, _c: Completion, from: number, to: number) => {
    const depois = view.state.sliceDoc(to, to + 2);
    const fim = depois === "]]" ? to + 2 : to;
    view.dispatch({ changes: { from, to: fim, insert: nome + "]]" }, selection: { anchor: from + nome.length + 2 } });
  };
}

export const completarLinks: CompletionSource = async (cx: CompletionContext): Promise<CompletionResult | null> => {
  const m = cx.matchBefore(/!?\[\[[^[\]\n|#]*$/);
  if (!m) return null;
  const embed = m.text.startsWith("!");
  const from = m.from + (embed ? 3 : 2);
  const digitado = m.text.slice(embed ? 3 : 2);
  if (embed) {
    const lista = await anexos();
    return { from, validFor: /^[^[\]\n|#]*$/, options: lista.map((nome) => ({ label: nome, type: "file", apply: fecharLink(nome) })) };
  }
  const lista = await notas();
  const options: Completion[] = lista.map((n) => ({
    label: n.slug,
    detail: n.categoria || undefined,
    type: "text",
    apply: fecharLink(n.slug),
  }));
  const nome = digitado.trim();
  // só quando nenhuma nota contém o digitado: senão "nota nova" casaria melhor que a nota de verdade
  const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (nome && !lista.some((n) => semAcento(n.slug).includes(semAcento(nome)))) {
    options.push({ label: nome, detail: "nota nova (link quebrado até criar)", type: "keyword", boost: -99, apply: fecharLink(nome) });
  }
  return { from, validFor: /^[^[\]\n|#]*$/, options };
};

export const completarTags: CompletionSource = async (cx: CompletionContext): Promise<CompletionResult | null> => {
  const m = cx.matchBefore(/(?:^|[\s([{])#[\p{L}\p{N}_/-]*$/u);
  if (!m) return null;
  const hash = m.text.indexOf("#");
  const from = m.from + hash + 1;
  if (from === cx.pos && !cx.explicit) return null; // "#" sozinho pode ser um título ("# "): espera a 1ª letra
  const lista = await tags();
  return { from, validFor: /^[\p{L}\p{N}_/-]*$/u, options: lista.map((t) => ({ label: t.tag, detail: String(t.n), type: "variable" })) };
};
