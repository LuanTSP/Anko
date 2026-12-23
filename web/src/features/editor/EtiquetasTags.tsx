// Campo de tags da nota (nos dois modos): as do cabeçalho (YAML) são etiquetas removíveis (× ao passar
// o mouse, Backspace no campo vazio tira a última); para acrescentar, é só digitar no campo ao lado:
// Enter, Tab, vírgula ou espaço confirmam (sair do campo não), com sugestões das tags existentes (aproximadas, ↑↓).
// As #tags escritas no texto aparecem tracejadas, só para ver.
import { useMemo, useRef, useState } from "react";
import { Icone } from "../../ui/Icone";
import { casaSequencia, normalizar } from "../../ui/fuzzy";
import { useTags } from "../tags/consultas";

export function normalizarTag(t: string): string {
  return t.trim().replace(/^#+/, "").trim().toLowerCase().replace(/\s+/g, "-");
}

const MAX_SUGESTOES = 6;

/** Tags existentes que casam com o digitado: as que começam com ele primeiro, depois as aproximadas. */
export function sugestoes(digitado: string, existentes: string[], ja: string[]): string[] {
  const d = normalizarTag(digitado);
  if (!d) return [];
  const livres = existentes.filter((t) => !ja.includes(t));
  const comeco = livres.filter((t) => normalizar(t).startsWith(normalizar(d)));
  const parecidas = livres.filter((t) => !comeco.includes(t) && casaSequencia(t, d));
  return [...comeco, ...parecidas].slice(0, MAX_SUGESTOES);
}

export function EtiquetasTags({ yaml, doTexto, aoMudar }: { yaml: string[]; doTexto: string[]; aoMudar: (tags: string[]) => void }) {
  const { data: todas } = useTags();
  const [texto, setTexto] = useState("");
  const [sel, setSel] = useState(0);
  const [foco, setFoco] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const so = doTexto.filter((t) => !yaml.includes(t));
  const lista = useMemo(() => sugestoes(texto, (todas ?? []).map((t) => t.tag), yaml), [texto, todas, yaml]);

  const adicionar = (bruto: string) => {
    const novas = bruto.split(/[,\s]+/).map(normalizarTag).filter((t, i, a) => t && !yaml.includes(t) && a.indexOf(t) === i);
    if (novas.length) aoMudar([...yaml, ...novas]);
    setTexto("");
    setSel(0);
  };
  const confirmar = () => adicionar(lista.length && sel >= 0 ? lista[sel] : texto);

  return (
    <div className={"campo-tags" + (foco ? " foco" : "")} onClick={(e) => e.target === e.currentTarget && campo.current?.focus()}>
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
      <span className="tag-entrada">
        <input
          ref={campo}
          className="tag-nova"
          value={texto}
          placeholder={yaml.length || so.length ? "Adicionar…" : "Adicionar tag…"}
          aria-label="Adicionar tag"
          aria-autocomplete="list"
          aria-expanded={foco && lista.length > 0}
          autoComplete="off"
          spellCheck={false}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)} // sair do campo não cria tag (o texto fica até Enter/Tab/vírgula/espaço)
          onChange={(e) => {
            const v = e.currentTarget.value;
            if (/[,\s]$/.test(v) && v.trim()) adicionar(v); // vírgula ou espaço fecham a etiqueta
            else {
              setTexto(v.replace(/^[,\s]+/, ""));
              setSel(0);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || (e.key === "Tab" && texto.trim())) {
              e.preventDefault();
              confirmar();
            } else if (e.key === "ArrowDown" && lista.length) {
              e.preventDefault();
              setSel((s) => (s + 1) % lista.length);
            } else if (e.key === "ArrowUp" && lista.length) {
              e.preventDefault();
              setSel((s) => (s - 1 + lista.length) % lista.length);
            } else if (e.key === "Escape") {
              setTexto("");
              e.currentTarget.blur();
            } else if (e.key === "Backspace" && !texto && yaml.length) {
              aoMudar(yaml.slice(0, -1));
            }
          }}
        />
        {foco && lista.length > 0 && (
          <ul className="tag-sugestoes" role="listbox" aria-label="Tags existentes">
            {lista.map((t, i) => (
              <li key={t} role="option" aria-selected={i === sel}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()} // não tira o foco do campo
                  onMouseEnter={() => setSel(i)}
                  onClick={() => adicionar(t)}
                >
                  <Icone nome="tag" />#{t}
                </button>
              </li>
            ))}
          </ul>
        )}
      </span>
    </div>
  );
}
