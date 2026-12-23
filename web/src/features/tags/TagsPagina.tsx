// Gerenciar tags: renomear e apagar (só a tag exata: tags não têm hierarquia) em todas as notas, com prévia das afetadas.
import { useState } from "react";
import { textoDoErro } from "../../api/cliente";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { urlNota } from "../../app/navegacao";
import { abrirDialogo } from "../../ui/dialogo";
import { useAfetadas, useApagarTag, useRenomearTag, useTags } from "./consultas";

function Previa({ tag, acao, ativo }: { tag: string; acao: "renomear" | "apagar"; ativo: boolean }) {
  const { data } = useAfetadas(tag, acao, ativo);
  if (!data) return null;
  return (
    <>
      <p className="sutil pequeno">
        {data.length} nota(s) {acao === "apagar" ? "perderão" : "terão renomeada"} a tag:
      </p>
      <ul className="lista-simples pequeno">
        {data.slice(0, 50).map((n) => (
          <li key={n.path}>
            <a href={urlNota(n.slug)}>{n.titulo}</a>
          </li>
        ))}
        {data.length > 50 && <li className="sutil">… e mais {data.length - 50}</li>}
      </ul>
    </>
  );
}

function Linha({ tag, n, aviso }: { tag: string; n: number; aviso: (ok: boolean, t: string) => void }) {
  const [aberto, setAberto] = useState({ renomear: false, apagar: false });
  const renomear = useRenomearTag();
  const apagar = useApagarTag();

  async function aoRenomear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const novo = String(new FormData(e.currentTarget).get("novo") ?? "").trim();
    try {
      const r = await renomear.mutateAsync({ tag, novo });
      aviso(true, `#${tag} → #${novo}: ${r.alteradas} nota(s) alterada(s).`);
    } catch (err) {
      aviso(false, textoDoErro(err));
    }
  }

  function aoApagar() {
    abrirDialogo({
      titulo: `Apagar #${tag}?`,
      texto: `A tag sai de ${n} nota(s). As notas continuam lá.`,
      perigo: true,
      ok: "Apagar de todas as notas",
      acao: async () => {
        const r = await apagar.mutateAsync(tag);
        aviso(true, `#${tag} apagada de ${r.alteradas} nota(s).`);
      },
    });
  }

  return (
    <tr>
      <td>
        <a className="tag" data-tag={tag} href="#">
          #{tag}
        </a>
      </td>
      <td>{n}</td>
      <td>
        <details className="acao-tag" onToggle={(e) => setAberto((a) => ({ ...a, renomear: (e.currentTarget as HTMLDetailsElement).open || a.renomear }))}>
          <summary>Renomear</summary>
          <form className="linha-form" onSubmit={aoRenomear}>
            <input name="novo" defaultValue={tag} required pattern="[^\s#,]+" aria-label="Novo nome" />
            <button className="botao" disabled={renomear.isPending}>
              Renomear
            </button>
          </form>
          <Previa tag={tag} acao="renomear" ativo={aberto.renomear} />
        </details>
        <details className="acao-tag" onToggle={(e) => setAberto((a) => ({ ...a, apagar: (e.currentTarget as HTMLDetailsElement).open || a.apagar }))}>
          <summary>Apagar</summary>
          <Previa tag={tag} acao="apagar" ativo={aberto.apagar} />
          <div className="linha-form">
            <button type="button" className="botao perigo" onClick={aoApagar}>
              Apagar de todas as notas
            </button>
          </div>
        </details>
      </td>
    </tr>
  );
}

export function TagsPagina() {
  useTitulo("Tags");
  const tags = useTags().data ?? [];
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <div className="centro-conteudo" data-modo="tags">
      <CentroTopo trilha={<Trilha atual="Tags" />} />
      <div className="centro-pagina">
        <h1>
          Tags <span className="sutil">({tags.length})</span>
        </h1>
        {msg && (
          <p className={"aviso " + (msg.ok ? "ok" : "erro")} role={msg.ok ? undefined : "alert"}>
            {msg.texto}
          </p>
        )}
        <p className="sutil">
          Renomear também renomeia as tags filhas (<code>a/x</code> → <code>b/x</code>). Apagar remove só a tag exata. As alterações são gravadas
          nos arquivos .md e chegam aos outros dispositivos pelo Syncthing.
        </p>
        <table className="tabela-tags">
          <thead>
            <tr>
              <th>Tag</th>
              <th>Notas</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {tags.map((t) => (
              <Linha key={t.tag} tag={t.tag} n={t.n} aviso={(ok, texto) => setMsg({ ok, texto })} />
            ))}
            {!tags.length && (
              <tr>
                <td colSpan={3} className="sutil">
                  Nenhuma tag ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
