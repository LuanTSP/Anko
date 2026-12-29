// HTML de nota ou card renderizado pelo servidor (markdown-it, mesma regra em todo o app) + KaTeX
// no cliente. Os links internos são tratados pelo interceptador global (app/links.ts).
import "katex/dist/katex.min.css";
import "./markdown.css";
import katex from "katex";
import { useLayoutEffect, useRef } from "react";
import { ligarDobras } from "./dobras";

export function renderizarMatematica(raiz: HTMLElement): void {
  raiz.querySelectorAll<HTMLElement>(".math.inline, .math.block").forEach((el) => {
    if (el.dataset.katex) return;
    el.dataset.katex = "1";
    try {
      katex.render(el.textContent ?? "", el, { displayMode: el.classList.contains("block"), throwOnError: false });
    } catch {
      /* mantém o texto original */
    }
  });
}

interface Props {
  html: string;
  className?: string;
  /** Chave para lembrar as seções recolhidas (a nota); sem ela não há dobras (cards). */
  dobras?: string;
  /** Liga comportamentos extras sobre o HTML (a leitura interativa da nota); devolve quem desliga. Deve ser estável. */
  ligar?: (raiz: HTMLElement) => () => void;
}

export function Markdown({ html, className = "", dobras, ligar }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const raiz = ref.current;
    if (!raiz) return;
    renderizarMatematica(raiz);
    // o servidor manda as checkboxes habilitadas; só a leitura da nota (com `ligar`) sabe gravá-las
    if (!ligar) raiz.querySelectorAll<HTMLInputElement>("input.task-list-item-checkbox").forEach((c) => (c.disabled = true));
    const desligar = [dobras ? ligarDobras(raiz, dobras) : null, ligar ? ligar(raiz) : null];
    return () => desligar.forEach((f) => f?.());
  }, [html, dobras, ligar]);
  return <div ref={ref} className={"markdown" + (className ? " " + className : "")} dangerouslySetInnerHTML={{ __html: html }} />;
}
