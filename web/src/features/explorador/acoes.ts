// Ações do explorador (menu de contexto, botões e arrastar): chamam /api/organizar/* e depois
// recarregam o que depende da árvore. Os erros aparecem no diálogo.
import { api, dados } from "../../api/cliente";
import { queryClient } from "../../api/consultas";
import { abrirDoExplorador, abrirEmAba, abrirNovaAba, fecharUrls, renomearUrl, urlNota } from "../../app/navegacao";
import { abrirDialogo, avisar } from "../../ui/dialogo";
import type { ItemMenu } from "../../ui/menu";
import { filtrarExplorador, useExplorador } from "./estado";

const nomeDe = (cat: string) => (cat ? cat.split("/").pop()! : "");
const pai = (cat: string) => cat.split("/").slice(0, -1).join("/");
const recarregar = () => queryClient.invalidateQueries();

export function novaPasta(cat: string): void {
  abrirDialogo({
    titulo: cat ? `Nova pasta em “${nomeDe(cat)}”` : "Nova pasta",
    texto: "Pastas são categorias: as notas de dentro pertencem a ela e às categorias acima.",
    valor: "",
    ok: "Criar",
    acao: async (nome) => {
      await dados(api.POST("/api/organizar/pasta", { body: { pai: cat, nome } }));
      useExplorador.getState().abrirCaminho(cat);
      await recarregar();
    },
  });
}

export function renomearPasta(cat: string): void {
  abrirDialogo({
    titulo: "Renomear pasta",
    valor: nomeDe(cat),
    ok: "Renomear",
    texto: "Os links entre notas não mudam (eles usam o nome da nota, não a pasta).",
    acao: async (nome) => {
      const aberta = useExplorador.getState().abertas.includes(cat);
      const r = await dados(api.POST("/api/organizar/renomear-pasta", { body: { categoria: cat, nome } }));
      useExplorador.getState().abrirCaminho(aberta ? r.categoria : pai(r.categoria));
      await recarregar();
    },
  });
}

/** nNotas: null para nota; número de notas dentro, para pasta. */
export function apagar(origem: string, rotulo: string, nNotas: number | null): void {
  const pasta = nNotas !== null;
  abrirDialogo({
    titulo: `Apagar “${rotulo}”?`,
    texto:
      (pasta ? "A pasta" + (nNotas ? ` e as ${nNotas} nota(s) dentro dela vão` : " vai") : "A nota vai") +
      " para a lixeira do vault (.trash), de onde dá para recuperar.",
    perigo: true,
    ok: "Mover para a lixeira",
    acao: async () => {
      const r = await dados(api.POST("/api/organizar/apagar", { body: { origem } }));
      fecharUrls(r.slugs.map(urlNota));
      await recarregar();
    },
  });
}

export function renomearNota(path: string, slug: string): void {
  abrirDialogo({
    titulo: "Renomear nota",
    valor: slug,
    ok: "Renomear",
    texto: "Os [[links]] para esta nota em todo o vault são atualizados para o nome novo.",
    acao: async (nome) => {
      const r = await dados(api.POST("/api/organizar/renomear-nota", { body: { path, nome } }));
      await recarregar();
      renomearUrl(urlNota(r.slug_antigo), urlNota(r.slug), r.slug);
    },
  });
}

export async function moverPara(origem: string, destino: string): Promise<void> {
  try {
    await dados(api.POST("/api/organizar/mover", { body: { origem, destino } }));
    useExplorador.getState().abrirCaminho(destino);
    await recarregar();
  } catch (e) {
    avisar(e instanceof Error ? e.message : "Erro.");
  }
}

export function itensPasta(cat: string, nNotas: number): (ItemMenu | null)[] {
  const itens: (ItemMenu | null)[] = [
    { icone: "nota-nova", rotulo: "Nova nota aqui", acao: () => abrirEmAba("/nova?categoria=" + encodeURIComponent(cat), "Nova nota", "nova") },
    { icone: "pasta-nova", rotulo: "Nova pasta aqui", acao: () => novaPasta(cat) },
  ];
  if (cat) {
    itens.push(
      null,
      { icone: "renomear", rotulo: "Renomear…", acao: () => renomearPasta(cat) },
      { icone: "busca", rotulo: "Filtrar por @" + nomeDe(cat), acao: () => filtrarExplorador("@" + cat.replace(/\s+/g, "-")) },
      null,
      { icone: "lixeira", rotulo: "Apagar…", acao: () => apagar("notas/" + cat, nomeDe(cat), nNotas), perigo: true },
    );
  }
  return itens;
}

export function itensNota(path: string, slug: string): (ItemMenu | null)[] {
  return [
    { icone: "nota", rotulo: "Abrir", acao: () => abrirDoExplorador(urlNota(slug), slug) },
    { icone: "nova-aba", rotulo: "Abrir em nova aba", acao: () => abrirNovaAba(urlNota(slug), slug, "nota") },
    null,
    { icone: "renomear", rotulo: "Renomear…", acao: () => renomearNota(path, slug) },
    null,
    { icone: "lixeira", rotulo: "Apagar…", acao: () => apagar(path, slug, null), perigo: true },
  ];
}
