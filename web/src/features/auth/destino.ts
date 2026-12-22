// Para onde ir depois de entrar: o servidor manda para /login?next=<caminho> quem abre um anexo
// sem sessão. Só caminhos deste site ("//x" e "/\x" levariam a outro domínio).
export function destinoDoLogin(busca: string): string {
  const prox = new URLSearchParams(busca).get("next") ?? "";
  return /^\/(?![/\\])/.test(prox) ? prox : "/";
}
