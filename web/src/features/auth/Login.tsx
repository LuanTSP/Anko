// Tela de login (só no servidor; a instância local não tem login).
import { useEffect } from "react";
import { textoDoErro } from "../../api/cliente";
import { useEntrar } from "./consultas";

export function Login() {
  const entrar = useEntrar();
  useEffect(() => {
    document.title = "Entrar · Anko";
    document.body.className = "tela-login";
    return () => {
      document.body.className = "shell-body";
    };
  }, []);
  return (
    <form
      className="cartao login"
      onSubmit={(e) => {
        e.preventDefault();
        entrar.mutate(String(new FormData(e.currentTarget).get("senha") ?? ""));
      }}
    >
      <h1 className="logo">Anko</h1>
      {entrar.error && (
        <p className="aviso erro" role="alert">
          {textoDoErro(entrar.error)}
        </p>
      )}
      <label>
        Senha
        <input type="password" name="senha" autoComplete="current-password" required autoFocus />
      </label>
      <button className="botao primario pilula" type="submit" disabled={entrar.isPending}>
        Entrar
      </button>
    </form>
  );
}
