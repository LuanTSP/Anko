// Ações sobre uma nota usadas em mais de um lugar (explorador e cabeçalho da nota).
import { api, dados } from "../../api/cliente";
import { queryClient } from "../../api/consultas";
import { renomearUrl, urlNota } from "../../app/navegacao";
import { abrirDialogo } from "../../ui/dialogo";

/** Pergunta o nome novo e renomeia (o servidor reescreve os [[links]] do vault); a aba segue a nota. */
export function renomearNota(path: string, slug: string): void {
  abrirDialogo({
    titulo: "Renomear nota",
    valor: slug,
    ok: "Renomear",
    texto: "Os [[links]] para esta nota em todo o vault são atualizados para o nome novo.",
    acao: async (nome) => {
      const r = await dados(api.POST("/api/organizar/renomear-nota", { body: { path, nome } }));
      await queryClient.invalidateQueries();
      renomearUrl(urlNota(r.slug_antigo), urlNota(r.slug), r.slug);
    },
  });
}
