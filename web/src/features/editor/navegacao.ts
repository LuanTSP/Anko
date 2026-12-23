// Liga o editor ao painel Navegação: títulos tirados do texto a cada mudança, o atual conforme a
// rolagem do centro e "ir até o título" (rola e põe o cursor no fim da linha do título).
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import { indiceAtual, titulosDoTexto, type TituloDoTexto } from "../notas/arvore";
import { useNavegacaoEdicao } from "../notas/navegacaoEdicao";

const MARGEM = 50; // o mesmo scroll-margin-top dos títulos na leitura
const LIMITE = 64;

const mesmos = (a: TituloDoTexto[], b: TituloDoTexto[]) =>
  a.length === b.length && a.every((t, i) => t.texto === b[i].texto && t.nivel === b[i].nivel && t.linha === b[i].linha);

export const navegacaoEditor = ViewPlugin.fromClass(
  class {
    titulos: TituloDoTexto[] = [];
    centro = document.getElementById("centro");
    quadro = 0;

    constructor(readonly view: EditorView) {
      this.lerTitulos();
      useNavegacaoEdicao.setState({ ativo: true, ir: (id) => this.ir(id) });
      this.centro?.addEventListener("scroll", this.pedir, { passive: true });
      this.pedir();
    }

    update(u: ViewUpdate) {
      if (u.docChanged) this.lerTitulos();
      if (u.docChanged || u.geometryChanged || u.viewportChanged) this.pedir();
    }

    destroy() {
      window.cancelAnimationFrame(this.quadro);
      this.centro?.removeEventListener("scroll", this.pedir);
      useNavegacaoEdicao.setState({ ativo: false, titulos: [], atual: null, ir: () => {} });
    }

    lerTitulos() {
      const novos = titulosDoTexto(this.view.state.doc.toString());
      if (mesmos(novos, this.titulos)) return;
      this.titulos = novos;
      useNavegacaoEdicao.setState({ titulos: novos });
    }

    /** Topo da linha do título na tela (px), mesmo fora do trecho que o CodeMirror desenhou. */
    topo(t: TituloDoTexto): number {
      const linha = this.view.state.doc.line(Math.min(t.linha, this.view.state.doc.lines));
      return this.view.lineBlockAt(linha.from).top + this.view.documentTop;
    }

    pedir = () => {
      if (!this.quadro) this.quadro = window.requestAnimationFrame(this.atualizar);
    };

    atualizar = () => {
      this.quadro = 0;
      const c = this.centro;
      if (!c) return;
      const caixa = c.getBoundingClientRect();
      const noFim = c.scrollTop > 0 && c.scrollTop + c.clientHeight >= c.scrollHeight - 2;
      const i = indiceAtual(
        this.titulos.map((t) => this.topo(t)),
        noFim ? caixa.bottom - 24 : caixa.top + LIMITE,
      );
      const atual = i >= 0 ? this.titulos[i].id : null;
      if (useNavegacaoEdicao.getState().atual !== atual) useNavegacaoEdicao.setState({ atual });
    };

    ir(id: string) {
      const t = this.titulos.find((x) => x.id === id);
      const c = this.centro;
      if (!t || !c) return;
      const linha = this.view.state.doc.line(Math.min(t.linha, this.view.state.doc.lines));
      this.view.dispatch({ selection: { anchor: linha.to } });
      this.view.focus();
      // depois do foco (que pode rolar até o cursor), põe o título perto do topo, como na leitura
      window.requestAnimationFrame(() => {
        c.scrollTop += this.topo(t) - c.getBoundingClientRect().top - MARGEM;
      });
    }
  },
);
