// Raiz: consulta a sessão; sem login válido mostra a tela de login, senão o shell.
import { ErroApi } from "../api/cliente";
import { Login } from "../features/auth/Login";
import { useSessao } from "../features/auth/consultas";
import { Shell } from "./layout/Shell";

export function App() {
  const sessao = useSessao();
  if (sessao.error instanceof ErroApi && sessao.error.status === 401) return <Login />;
  if (sessao.error) return <p className="aviso erro">Sem conexão com o servidor. Recarregue a página.</p>;
  if (!sessao.data) return null;
  return <Shell comLogin={sessao.data.login} />;
}
