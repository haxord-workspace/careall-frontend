# Careall frontend: working notes for Claude and developers

One React app with two areas: the staff workspace (`/staff`) and the client portal (`/portal`).
The API lives in `careall-backend` (read its `CLAUDE.md` and `docs/DECISIONS.md`).
The design comes from `docs/design-reference/Careall-App-Demo.html`. Keep that look: gradient sidebar, rounded cards, colourful buttons.

## Stack
Vite · React 19 · TypeScript · Tailwind v4 (component classes in `src/styles.css`) · React Router · TanStack Query · GSAP (small entrance and count-up animations) · Recharts.

## Commands
```
pnpm dev      # http://localhost:5173, proxies /api to the backend on :4000
pnpm build    # typecheck + production build
```

## Layout
```
src/lib/api.ts          fetch wrapper: token in memory, refresh cookie, CSRF header, uploads, protected file blobs, downloads
src/lib/auth.tsx        session, profile, permission checks (can(module, action))
src/lib/format.ts       money, dates, status colours
src/components/ui.tsx   Card, Kpi, Btn, Pill, Modal, Field, Tabs, Donut, useQ/useM hooks, toasts, useEnter (GSAP)
src/components/layout.tsx  sidebar with sub-sections, top bar, mobile bottom tab bar, navigation config
src/components/files.tsx   SecureImg, SecureVideo, FileDrop, FileButton
src/components/cv.tsx      CV in the client's template (classic, compact, photo)
src/pages/staff/*       dashboard, candidates (+ wizard), processing, clients and agents, invoices, accounting, reports, settings
src/pages/portal/*      client portal
```

## Rules
1. Never store tokens or personal data in localStorage or sessionStorage. The access token is in memory only.
2. Personal files and photos are only shown through `SecureImg` / `SecureVideo` / `openFile` (authenticated fetch). Never link to storage URLs.
3. Hide actions the role cannot do (`useAuth().can`). The API enforces it too.
4. Amounts come as decimal strings; format with `money()` / `amt()`. Never do money arithmetic for posting in the browser.
5. Every button inside a form needs `type="button"` unless it submits.
6. Mobile first: check pages at 375 px. The bottom tab bar is the main navigation on phones.
7. Use generated demo data only (`pnpm cli seed-demo` in the backend). Never use the sample CVs or real candidate data.

## Git
`development` (work) → `main` (staging) → `prod` (production).
