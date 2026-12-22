// Ícones simbólicos (16×16, traço 1.5, currentColor), no estilo do Adwaita. <Sprite/> vai uma vez
// na página; <Icone nome="nota"/> usa o símbolo. Ícone novo = um <symbol id="i-nome"> aqui.
export function Icone({ nome, className = "" }: { nome: string; className?: string }) {
  return (
    <svg className={"icone" + (className ? " " + className : "")} aria-hidden="true">
      <use href={"#i-" + nome} />
    </svg>
  );
}

const SIMBOLOS = `
<symbol id="i-nota" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M3.75 1.75h5.5l3 3v9.5h-8.5z"/><path d="M9 1.75v3.25h3.25M6 8.25h4M6 11h4"/></g></symbol>
<symbol id="i-grafo" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="3.75" cy="4" r="2"/><circle cx="12.25" cy="5" r="2"/><circle cx="6.5" cy="12.25" r="2"/><path d="M5.75 4.25l4.5.5M4.5 5.9l1.25 4.4M10.9 6.5l-3 4.1"/></g></symbol>
<symbol id="i-cards" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><rect x="1.75" y="4.75" width="8.5" height="9.5" rx="1.5"/><path d="M5 2.75c0-.55.45-1 1-1h7.25c.55 0 1 .45 1 1v8c0 .55-.45 1-1 1H12.5"/></g></symbol>
<symbol id="i-inicio" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M1.75 7.25L8 1.75l6.25 5.5"/><path d="M3.5 6v8.25h3.25V10.5h2.5v3.75h3.25V6"/></g></symbol>
<symbol id="i-sair" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M9.5 1.75h3.25c.55 0 1 .45 1 1v10.5c0 .55-.45 1-1 1H9.5"/><path d="M6.25 4.75L3 8l3.25 3.25M3.25 8h7.5"/></g></symbol>
<symbol id="i-fechar" viewBox="0 0 16 16"><path d="M4.25 4.25l7.5 7.5m0-7.5l-7.5 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></symbol>
<symbol id="i-adicionar" viewBox="0 0 16 16"><path d="M8 2.75v10.5M2.75 8h10.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></symbol>
<symbol id="i-busca" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="6.75" cy="6.75" r="4.5"/><path d="M10.25 10.25l4 4"/></g></symbol>
<symbol id="i-painel-esq" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75"/><path d="M6 2.75v10.5"/></g><path d="M3.5 5h1M3.5 7h1M3.5 9h1" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></symbol>
<symbol id="i-painel-dir" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75"/><path d="M10 2.75v10.5"/></g><path d="M11.5 5h1M11.5 7h1M11.5 9h1" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></symbol>
<symbol id="i-seta" viewBox="0 0 16 16"><path d="M6 3.75L10.25 8 6 12.25" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="i-pasta" viewBox="0 0 16 16"><path d="M1.75 4c0-.7.55-1.25 1.25-1.25h3.25l1.5 1.75h5.25c.7 0 1.25.55 1.25 1.25v6.5c0 .7-.55 1.25-1.25 1.25H3c-.7 0-1.25-.55-1.25-1.25z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="i-atualizar" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.25 8A5.25 5.25 0 1 1 11.7 4.3"/><path d="M12.5 1.75v3h-3"/></g></symbol>
<symbol id="i-vazio" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round" stroke-linecap="round"><rect x="2.5" y="4.5" width="8" height="9" rx="1.25"/><path d="M5.5 2.5c0-.55.45-1 1-1H13c.55 0 1 .45 1 1v7.5c0 .55-.45 1-1 1h-1.5M5 9l1.25 1.25L8.5 7.5"/></g></symbol>
<symbol id="i-pasta-aberta" viewBox="0 0 16 16"><path d="M1.75 13V4c0-.7.55-1.25 1.25-1.25h3.25l1.5 1.75h4.5c.7 0 1.25.55 1.25 1.25V7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M1.9 13.25L3.6 8.2c.15-.45.6-.7 1.05-.7h9.1c.5 0 .85.5.7.95l-1.45 4.15c-.15.4-.55.65-1 .65z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></symbol>
<symbol id="i-pasta-nova" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M7.5 13.25H3c-.7 0-1.25-.55-1.25-1.25V4c0-.7.55-1.25 1.25-1.25h3.25l1.5 1.75h5.25c.7 0 1.25.55 1.25 1.25v2"/><path d="M12 9.5v5M9.5 12h5"/></g></symbol>
<symbol id="i-nota-nova" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M8 14.25H3.75V1.75h5.5l3 3V8"/><path d="M9 1.75v3.25h3.25M12 10v4.5M9.75 12.25h4.5"/></g></symbol>
<symbol id="i-renomear" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M10.5 2.75l2.75 2.75-7.5 7.5H3v-2.75z"/><path d="M9 4.25L11.75 7"/></g></symbol>
<symbol id="i-lixeira" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M2.5 4h11M6.25 4V2.5h3.5V4M4 4l.75 9.25c.05.55.5 1 1.05 1h4.4c.55 0 1-.45 1.05-1L12 4M6.75 7v4.5M9.25 7v4.5"/></g></symbol>
<symbol id="i-nova-aba" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M1.75 13.25V5c0-.7.55-1.25 1.25-1.25h3.5l1.25 1.75h5.25c.7 0 1.25.55 1.25 1.25v5.25c0 .7-.55 1.25-1.25 1.25H3c-.7 0-1.25-.55-1.25-1.25z"/><path d="M8 7.75v3.5M6.25 9.5h3.5"/></g></symbol><symbol id="i-recortar" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><circle cx="4.25" cy="11.75" r="2"/><circle cx="11.75" cy="11.75" r="2"/><path d="M5.6 10.2L11.25 1.75M10.4 10.2L4.75 1.75"/></g></symbol>
<symbol id="i-copiar" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><rect x="5.75" y="5.75" width="8.5" height="8.5" rx="1.5"/><path d="M10.25 3.25v-.5c0-.55-.45-1-1-1h-6.5c-.55 0-1 .45-1 1v6.5c0 .55.45 1 1 1h.5"/></g></symbol>
<symbol id="i-colar" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><rect x="3.25" y="2.75" width="9.5" height="11.5" rx="1.5"/><rect x="5.75" y="1.75" width="4.5" height="2.5" rx=".75"/></g></symbol>
<symbol id="i-negrito" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M4.75 2.75h4a2.6 2.6 0 010 5.25h-4zM4.75 8h4.75a2.63 2.63 0 010 5.25H4.75z"/></g></symbol>
<symbol id="i-titulo" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M3.25 2.75v10.5M12.75 2.75v10.5M3.25 8h9.5"/></g></symbol>
<symbol id="i-lista" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M6.25 4h7M6.25 8h7M6.25 12h7"/><circle cx="2.75" cy="4" r=".6"/><circle cx="2.75" cy="8" r=".6"/><circle cx="2.75" cy="12" r=".6"/></g></symbol>
<symbol id="i-link" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M6.75 9.25a2.75 2.75 0 003.9 0l2-2a2.75 2.75 0 00-3.9-3.9l-.6.6M9.25 6.75a2.75 2.75 0 00-3.9 0l-2 2a2.75 2.75 0 003.9 3.9l.6-.6"/></g></symbol>
<symbol id="i-imagem" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5"/><circle cx="5.5" cy="6.25" r="1.25"/><path d="M1.75 11.5l3.75-3.25 3 2.5 2.25-2 3.5 3"/></g></symbol>
<symbol id="i-formula" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3.25H4.25L8.5 8l-4.25 4.75H12"/></g></symbol>
<symbol id="i-tabela" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5"/><path d="M1.75 6.25h12.5M1.75 9.75h12.5M6 2.75v10.5M10 2.75v10.5"/></g></symbol>
<symbol id="i-codigo" viewBox="0 0 16 16"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M5.5 4.25L1.75 8l3.75 3.75M10.5 4.25L14.25 8l-3.75 3.75"/></g></symbol>
`;

export function Sprite() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="sprite"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: "<defs>" + SIMBOLOS + "</defs>" }}
    />
  );
}
