import { useQuery } from "@tanstack/react-query";
import { api, dados, type Esquemas } from "../../api/cliente";

export type ItemArvore = Esquemas["ItemPasta"] | Esquemas["ItemNota"];

export function useArvore() {
  return useQuery({ queryKey: ["explorador"], queryFn: () => dados(api.GET("/api/explorador")) });
}

export function useBusca(q: string) {
  return useQuery({
    queryKey: ["busca", q],
    queryFn: () => dados(api.GET("/api/busca", { params: { query: { q } } })),
    enabled: !!q.trim(),
    placeholderData: (antes) => antes,
  });
}

export function useCategorias() {
  return useQuery({ queryKey: ["categorias"], queryFn: () => dados(api.GET("/api/categorias")) });
}
