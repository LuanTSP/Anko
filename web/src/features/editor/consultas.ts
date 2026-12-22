// Texto da nota para o editor (corpo sem o frontmatter + tags do frontmatter) e a gravação.
import { useQuery } from "@tanstack/react-query";
import { api, dados, ErroApi, type Esquemas } from "../../api/cliente";

export type Fonte = Esquemas["FonteNota"];
export type Gravacao = { ok: Fonte } | { conflito: Fonte };

export const chaveFonte = (slug: string) => ["fonte", slug] as const;

export function useFonte(slug: string) {
  return useQuery({
    queryKey: chaveFonte(slug),
    queryFn: () => dados(api.GET("/api/notas/{slug}/fonte", { params: { path: { slug } } })),
    enabled: !!slug,
    staleTime: 0,
  });
}

/** Grava; 409 vira `{conflito: <o que está no disco>}` em vez de erro. */
export async function gravarFonte(slug: string, body: Esquemas["SalvarFonte"]): Promise<Gravacao> {
  let r;
  try {
    r = await api.PUT("/api/notas/{slug}/fonte", { params: { path: { slug } }, body });
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor.");
  }
  if (r.response.status === 409) return { conflito: (r.error as Esquemas["ConflitoFonte"]).atual };
  if (!r.response.ok || !r.data) throw new ErroApi(r.response.status, (r.error as { detail?: string })?.detail ?? "Erro ao salvar.");
  return { ok: r.data };
}

/** Na saída da página: o navegador termina o envio mesmo depois de fechar a aba. */
export function gravarFonteNaSaida(slug: string, body: Esquemas["SalvarFonte"]): void {
  void fetch(`/api/notas/${encodeURIComponent(slug)}/fonte`, {
    method: "PUT",
    keepalive: true,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}
