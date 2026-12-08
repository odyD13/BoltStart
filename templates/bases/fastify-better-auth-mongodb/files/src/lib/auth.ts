import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import type { FastifyInstance } from "fastify";
import { databaseInstance } from "./database.ts";
import { envars } from "../env.ts";
// @slot:auth-imports

export function registerAuth(app: FastifyInstance) {
    const db = databaseInstance(app);

    return betterAuth({
        database: mongodbAdapter(db, { client: db.client }),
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
