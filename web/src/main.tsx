// Ponto de entrada do cliente web do Anko (React + TypeScript). Ver web/CLAUDE.md.
import "./estilos/tokens.css";
import "./estilos/base.css";
import "./estilos/paginas.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { queryClient } from "./api/consultas";
import { App } from "./app/App";
import { iniciarAbas } from "./app/navegacao";

// Antes de montar: qual aba representa a URL aberta (pode trocar a URL, ex.: reabrir a última aba).
const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
const destino = iniciarAbas(nav?.type ?? "navigate");
if (destino) window.history.replaceState(null, "", destino);

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
