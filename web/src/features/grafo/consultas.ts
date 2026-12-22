import { useQuery } from "@tanstack/react-query";
import { api, dados } from "../../api/cliente";

export function useGrafo(q: string, isoladas: boolean, visao = "notas") {
  return useQuery({
    queryKey: ["grafo", visao, q, isoladas],
    queryFn: () => dados(api.GET("/api/grafo", { params: { query: { visao, q, isoladas } } })),
    placeholderData: (antes) => antes,
  });
}
