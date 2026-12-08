import type { FastifyMongoObject } from "@fastify/mongodb";
import type { registerAuth } from "./lib/auth.ts";

export type Auth = ReturnType<typeof registerAuth>;
export type AuthSessionResponse = NonNullable<
    Awaited<ReturnType<Auth["api"]["getSession"]>>
>;
export type AuthUser = AuthSessionResponse["user"];
export type AuthSession = AuthSessionResponse["session"];

export type MongoDb = NonNullable<FastifyMongoObject["db"]>;
export type MongoCollection = ReturnType<MongoDb["collection"]>;

export interface AppDatabase {
    users: MongoCollection;
}

declare module "fastify" {
    interface FastifyInstance {
        auth: Auth;
        database: AppDatabase;
    }

    interface FastifyRequest {
        user: AuthUser | null;
        session: AuthSession | null;
    }
}
