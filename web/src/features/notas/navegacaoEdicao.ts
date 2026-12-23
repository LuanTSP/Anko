// Navegação no modo de edição: o editor (carregado sob demanda) publica aqui os títulos do texto,
// o atual e como ir até um deles; o painel lê daqui sem importar o CodeMirror.
import { create } from "zustand";
import type { TituloDoTexto } from "./arvore";

interface EstadoNavegacaoEdicao {
  ativo: boolean;
  titulos: TituloDoTexto[];
  atual: string | null;
  ir: (id: string) => void;
}

export const useNavegacaoEdicao = create<EstadoNavegacaoEdicao>(() => ({ ativo: false, titulos: [], atual: null, ir: () => {} }));
