// Diálogo único do app (AdwAlertDialog, <dialog> nativo). Abra com abrirDialogo({...}):
// com campo (nome de pasta, renomear) ou só confirmação; `acao` roda ao confirmar e, se lançar,
// a mensagem aparece dentro do diálogo (que fica aberto).
import "./sobreposicoes.css";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { textoDoErro } from "../api/cliente";

export interface OpcoesDialogo {
  titulo: string;
  texto?: string;
  valor?: string; // com campo; omitido = sem campo
  ok?: string;
  perigo?: boolean;
  soOk?: boolean;
  cancelar?: string; // rótulo do botão de cancelar (padrão: Cancelar)
  aoCancelar?: () => void; // só pelo botão: fechar por fora ou Esc não escolhe nada
  acao?: (valor: string) => Promise<unknown> | unknown;
}

const useDialogoStore = create<{ atual: OpcoesDialogo | null; seq: number }>(() => ({ atual: null, seq: 0 }));

export function abrirDialogo(o: OpcoesDialogo): void {
  useDialogoStore.setState((s) => ({ atual: o, seq: s.seq + 1 }));
}

export function avisar(texto: string): void {
  abrirDialogo({ titulo: "Não foi possível", texto, ok: "OK", soOk: true });
}

export function Dialogo() {
  const { atual, seq } = useDialogoStore();
  const ref = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const comCampo = atual?.valor !== undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d || !atual) return;
    setErro(null);
    setOcupado(false);
    if (campo.current) campo.current.value = atual.valor ?? "";
    if (!d.open) d.showModal();
    if (comCampo && campo.current) {
      campo.current.focus();
      campo.current.select();
    } else okRef.current?.focus();
  }, [seq, atual, comCampo]);

  function fechar() {
    ref.current?.close();
    useDialogoStore.setState({ atual: null });
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!atual) return;
    const valor = comCampo ? (campo.current?.value ?? "").trim() : "";
    if (comCampo && !valor) {
      campo.current?.focus();
      return;
    }
    if (!atual.acao) return fechar();
    setOcupado(true);
    try {
      await atual.acao(valor);
      fechar();
    } catch (err) {
      setErro(textoDoErro(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <dialog
      id="dialogo"
      className="dialogo"
      aria-labelledby="dialogo-titulo"
      ref={ref}
      onClose={() => useDialogoStore.setState({ atual: null })}
      onClick={(e) => {
        if (e.target === ref.current) fechar(); // clique fora do cartão
      }}
    >
      <form method="dialog" className="dialogo-corpo" onSubmit={enviar}>
        <h2 id="dialogo-titulo" className="title-4">
          {atual?.titulo}
        </h2>
        <p id="dialogo-texto" className="dialogo-texto" hidden={!atual?.texto}>
          {atual?.texto}
        </p>
        <input id="dialogo-campo" type="text" autoComplete="off" aria-labelledby="dialogo-titulo" ref={campo} hidden={!comCampo} />
        <p id="dialogo-erro" className="dialogo-erro" role="alert" hidden={!erro}>
          {erro}
        </p>
        <div className="dialogo-botoes">
          <button
            type="button"
            className="botao"
            data-dialogo-cancelar
            hidden={!!atual?.soOk}
            onClick={() => {
              const cancelar = atual?.aoCancelar;
              fechar();
              cancelar?.();
            }}
          >
            {atual?.cancelar ?? "Cancelar"}
          </button>
          <button type="submit" className={"botao " + (atual?.perigo ? "destrutivo" : "primario")} id="dialogo-ok" ref={okRef} disabled={ocupado}>
            {atual?.ok ?? "OK"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
