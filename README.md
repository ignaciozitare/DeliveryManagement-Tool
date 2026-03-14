# WorkSuite Monorepo

Internal work utilities platform.

## Apps

| App | Description | Path |
|---|---|---|
| `@worksuite/api` | Fastify backend (Worklog + HotDesk) | `apps/api` |
| `@worksuite/web` | React frontend | `apps/web` |
| `@worksuite/deploy-planner` | Deploy planning tool (Vercel) | `apps/deploy-planner` |

## Packages

| Package | Description |
|---|---|
| `@worksuite/shared-types` | Shared TypeScript types |

## Quick start

```bash
npm install
npm run dev:api     # API on :3001
npm run dev:web     # Web on :5173
```

## Deploy Planner

See `apps/deploy-planner/README.md` for Vercel deployment instructions.
In Vercel, set **Root Directory** to `apps/deploy-planner`.
