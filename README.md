# Careall web app

Staff workspace and client portal for the Careall recruitment ERP.

```
pnpm install
pnpm dev          # needs the API running on http://127.0.0.1:4000 (see careall-backend)
pnpm build
```

Sign in at `/login`. Staff and client users use the Staff and Client tabs. For local testing, run
`pnpm cli seed-demo` in the backend: it creates one account per role and writes the usernames and the shared password to
`demo-accounts.local.txt` there (git-ignored).

Deploy: Coolify app from this repo using the `Dockerfile` (nginx, single-page fallback, security headers). Set the build
argument `VITE_API_URL` to the API URL, for example `https://api.careallagency.com/api/v1`.

See `CLAUDE.md` for conventions.
