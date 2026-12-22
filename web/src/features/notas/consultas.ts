import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, dados, type Esquemas } from "../../api/cliente";

export function useNota(slug: string) {
  return useQuery({
    queryKey: ["nota", slug],
    queryFn: () => dados(api.GET("/api/notas/{slug}", { params: { path: { slug } } })),
    enabled: !!slug,
  });
}

/** Todas as notas (para títulos, autocompletar e filtros). */
export function useNotas() {
  return useQuery({ queryKey: ["notas"], queryFn: () => dados(api.GET("/api/notas")) });
}

export function useCriarNota() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Esquemas["NovaNota"]) => dados(api.POST("/api/notas", { body })),
    onSuccess: () => qc.invalidateQueries(),
  });
}
