# {{projectName}}

Fastify 5 + Better Auth + PostgreSQL (`@fastify/postgres`) backend generated with BoltStart.

## Getting Started

1. Copy `.env.example` to `.env` and set your environment variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, etc.).
2. Ensure Better Auth's PostgreSQL tables (`user`, `session`, `account`, `verification`) are created in your database (see Better Auth's PostgreSQL docs or run `@better-auth/cli migrate` against a standalone `auth` export).
3. Start the development server:

```bash
pnpm dev
```

## Endpoints

- `GET /` — Health check
- `GET/POST /api/auth/*` — Better Auth handler
- `GET /api/auth/session` — Current session helper
- `GET /api/profile` — Protected example endpoint (`requireAuth`)
