// Cache das consultas (TanStack Query): configuração comum e reação ao login expirado.
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ErroApi } from "./cliente";

export const CHAVE_SESSAO = ["sessao"] as const;

function seExpirou(e: unknown, cliente: () => QueryClient) {
  // 401 fora da própria sessão: o login expirou; a sessão é consultada de novo e a tela de login aparece.
  // Sem sessão aberta (já na tela de login, ex.: senha errada) não há o que expirar: reconsultar
  // poria a sessão em "pendente", desmontaria o Login e apagaria a mensagem de erro.
  if (!(e instanceof ErroApi && e.status === 401)) return;
  if (cliente().getQueryData(CHAVE_SESSAO) === undefined) return;
  void cliente().invalidateQueries({ queryKey: CHAVE_SESSAO });
}

export function criarQueryClient(): QueryClient {
  const qc: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (e, q) => {
        if (q.queryKey[0] !== CHAVE_SESSAO[0]) seExpirou(e, () => qc);
      },
    }),
    mutationCache: new MutationCache({ onError: (e) => seExpirou(e, () => qc) }),
    defaultOptions: {
      queries: {
        retry: (n, e) => !(e instanceof ErroApi && e.status >= 400 && e.status < 500) && n < 2,
        refetchOnWindowFocus: false,
        staleTime: 30_000, // os eventos do servidor (SSE) invalidam quando o vault muda
      },
    },
  });
  return qc;
}

/** O cache único do app (também usado por ações fora de componentes, como as do explorador). */
export const queryClient = criarQueryClient();
