import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, dados } from "../../api/cliente";

export function useTags() {
  return useQuery({ queryKey: ["tags"], queryFn: () => dados(api.GET("/api/tags")) });
}

export function useAfetadas(tag: string, acao: "renomear" | "apagar", ativo: boolean) {
  return useQuery({
    queryKey: ["tags", "afetadas", tag, acao],
    queryFn: () => dados(api.GET("/api/tags/afetadas", { params: { query: { tag, acao } } })),
    enabled: ativo,
  });
}

export function useRenomearTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { tag: string; novo: string }) => dados(api.POST("/api/tags/renomear", { body: b })),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useApagarTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tag: string) => dados(api.POST("/api/tags/apagar", { body: { tag } })),
    onSuccess: () => qc.invalidateQueries(),
  });
}
