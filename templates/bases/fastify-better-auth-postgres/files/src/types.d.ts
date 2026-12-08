import type { Pool } from "pg";
import type { registerAuth } from "./lib/auth.ts";

export type Auth = ReturnType<typeof registerAuth>;
export type AuthSessionResponse = NonNullable<
    Awaited<ReturnType<Auth["api"]["getSession"]>>
>;
export type AuthUser = AuthSessionResponse["user"];
export type AuthSession = AuthSessionResponse["session"];

export type PostgresPool = Pool;

declare module "fastify" {
    interface FastifyInstance {
        auth: Auth;
        database: PostgresPool;
    }

    interface FastifyRequest {
        user: AuthUser | null;
        session: AuthSession | null;
    }
}
