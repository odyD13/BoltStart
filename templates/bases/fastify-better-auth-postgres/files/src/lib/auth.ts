import { betterAuth } from "better-auth";
import type { FastifyInstance } from "fastify";
import { databaseInstance } from "./database.ts";
import { envars } from "../env.ts";
// @slot:auth-imports

export function registerAuth(app: FastifyInstance) {
    const pool = databaseInstance(app);

    return betterAuth({
        database: pool,
        emailAndPassword: {
            enabled: true,
        },
        plugins: [
            // @slot:auth-plugins
        ],
        trustedOrigins: [
            envars.CLIENT_ORIGIN,
            // @slot:auth-trusted-origins
        ],
    });
}
