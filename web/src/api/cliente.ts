// Cliente tipado da API (/api/*). Os tipos vêm de tipos.gen.ts, gerado do contrato do servidor
// (web/openapi.json): mudou um esquema no Python? `npm run gen:api` e o tsc aponta o que ajustar.
// Componentes não chamam isto direto: usam os hooks da feature (features/<feature>/consultas.ts).
import createClient from "openapi-fetch";
import type { components, paths } from "./tipos.gen";

export type Esquemas = components["schemas"];

export const api = createClient<paths>({ baseUrl: "", credentials: "same-origin" });

/** Erro de uma chamada à API, com o status HTTP e a mensagem do servidor (`detail`). */
export class ErroApi extends Error {
  readonly status: number;
  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.name = "ErroApi";
    this.status = status;
  }
}

function mensagem(erro: unknown, status: number): string {
  const detail = (erro as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return "Dados inválidos.";
  return status ? `Erro inesperado do servidor (${status}).` : "Sem conexão com o servidor.";
}

/** Espera a chamada do openapi-fetch e devolve os dados, ou lança ErroApi. */
export async function dados<T>(
  chamada: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let r;
  try {
    r = await chamada;
  } catch {
    throw new ErroApi(0, "Sem conexão com o servidor.");
  }
  if (r.error !== undefined || !r.response.ok) throw new ErroApi(r.response.status, mensagem(r.error, r.response.status));
  return r.data as T;
}

export function textoDoErro(e: unknown): string {
  return e instanceof Error ? e.message : "Erro inesperado.";
}
