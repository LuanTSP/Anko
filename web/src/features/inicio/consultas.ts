import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, dados } from "../../api/cliente";

export function useInicio() {
  return useQuery({ queryKey: ["inicio"], queryFn: () => dados(api.GET("/api/inicio")) });
}

export function useReindexar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => dados(api.POST("/api/reindexar")),
    onSuccess: () => qc.invalidateQueries(),
  });
}
