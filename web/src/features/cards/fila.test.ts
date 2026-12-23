import { describe, expect, it } from "vitest";
import { progresso } from "./fila";

describe("progresso", () => {
  it("feitas sobre feitas + o que falta", () => {
    expect(progresso({ pendentes: 2, novos: 1, revisados_hoje: 1 })).toEqual({ feitas: 1, faltam: 3, fracao: 0.25 });
  });
  it("nada a fazer: cheia; nada feito: vazia", () => {
    expect(progresso({ pendentes: 0, novos: 0, revisados_hoje: 0 }).fracao).toBe(1);
    expect(progresso({ pendentes: 4, novos: 0, revisados_hoje: 0 }).fracao).toBe(0);
  });
});
