# auth

Login por senha (argon2) e cookie de sessão assinado, com limite de 5 tentativas em 15 min por IP.

- `GET /api/sessao` → `{login, dispositivo, dev}` · `POST /api/auth/entrar {senha}` (204, 401, 429) · `POST /api/auth/sair`.
- `/api/auth/*`, `/health` e `/static/` são públicos (`PUBLIC_PREFIXES`); o resto da API dá 401 em JSON sem sessão.
- Instância local (`ANKO_AUTH=false`) só sobe em 127.0.0.1.
