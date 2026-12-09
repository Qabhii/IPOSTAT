# Security

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability. Use GitHub's private vulnerability reporting on this repository ("Security" tab, "Report a vulnerability"). If that is unavailable, open an issue asking for a private contact channel without including details.

## Scope and current posture

IPO STAT is a **local development project**. The API refuses `NODE_ENV=production`, so it is not intended to be exposed to a network. The following controls exist today:

- API binds to loopback; database URLs must be loopback.
- Bearer-token service authentication with constant-time comparison; tokens validated for length and alphabet; placeholder tokens refused.
- Strict input validation on every parameter; unknown parameters rejected; request body announcements refused.
- Browser-origin requests refused; no CORS.
- Least-privilege database roles; the API's role can only read views.
- Append-only history and a database-enforced rights gate for stored provider data.
- Secrets never printed: logs and CLI output use fixed messages and error classes; errors are redacted.
- Provider credentials are server-side only and never present in the web bundle.
- Local credentials are generated per machine by `scripts/dev-setup.sh`; env files are git-ignored.

## Known limitations

- A single static service token; no per-user authentication or authorization.
- No rate limiting.
- No verified production deployment, TLS configuration, or secrets-manager integration.

## Handling secrets

Never commit `.env*` files (other than `.env.example`), tokens or provider keys. If you believe a credential was exposed, rotate it at the issuer immediately; removing it from a repository does not make it safe.

## Data

The bundled dataset is fictional. Do not load real personal, identity or banking data into this project.
