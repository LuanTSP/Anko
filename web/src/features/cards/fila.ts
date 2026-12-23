// Regras puras da tela de revisão.
import type { Esquemas } from "../../api/cliente";

type Resumo = Pick<Esquemas["ResumoFila"], "pendentes" | "novos" | "revisados_hoje">;

/** Progresso do dia: feitas / (feitas + o que falta agora). Sem nada para fazer, a barra fica cheia. */
export function progresso(r: Resumo): { feitas: number; faltam: number; fracao: number } {
  const faltam = r.pendentes + r.novos;
  const total = r.revisados_hoje + faltam;
  return { feitas: r.revisados_hoje, faltam, fracao: total ? r.revisados_hoje / total : 1 };
}
