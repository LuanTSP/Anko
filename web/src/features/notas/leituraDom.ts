// Leitura interativa: liga, sobre o HTML que o servidor renderizou, o que funciona sem abrir o
// editor. O que muda o arquivo passa pela sessão de edição (`useEdicao`: corpoAtual/trocarCorpo), que
// grava e trata o conflito; as regras de texto estão em `leitura.ts`. Cada bloco traz `data-linha`
// (a linha de origem no corpo, ver core/render.py). Cliques delegados na raiz: o HTML pode mudar.
import { avisar } from "../../ui/dialogo";
import { alternarTarefa } from "./leitura";

export interface ContextoLeitura {
  /** O texto atual da nota (vazio se ainda não carregou). */
  corpo: () => string;
  /** Troca o texto e grava já. */
  trocar: (corpo: string) => void;
}

const MUDOU = "A nota mudou desde que foi aberta. Espere um instante para ela se atualizar e tente de novo.";

const linhaDe = (el: Element): number | null => {
  const v = el.closest<HTMLElement>("[data-linha]")?.dataset.linha;
  return v === undefined ? null : Number(v);
};

/** Liga a leitura interativa em `raiz` (o .markdown da nota). Devolve a função que desliga. */
export function ligarLeitura(raiz: HTMLElement, ctx: ContextoLeitura): () => void {
  // checkboxes: marcar/desmarcar grava o [x] no .md
  const aoMudar = (e: Event) => {
    const caixa = e.target;
    if (!(caixa instanceof HTMLInputElement) || !caixa.classList.contains("task-list-item-checkbox")) return;
    const linha = linhaDe(caixa);
    const novo = linha === null ? null : alternarTarefa(ctx.corpo(), linha, caixa.checked);
    if (novo === null) {
      caixa.checked = !caixa.checked;
      avisar(MUDOU);
      return;
    }
    ctx.trocar(novo);
  };
  raiz.addEventListener("change", aoMudar);
  return () => raiz.removeEventListener("change", aoMudar);
}
