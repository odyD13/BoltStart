import { buildApp } from "./app.ts";
import { envars } from "./env.ts";

const { app } = await buildApp({ logger: true });

app.listen({ port: envars.PORT, host: "0.0.0.0" }, (err, address) => {
    if (err) {
        app.log.error(err);
        process.exit(1);
    }
    console.log(`Server listening at ${address}`);
});
