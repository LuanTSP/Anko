# Cliente React (`web/`)

React 19 + TypeScript + Vite. Substitui o cliente htmx de `anko/web/` com paridade (fase 3 de
`docs/arquitetura.md`). Fala com o servidor **só pela API JSON** (`/api/*`), mais `/arquivo/*`
para anexos e o SSE `/api/eventos`.

## Comandos (dentro de `web/`)
```bash
npm ci                 # dependências (o scripts/dev.sh sobe o Vite se node_modules existir)
npm run dev            # Vite em :5173, proxy de /api, /arquivo e /health para ANKO_SERVIDOR (:8000)
npm run build          # tsc + build em web/dist (o servidor e a imagem Docker servem este)
npm run gen:api        # web/openapi.json -> src/api/tipos.gen.ts (depois do scripts/openapi.py)
npm run typecheck | lint | test -- --run   # o scripts/check.sh roda os três e o gen:api:check
```

## Estrutura (`src/`)
- `main.tsx` – CSS global, restaura as abas (`iniciarAbas`) e monta o `BrowserRouter`.
- `api/` – `cliente.ts` (openapi-fetch tipado; `dados()` lança `ErroApi`), `consultas.ts`
  (QueryClient: 401 invalida a sessão e mostra o login), `eventos.ts` (SSE: cada evento
  `vault` invalida o cache inteiro; fecha no `pagehide`), `tipos.gen.ts` (gerado, não editar).
- `app/` – `App.tsx` (sessão → login ou shell), `layout/Shell.tsx` (painéis, gavetas, rolagem,
  título), `rotas.tsx` (o que vai no centro e na direita para cada URL), `Atividades.tsx`.
  - `abas/modelo.ts` – regras puras das abas (testadas); `abas/store.ts` – zustand, salvo em
    `localStorage` `anko:abas`; `abas/BarraAbas.tsx`.
  - `navegacao.ts` – **toda navegação passa por aqui** (`navegar`, `abrirNovaAba`,
    `abrirNaAtividade`, `renomearUrl`, `fecharUrls`…); `links.ts` – interceptador global de
    cliques: qualquer `<a href="/...">` ganha a semântica de abas (meio/Ctrl = nova aba;
    `data-abrir-atividade="cards"` abre na aba da atividade). Não use `<Link>` do router.
- `ui/` – `Icone` (sprite copiado do `_icones.html`), `abrirDialogo`/`avisar`, `abrirMenu`,
  `useRolagem` (barras flutuantes), `Markdown` (HTML do servidor + KaTeX), `useCampo`/`useAtrasado`.
- `features/<feature>/` – `consultas.ts` (useQuery/useMutation), componentes e o CSS da tela:
  explorador, notas (leitura, tópicos, nova), inicio, grafo, cards, tags, auth.
- `estilos/` – `tokens.css` (o `:root` do app antigo), `base.css`, `paginas.css`, `fontes/`.

## Receita: tela nova
1. Rota e esquema no servidor (receita em `docs/arquitetura.md`), `scripts/openapi.py`, `npm run gen:api`.
2. `features/<x>/consultas.ts` com a chave da consulta; mutações invalidam o que mudam (o SSE
   cobre mudanças no vault feitas por fora).
3. Componente em `features/<x>/`, registrado em `app/rotas.tsx` (centro e, se houver, direita);
   o modo/atividade da URL fica em `app/abas/modelo.ts` (`modoDe`, `atividadeDe`).
4. Título da aba com `useTitulo`; estados de filtro **na URL** (`useSearchParams`), não em estado local.
5. Roteiro em `scripts/e2e/` e regra pura com teste vitest ao lado (`*.test.ts`).

## Regras
- **Mesmos ids e classes do cliente antigo** (`#centro`, `#direita`, `#explorador`,
  `.arvore-item[data-slug]`, `#dialogo`…): os roteiros de `scripts/e2e/` testam os dois clientes.
  Mudou um seletor? Ajuste o roteiro e confira com `ANKO_LEGADO=1` se ainda vale para o antigo.
- CSS só por tokens (seção Visual de `anko/web/CLAUDE.md`); cada tela importa o seu CSS.
- CSP estrita (`script-src 'self'`): nada de `eval`, nada de script inline no `index.html`.
- Links internos são `<a href>` comuns (o interceptador cuida); botões que navegam chamam `navegacao.ts`.
- URLs de nota: `urlNota(slug)` (percent-encoded). Âncoras acentuadas: o Shell rola por conta própria.
- Mexeu no visual? `node scripts/e2e/fotos.mjs` e compare com os prints do antigo (`ANKO_LEGADO=1`).
