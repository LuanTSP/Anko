import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, dados, type Esquemas } from "../../api/cliente";
import { comuns, type FiltrosCards } from "./filtros";

const consulta = (f: FiltrosCards) => ({ ...comuns(f), nota: f.nota || undefined });

export function useFila(f: FiltrosCards) {
  return useQuery({
    queryKey: ["cards", "fila", comuns(f)],
    queryFn: () => dados(api.GET("/api/cards/fila", { params: { query: consulta(f) } })),
    placeholderData: keepPreviousData,
  });
}

export function useListaCards(f: FiltrosCards) {
  return useQuery({
    queryKey: ["cards", "lista", f],
    queryFn: () =>
      dados(api.GET("/api/cards", { params: { query: { ...consulta(f), q: f.q || undefined, estado: f.estado || undefined } } })),
    placeholderData: keepPreviousData,
  });
}

export function usePrevisao(f: FiltrosCards) {
  return useQuery({
    queryKey: ["cards", "previsao", comuns(f)],
    queryFn: () => dados(api.GET("/api/cards/previsao", { params: { query: consulta(f) } })),
    placeholderData: keepPreviousData,
  });
}

export function useResponder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Esquemas["Resposta"]) => dados(api.POST("/api/cards/responder", { body })),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ["cards"] }), qc.invalidateQueries({ queryKey: ["inicio"] })]),
  });
}
