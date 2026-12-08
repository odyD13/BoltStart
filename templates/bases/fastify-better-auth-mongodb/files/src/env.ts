import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../.env", import.meta.url));

if (existsSync(envFile)) {
    process.loadEnvFile(envFile);
}

const port = Number(process.env.PORT ?? 8080);
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const databaseName = process.env.MONGODB_DBNAME || "{{projectName}}";
const mongoURL = process.env.MONGODB_URI;

if (!mongoURL) {
    throw new Error("MONGODB_URI must be set in .env or the process environment");
}

export const envars = {
    PORT: Number.isNaN(port) ? 8080 : port,
    CLIENT_ORIGIN: clientOrigin,
    MONGO_DBNAME: databaseName,
    MONGO_URL: mongoURL,
};
