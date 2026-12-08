import type { FastifyPluginAsync } from "fastify";
import { fromNodeHeaders } from "better-auth/node";

export const AuthRoute: FastifyPluginAsync = async (app) => {
    const auth = app.auth;

    app.route({
        method: ["GET", "POST"],
        url: "/*",
        async handler(request, reply) {
            try {
                const url = new URL(request.url, `${request.protocol}://${request.headers.host}`);
                const headers = fromNodeHeaders(request.headers);

                const hasBody =
                    request.method !== "GET" &&
                    request.method !== "HEAD" &&
                    request.body !== undefined;
                const req = new Request(url.toString(), {
                    method: request.method,
                    headers,
                    ...(hasBody
                        ? {
                              body:
                                  typeof request.body === "string"
                                      ? request.body
                                      : JSON.stringify(request.body),
                          }
                        : {}),
                });

                const response = await auth.handler(req);

                reply.status(response.status);
                const setCookies = response.headers.getSetCookie?.() ?? [];
                response.headers.forEach((value, key) => {
                    if (key.toLowerCase() !== "set-cookie") {
                        reply.header(key, value);
                    }
                });
                if (setCookies.length > 0) {
                    reply.header("set-cookie", setCookies);
                }

                const text = await response.text();
                return reply.send(text.length > 0 ? text : null);
            } catch (error) {
                app.log.error(error, "Authentication Error:");
                return reply.status(500).send({
                    error: "Internal authentication error",
                    code: "AUTH_FAILURE",
                });
            }
        },
    });

    app.get("/session", async (request, reply) => {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(request.headers),
        });
        return reply.send(session);
    });
};
