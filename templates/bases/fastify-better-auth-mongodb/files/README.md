# {{projectName}}

Fastify 5 + Better Auth + MongoDB backend generated with BoltStart.

## Getting Started

1. Copy `.env.example` to `.env` and set your environment variables (`MONGODB_URI`, `BETTER_AUTH_SECRET`, etc.).
2. Start the development server:

```bash
pnpm dev
```

## Endpoints

- `GET /` — Health check
- `GET/POST /api/auth/*` — Better Auth handler
- `GET /api/auth/session` — Current session helper
- `GET /api/profile` — Protected example endpoint (`requireAuth`)
