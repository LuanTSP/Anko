// Eventos do servidor (SSE em /api/eventos): quando o vault muda (nota criada, editada, movida,
// pasta nova, inclusive pelo Syncthing), todas as consultas são invalidadas e recarregadas.
// A conexão fecha quando a página sai (pagehide): páginas no cache de voltar/avançar com o SSE
// aberto esgotariam as 6 conexões por servidor do navegador e travariam a navegação.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { CHAVE_SESSAO } from "./consultas";

export function useEventos(ativo: boolean): void {
  const qc = useQueryClient();
  useEffect(() => {
    if (!ativo || typeof EventSource === "undefined") return;
    let ultima: string | null = null;
    let fonte: EventSource | null = null;
    const invalidar = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== CHAVE_SESSAO[0] });
    const abrir = () => {
      fonte?.close();
      fonte = new EventSource("/api/eventos");
      fonte.addEventListener("vault", (e) => {
        const versao = (JSON.parse((e as MessageEvent).data) as { versao: string }).versao;
        if (ultima !== null && versao !== ultima) void invalidar();
        ultima = versao;
      });
    };
    const fechar = () => {
      fonte?.close();
      fonte = null;
    };
    const voltou = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      abrir();
      void invalidar(); // pode ter mudado enquanto a página estava guardada
    };
    abrir();
    window.addEventListener("pagehide", fechar);
    window.addEventListener("pageshow", voltou);
    return () => {
      window.removeEventListener("pagehide", fechar);
      window.removeEventListener("pageshow", voltou);
      fechar();
    };
  }, [ativo, qc]);
}
