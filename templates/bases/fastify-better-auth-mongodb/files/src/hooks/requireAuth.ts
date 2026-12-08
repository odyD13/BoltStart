import type { FastifyRequest, FastifyReply } from "fastify";
import { fromNodeHeaders } from "better-auth/node";

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
    const session = await request.server.auth.api.getSession({
        headers: fromNodeHeaders(request.headers),
    });

    if (!session) {
        return reply.status(401).send({ error: "Unauthorized" });
    }

    request.user = session.user;
    request.session = session.session;
}
