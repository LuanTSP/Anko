// Leitura de uma nota: trilha pela categoria, tags, datas e o markdown renderizado pelo servidor.
import { useLocation, useParams } from "react-router";
import { ErroApi } from "../../api/cliente";
import { CentroTopo, Trilha, useTitulo } from "../../app/layout/partes";
import { Icone } from "../../ui/Icone";
import { Markdown } from "../../ui/Markdown";
import { dataHora } from "../../ui/formatos";
import { useNota } from "./consultas";

function NaoEncontrada({ slug }: { slug: string }) {
  useTitulo("Não encontrada");
  return (
    <div className="centro-conteudo" data-modo="nota">
      <CentroTopo trilha={<Trilha atual="Não encontrada" />} />
      <div className="centro-pagina status">
        <Icone nome="busca" className="status-icone" />
        <h1>Nota não encontrada</h1>
        <p>
          Não existe nenhuma nota chamada <strong>{slug}</strong>.
        </p>
        <a className="botao primario pilula" href={"/nova?titulo=" + encodeURIComponent(slug)}>
          Criar “{slug}”
        </a>
      </div>
    </div>
  );
}

export function NotaPagina() {
  const slug = useParams().slug ?? "";
  const { data: nota, error } = useNota(slug);
  const criada = (useLocation().state as { criada?: string } | null)?.criada;
  useTitulo(nota?.titulo ?? (error ? undefined : slug));

  if (error instanceof ErroApi && error.status === 404) return <NaoEncontrada slug={slug} />;
  if (!nota) return <div className="centro-conteudo" data-modo="nota" />;

  const partes = nota.path.split("/");
  if (partes[0] === "notas") partes.shift();
  return (
    <div className="centro-conteudo" data-modo="nota" data-path={nota.path}>
      <CentroTopo trilha={<Trilha partes={partes.slice(0, -1)} atual={nota.slug} />} />
      <article className="nota">
        {criada && (
          <p className="aviso ok">
            Nota criada em <code>{criada}</code>.
          </p>
        )}
        {nota.erro && <p className="aviso erro">{nota.erro}</p>}
        <div className="nota-meta">
          {nota.tags.map((t) => (
            <a key={t} className="tag" data-tag={t} href="#">
              #{t}
            </a>
          ))}
          <span className="sutil">
            {nota.criada ? `criada ${nota.criada} · ` : ""}modificada {dataHora(nota.modificada)}
          </span>
        </div>
        {!nota.tem_titulo && <h1>{nota.titulo}</h1>}
        <Markdown html={nota.html} />
      </article>
    </div>
  );
}
