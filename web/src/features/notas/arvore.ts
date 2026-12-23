// Árvore da navegação: os títulos #, ## e ### da nota, aninhados pelo nível.

export interface Topico {
  id: string;
  texto: string;
  nivel: number;
}
export interface No extends Topico {
  filhos: No[];
}

export const NIVEL_MAXIMO = 3;

/** Aninha os títulos pelo nível (um ### logo depois de um # fica sob o #); ignora #### e abaixo. */
export function arvore(topicos: Topico[]): No[] {
  const raiz: No[] = [];
  const pilha: No[] = [];
  for (const t of topicos) {
    if (t.nivel > NIVEL_MAXIMO) continue;
    const no: No = { ...t, filhos: [] };
    while (pilha.length && pilha[pilha.length - 1].nivel >= t.nivel) pilha.pop();
    (pilha.length ? pilha[pilha.length - 1].filhos : raiz).push(no);
    pilha.push(no);
  }
  return raiz;
}
