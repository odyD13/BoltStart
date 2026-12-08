import type { FastifyInstance } from "fastify";
import fastifyMongo from "@fastify/mongodb";
import { envars } from "../env.ts";
import type { MongoDb } from "../types.d.ts";

export async function registerDatabase(app: FastifyInstance) {
    await app.register(fastifyMongo, {
        url: envars.MONGO_URL,
        database: envars.MONGO_DBNAME,
    });
}

export function databaseInstance(app: FastifyInstance): MongoDb {
    const db = app.mongo.db;
    if (!db) {
        throw new Error("Database connection is unavailable");
    }

    return db;
}
