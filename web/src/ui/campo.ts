// Campo de busca não controlado: escuta os eventos nativos "input" e "search" (inclusive os
// disparados por scripts de teste) e acompanha mudanças externas do valor (ex.: clicar numa tag).
import { useEffect, useRef, useState } from "react";

export function useCampo(valor: string, aoMudar: (v: string) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const cb = useRef(aoMudar);
  useEffect(() => {
    cb.current = aoMudar;
  });
  useEffect(() => {
    const el = ref.current;
    if (el && el.value !== valor) el.value = valor;
  }, [valor]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => cb.current(el.value);
    el.addEventListener("input", f);
    el.addEventListener("search", f);
    return () => {
      el.removeEventListener("input", f);
      el.removeEventListener("search", f);
    };
  }, []);
  return ref;
}

/** Valor atrasado (ex.: busca só depois de parar de digitar). */
export function useAtrasado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = window.setTimeout(() => setV(valor), ms);
    return () => window.clearTimeout(t);
  }, [valor, ms, setV]);
  return v;
}

