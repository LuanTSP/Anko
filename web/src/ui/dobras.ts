// Seções recolhíveis no modo leitura: uma seta em cada título recolhe tudo até o próximo título do
// mesmo nível ou acima; itens de lista com sublista também ganham seta. Tudo começa aberto e o que
// foi recolhido fica salvo na sessão do navegador (`anko:dobras:<chave>`). Trabalha sobre o HTML
// que o servidor renderizou, sem mudar a sua estrutura (só acrescenta os botões e classes).

/** Evento que pede para mostrar um elemento escondido numa seção recolhida (o Shell o manda antes de rolar até uma âncora). */
export const REVELAR = "anko:revelar";

const OCULTO = "dobra-oculto";
const FECHADO = "dobra-fechado";

/**
 * Quais filhos ficam visíveis: `niveis[i]` é o nível do título (1–6) ou null para outro bloco;
 * `fechados` tem os índices dos títulos recolhidos. Um título dentro de uma seção recolhida também some.
 */
export function visiveis(niveis: (number | null)[], fechados: Set<number>): boolean[] {
  const pilha: { nivel: number; fechado: boolean }[] = [];
  return niveis.map((nivel, i) => {
    if (nivel !== null) while (pilha.length && pilha[pilha.length - 1].nivel >= nivel) pilha.pop();
    const ve = !pilha.some((p) => p.fechado);
    if (nivel !== null) pilha.push({ nivel, fechado: fechados.has(i) });
    return ve;
  });
}

/** Índices dos títulos que têm conteúdo na sua seção (só esses ganham seta). */
export function comConteudo(niveis: (number | null)[]): Set<number> {
  const r = new Set<number>();
  niveis.forEach((nivel, i) => {
    if (nivel === null) return;
    const prox = niveis[i + 1];
    if (i + 1 < niveis.length && (prox === null || prox! > nivel)) r.add(i);
  });
  return r;
}

const nivelDe = (el: Element) => (/^H[1-6]$/.test(el.tagName) ? Number(el.tagName[1]) : null);

function lerEstado(chave: string): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem("anko:dobras:" + chave) ?? "[]"));
  } catch {
    return new Set();
  }
}
const salvarEstado = (chave: string, fechados: Set<string>) =>
  sessionStorage.setItem("anko:dobras:" + chave, JSON.stringify([...fechados]));

function botao(rotulo: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "dobra";
  b.setAttribute("aria-label", rotulo);
  b.innerHTML = '<svg class="icone" aria-hidden="true"><use href="#i-seta"/></svg>';
  return b;
}

/** Liga as dobras em `raiz` (o .markdown da nota). Devolve a função que desliga. */
export function ligarDobras(raiz: HTMLElement, chave: string): () => void {
  const fechados = lerEstado(chave);
  const filhos = [...raiz.children];
  const niveis = filhos.map(nivelDe);
  const comSecao = comConteudo(niveis);
  // chave de cada título: o id (estável entre edições) ou a posição
  const idDe = (i: number) => "h:" + (filhos[i].id || i);
  const itens = [...raiz.querySelectorAll<HTMLLIElement>("li")].filter((li) => li.querySelector(":scope > ul, :scope > ol"));
  const idItem = (k: number) => "l:" + k;

  const aplicar = () => {
    const fechadosIdx = new Set([...comSecao].filter((i) => fechados.has(idDe(i))));
    visiveis(niveis, fechadosIdx).forEach((ve, i) => filhos[i].classList.toggle(OCULTO, !ve));
    comSecao.forEach((i) => {
      const f = fechadosIdx.has(i);
      filhos[i].classList.toggle(FECHADO, f);
      filhos[i].querySelector(":scope > .dobra")?.setAttribute("aria-expanded", String(!f));
    });
    itens.forEach((li, k) => {
      const f = fechados.has(idItem(k));
      li.classList.toggle(FECHADO, f);
      li.querySelector(":scope > .dobra")?.setAttribute("aria-expanded", String(!f));
    });
  };
  const alternar = (id: string) => {
    if (fechados.has(id)) fechados.delete(id);
    else fechados.add(id);
    salvarEstado(chave, fechados);
    aplicar();
  };

  const criados: HTMLElement[] = [];
  comSecao.forEach((i) => {
    const b = botao("Recolher ou mostrar a seção");
    b.addEventListener("click", (e) => {
      e.preventDefault();
      alternar(idDe(i));
    });
    filhos[i].prepend(b);
    filhos[i].classList.add("dobravel");
    criados.push(b);
  });
  itens.forEach((li, k) => {
    const b = botao("Recolher ou mostrar a sublista");
    b.addEventListener("click", (e) => {
      e.preventDefault();
      alternar(idItem(k));
    });
    li.prepend(b);
    li.classList.add("dobravel");
    criados.push(b);
  });

  // âncora dentro de algo recolhido: abre os títulos e itens que a escondem
  const revelar = (e: Event) => {
    const alvo = e.target as Element;
    let mudou = false;
    const top = filhos.findIndex((f) => f === alvo || f.contains(alvo));
    if (top >= 0) {
      const pilha: number[] = [];
      for (let i = 0; i <= top; i++) {
        const n = niveis[i];
        if (n === null) continue;
        while (pilha.length && niveis[pilha[pilha.length - 1]]! >= n) pilha.pop();
        if (i < top) pilha.push(i);
      }
      for (const i of pilha) if (fechados.delete(idDe(i))) mudou = true;
    }
    itens.forEach((li, k) => {
      if (li !== alvo && li.contains(alvo) && fechados.delete(idItem(k))) mudou = true;
    });
    if (mudou) {
      salvarEstado(chave, fechados);
      aplicar();
    }
  };
  raiz.addEventListener(REVELAR, revelar);
  aplicar();

  return () => {
    raiz.removeEventListener(REVELAR, revelar);
    criados.forEach((b) => b.remove());
    raiz.querySelectorAll(`.${OCULTO}, .${FECHADO}, .dobravel`).forEach((el) => el.classList.remove(OCULTO, FECHADO, "dobravel"));
  };
}
