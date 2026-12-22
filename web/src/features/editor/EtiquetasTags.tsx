// Tags da nota como etiquetas, nos dois modos: as do cabeçalho (YAML) têm × e o + acrescenta
// (sugerindo as tags que já existem); as #tags escritas no texto aparecem apagadas, só para ver.
import { useId, useState } from "react";
import { Icone } from "../../ui/Icone";
import { useTags } from "../tags/consultas";

export function normalizarTag(t: string): string {
  return t.trim().replace(/^#+/, "").trim().toLowerCase().replace(/\s+/g, "-");
}

export function EtiquetasTags({ yaml, doTexto, aoMudar }: { yaml: string[]; doTexto: string[]; aoMudar: (tags: string[]) => void }) {
  const [abrindo, setAbrindo] = useState(false);
  const lista = useId();
  const { data: todas } = useTags();
  const so = doTexto.filter((t) => !yaml.includes(t));

  const adicionar = (bruto: string) => {
    const novas = bruto.split(/[,\s]+/).map(normalizarTag).filter((t) => t && !yaml.includes(t));
    if (novas.length) aoMudar([...yaml, ...novas]);
    setAbrindo(false);
  };

  return (
    <span className="etiquetas-tags">
      {yaml.map((t) => (
        <span key={t} className="tag tag-yaml">
          <a className="tag-nome" data-tag={t} href="#">
            #{t}
          </a>
          <button type="button" className="tag-remover" aria-label={`Remover a tag ${t}`} title="Remover tag" onClick={() => aoMudar(yaml.filter((x) => x !== t))}>
            <Icone nome="fechar" />
          </button>
        </span>
      ))}
      {so.map((t) => (
        <a key={t} className="tag tag-texto" data-tag={t} href="#" title="Escrita no texto da nota">
          #{t}
        </a>
      ))}
      {abrindo ? (
        <input
          className="tag-nova"
          list={lista}
          autoFocus
          placeholder="nova tag"
          aria-label="Nova tag"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              adicionar(e.currentTarget.value);
            } else if (e.key === "Escape") setAbrindo(false);
          }}
          onBlur={(e) => (e.currentTarget.value.trim() ? adicionar(e.currentTarget.value) : setAbrindo(false))}
        />
      ) : (
        <button type="button" className="tag tag-mais" aria-label="Adicionar tag" title="Adicionar tag" onClick={() => setAbrindo(true)}>
          <Icone nome="adicionar" />
        </button>
      )}
      <datalist id={lista}>
        {todas?.filter((t) => !yaml.includes(t.tag)).map((t) => <option key={t.tag} value={t.tag} />)}
      </datalist>
    </span>
  );
}
