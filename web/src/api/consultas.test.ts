import { describe, expect, it, vi } from "vitest";
import { ErroApi } from "./cliente";
import { CHAVE_SESSAO, criarQueryClient } from "./consultas";

async function falharCom401(qc: ReturnType<typeof criarQueryClient>) {
  const m = qc.getMutationCache().build(qc, {
    mutationFn: () => Promise.reject(new ErroApi(401, "Senha incorreta.")),
  });
  await m.execute(undefined).catch(() => undefined);
}

describe("401 e a sessão", () => {
  it("com sessão aberta, um 401 reconsulta a sessão (login expirou)", async () => {
    const qc = criarQueryClient();
    qc.setQueryData(CHAVE_SESSAO, { login: true, dispositivo: "x", dev: false });
    const inv = vi.spyOn(qc, "invalidateQueries");
    await falharCom401(qc);
    expect(inv).toHaveBeenCalledWith({ queryKey: CHAVE_SESSAO });
  });

  it("sem sessão (tela de login, senha errada), nada é reconsultado", async () => {
    const qc = criarQueryClient();
    const inv = vi.spyOn(qc, "invalidateQueries");
    await falharCom401(qc);
    expect(inv).not.toHaveBeenCalled();
  });
});
