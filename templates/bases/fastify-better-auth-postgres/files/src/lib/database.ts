import type { FastifyInstance } from "fastify";
import fastifyPostgres from "@fastify/postgres";
import { envars } from "../env.ts";
import type { PostgresPool } from "../types.d.ts";

export async function registerDatabase(app: FastifyInstance) {
    await app.register(fastifyPostgres, {
        connectionString: envars.DATABASE_URL,
    });
}

export function databaseInstance(app: FastifyInstance): PostgresPool {
    const pool = app.pg?.pool;
    if (!pool) {
        throw new Error("Database connection pool is unavailable");
    }

    return pool;
}
