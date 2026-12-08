import fastify, { type FastifyServerOptions } from "fastify";
import fastifyCors from "@fastify/cors";
import { envars } from "./env.ts";
import { databaseInstance, registerDatabase } from "./lib/database.ts";
import { registerAuth } from "./lib/auth.ts";

import { AuthRoute } from "./routes/auth.route.ts";
import { ProfileRoute } from "./routes/profile.route.ts";
// @slot:imports

export async function buildApp(opts: FastifyServerOptions = {}) {
    const app = fastify(opts);

    app.register(fastifyCors, {
        origin: envars.CLIENT_ORIGIN,
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "X-Requested-With",
        ],
        credentials: true,
        maxAge: 86400,
    });

    await registerDatabase(app);
    const pool = databaseInstance(app);
    const auth = registerAuth(app);

    app.decorate("auth", auth);
    app.decorate("database", pool);

    app.decorateRequest("user", null);
    app.decorateRequest("session", null);

    app.register(AuthRoute, { prefix: "/api/auth" });
    app.register(ProfileRoute, { prefix: "/api/profile" });
    // @slot:routes

    app.get("/", (_request, reply) => {
        return reply.code(200).send({ message: "Server is running" });
    });

    return { app };
}
