// Busca do grafo (vem da URL ?q=).

/** A busca usa a sintaxe do app: #tag e @categoria vão ao servidor (filtram); o texto destaca. */
export function partesDaBusca(busca: string): { filtro: string; texto: string } {
  const f: string[] = [];
  const t: string[] = [];
  for (const w of busca.split(/\s+/)) {
    if (!w) continue;
    if ((w[0] === "#" || w[0] === "@") && w.length > 1) f.push(w);
    else t.push(w);
  }
  return { filtro: f.join(" "), texto: t.join(" ") };
}
