// HTML de nota ou card renderizado pelo servidor (markdown-it, mesma regra em todo o app) + KaTeX
// no cliente. Os links internos são tratados pelo interceptador global (app/links.ts).
import "katex/dist/katex.min.css";
import "./markdown.css";
import katex from "katex";
import { useLayoutEffect, useRef } from "react";
import { ligarDobras } from "./dobras";

function renderizarMatematica(raiz: HTMLElement): void {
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

/** `dobras`: chave para lembrar as seções recolhidas (a nota); sem ela não há dobras (cards). */
export function Markdown({ html, className = "", dobras }: { html: string; className?: string; dobras?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    renderizarMatematica(ref.current);
    if (dobras) return ligarDobras(ref.current, dobras);
  }, [html, dobras]);
  return <div ref={ref} className={"markdown" + (className ? " " + className : "")} dangerouslySetInnerHTML={{ __html: html }} />;
}
