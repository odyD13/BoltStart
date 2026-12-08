import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));

if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

const port = Number(process.env.PORT ?? 8080);
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
    throw new Error("DATABASE_URL must be set in .env or the process environment");
}

export const envars = {
    PORT: Number.isNaN(port) ? 8080 : port,
    CLIENT_ORIGIN: clientOrigin,
    DATABASE_URL: databaseUrl,
};
