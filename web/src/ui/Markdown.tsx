// HTML de nota ou card renderizado pelo servidor (markdown-it, mesma regra em todo o app) + KaTeX
// no cliente. Os links internos são tratados pelo interceptador global (app/links.ts).
import "katex/dist/katex.min.css";
import "./markdown.css";
import katex from "katex";
import { useLayoutEffect, useRef } from "react";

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

export function Markdown({ html, className = "" }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) renderizarMatematica(ref.current);
  }, [html]);
  return <div ref={ref} className={"markdown" + (className ? " " + className : "")} dangerouslySetInnerHTML={{ __html: html }} />;
}
