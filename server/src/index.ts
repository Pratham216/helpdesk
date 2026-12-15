import { existsSync } from "node:fs";
import path from "node:path";
import { createGeminiSuggester } from "./ai/triage.js";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { connectDb } from "./db/connect.js";

const env = loadEnv();
const isProduction = env.NODE_ENV === "production";

// In production the API also serves the built client from one origin.
const defaultClientDir = path.resolve(import.meta.dirname, "../../client/dist");
const clientDir =
  env.CLIENT_DIST_DIR ?? (isProduction && existsSync(defaultClientDir) ? defaultClientDir : undefined);

const suggester = env.GEMINI_API_KEY
  ? createGeminiSuggester({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || undefined })
  : undefined;

await connectDb(env.MONGODB_URI);

const app = createApp({
  corsOrigin: env.CORS_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  secureCookies: isProduction,
  clientDir,
  suggester,
});

app.listen(env.PORT, () => {
  console.log(
    `Listening on port ${env.PORT}${clientDir ? " (serving client)" : ""}${suggester ? " (AI triage on)" : ""}`,
  );
});
