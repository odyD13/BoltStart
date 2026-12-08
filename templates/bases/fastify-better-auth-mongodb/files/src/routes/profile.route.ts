import type { FastifyPluginAsync } from "fastify";
import { requireAuth } from "../hooks/requireAuth.ts";

export const ProfileRoute: FastifyPluginAsync = async (app) => {
    app.get("/", { preHandler: requireAuth }, async (request, reply) => {
        if (!request.user || !request.session) {
            return reply.code(401).send({ error: "Unauthorized" });
        }

        return reply.code(200).send({
            user: request.user,
            session: request.session,
        });
    });
};
