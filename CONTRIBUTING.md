# Contributing

Contributions are welcome once a license is chosen for the project; until then, please open an issue to discuss changes before investing effort.

## Setup

Follow [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).

## Before opening a pull request

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:integration     # requires the local database
```

All must pass. Do not weaken or delete a test to make a change pass; explain any test change in the pull request.

## Guidelines

- Keep a change to one concern. Avoid unrelated refactors and formatting churn.
- Do not edit an applied migration; add a new numbered migration.
- Respect the architecture boundaries enforced by ESLint and `pnpm test:boundaries`.
- Use fictional data in tests and fixtures. Do not add real provider responses, credentials, tokens or personal data.
- Do not add a dependency without stating why.
- Provider adapters must keep the rights gate and the default-off behavior.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, for example `fix(api): reject repeated authorization headers`. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, `chore`.
