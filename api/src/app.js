// Builds the Express app. No `listen()` here, so tests and Vercel can use it directly.
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { healthRouter } from "./routes/health.js";
import { notFound, errorHandler } from "./middleware/errors.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());

  // Only the Tracewise web app may call this API from a browser.
  // (The SDK calls from servers, which don't use CORS.)
  const allowed = (process.env.WEB_ORIGIN || "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(cors({ origin: allowed, credentials: true }));

  // Traces can carry long prompts, but nothing should be huge.
  app.use(express.json({ limit: "1mb" }));

  // Opening the bare address in a browser shows where to go.
  app.get("/", (_req, res) => {
    res.json({ service: "tracewise-api", message: "Tracewise API is running.", try: ["/health"] });
  });

  app.use("/health", healthRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// Vercel looks for src/app.js and runs its default export,
// so we export a ready-made app here as well.
const app = createApp();
export default app;
