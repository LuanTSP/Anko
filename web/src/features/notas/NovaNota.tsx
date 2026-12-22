// Nova nota pelo template (templates/nota.md), com nome único no vault.
import { useState } from "react";
import { useSearchParams } from "react-router";
import { textoDoErro } from "../../api/cliente";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { navegar, urlNota } from "../../app/navegacao";
import { useCategorias } from "../explorador/consultas";
import { useTags } from "../tags/consultas";
import { useCriarNota } from "./consultas";

export const separarTags = (texto: string) =>
  texto
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#/, "").trim())
    .filter(Boolean);

export function NovaNota() {
  useTitulo("Nova nota");
  const [params] = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const criar = useCriarNota();
  const tags = useTags().data ?? [];
  const categorias = useCategorias().data ?? [];

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const r = await criar.mutateAsync({
        titulo: String(f.get("titulo") ?? "").trim(),
        tags: separarTags(String(f.get("tags") ?? "")),
        categoria: String(f.get("categoria") ?? ""),
      });
      navegar(urlNota(r.slug) + "?modo=editar", { replace: true, state: { criada: r.path } }); // nota nova: já para escrever
    } catch (err) {
      setErro(textoDoErro(err));
    }
  }

  return (
    <div className="centro-conteudo" data-modo="nova">
      <CentroTopo trilha={<Trilha atual="Nova nota" />} />
      <div className="centro-pagina">
        <h1>Nova nota</h1>
        {erro && (
          <p className="aviso erro" role="alert">
            {erro}
          </p>
        )}
        <form className="cartao formulario" onSubmit={enviar}>
          <label>
            Título
            <input name="titulo" defaultValue={params.get("titulo") ?? ""} required autoFocus maxLength={150} />
          </label>
          <label>
            Tags <span className="sutil">(separadas por espaço ou vírgula)</span>
            <input name="tags" list="lista-tags" placeholder="matematica sinais" />
            <datalist id="lista-tags">
              {tags.map((t) => (
                <option key={t.tag} value={t.tag} />
              ))}
            </datalist>
          </label>
          <label>
            Categoria <span className="sutil">(pasta dentro de notas/)</span>
            <select name="categoria" defaultValue={params.get("categoria") ?? ""} key={categorias.length}>
              <option value="">(raiz)</option>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {c.replaceAll("/", " › ")}
                </option>
              ))}
            </select>
          </label>
          <button className="botao primario pilula" type="submit" disabled={criar.isPending}>
            Criar nota
          </button>
          <p className="sutil">
            A nota é criada em <code>notas/</code> a partir de <code>templates/nota.md</code>.
          </p>
        </form>
      </div>
    </div>
  );
}
