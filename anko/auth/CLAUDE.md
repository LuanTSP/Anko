# auth

Login por senha (argon2) e cookie de sessão assinado, com limite de 5 tentativas em 15 min por IP.

- `GET /api/sessao` → `{login, dispositivo, dev}` · `POST /api/auth/entrar {senha}` (204, 401, 429) · `POST /api/auth/sair`.
- Públicos: `/api/auth/*` (`PUBLIC_PREFIXES`), `/health`, `/assets/*` e as telas do cliente (o HTML não
  tem dados; o app mostra o login). O resto da API dá 401 em JSON; um anexo sem sessão vai para `/login?next=`.
- Instância local (`ANKO_AUTH=false`) só sobe em 127.0.0.1.
