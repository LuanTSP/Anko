import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, dados } from "../../api/cliente";
import { CHAVE_SESSAO } from "../../api/consultas";

/** Sessão: dados da instância; erro 401 = precisa entrar. */
export function useSessao() {
  return useQuery({ queryKey: CHAVE_SESSAO, queryFn: () => dados(api.GET("/api/sessao")), staleTime: Infinity, retry: false });
}

export function useEntrar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (senha: string) => dados(api.POST("/api/auth/entrar", { body: { senha } })),
    onSuccess: () => qc.resetQueries(),
  });
}

export function useSair() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => dados(api.POST("/api/auth/sair")),
    onSuccess: () => qc.resetQueries(),
  });
}
