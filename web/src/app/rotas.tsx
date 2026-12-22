// Telas do app: cada URL tem um conteúdo no centro e um no painel direito.
// Tela nova = uma linha em cada tabela (e o modo dela em abas/modelo.ts, se for outro).
import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router";
import { destinoDoLogin } from "../features/auth/destino";
import { ListaCards } from "../features/cards/ListaCards";
import { PainelCards } from "../features/cards/PainelCards";
import { Revisar } from "../features/cards/Revisar";
import { GrafoPagina } from "../features/grafo/GrafoPagina";
import { PainelGrafo } from "../features/grafo/PainelGrafo";
import { Inicio } from "../features/inicio/Inicio";
import { NotaPagina } from "../features/notas/NotaPagina";
import { NovaNota } from "../features/notas/NovaNota";
import { PainelVazio, Topicos } from "../features/notas/Topicos";
import { TagsPagina } from "../features/tags/TagsPagina";

export function Centro() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/nota/:slug" element={<NotaPagina />} />
      <Route path="/nova" element={<NovaNota />} />
      <Route path="/grafo" element={<GrafoPagina />} />
      <Route path="/cards" element={<Revisar />} />
      <Route path="/cards/todos" element={<ListaCards />} />
      <Route path="/tags" element={<TagsPagina />} />
      <Route path="/revisar" element={<Navigate to="/cards" replace />} />
      <Route path="/login" element={<DepoisDoLogin />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/** Já com sessão em /login: segue para o `next` (pode ser um anexo, fora do app: carga completa). */
function DepoisDoLogin() {
  useEffect(() => location.replace(destinoDoLogin(location.search)), []);
  return null;
}

export function Direita() {
  return (
    <Routes>
      <Route path="/nota/:slug" element={<Topicos />} />
      <Route path="/grafo" element={<PainelGrafo />} />
      <Route path="/cards/*" element={<PainelCards />} />
      <Route path="*" element={<PainelVazio />} />
    </Routes>
  );
}
