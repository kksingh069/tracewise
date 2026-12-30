// Builds the Express app. No `listen()` here, so tests and Vercel can use it directly.
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { config } from "./config.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "./routes/auth.js";
import { v1Router } from "./routes/projects.js";
import { ingestRouter } from "./routes/ingest.js";
import { teamsRouter } from "./routes/teams.js";
import { alertsRouter, cronRouter } from "./routes/alerts.js";
import { insightsRouter } from "./routes/insights.js";
import { promptsRouter } from "./routes/prompts.js";
import { investigationsRouter } from "./routes/investigations.js";
import { adminRouter } from "./routes/admin.js";
import { loadUser } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/errors.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());

  // Only the Tracewise web app may call this API from a browser.
  // (The SDK calls from servers, which don't use CORS.)
  app.use(cors({ origin: config.webOrigins, credentials: true }));

  // Traces can carry long prompts, but nothing should be huge.
  app.use(express.json({ limit: "1mb" }));

  // Opening the bare address in a browser shows where to go.
  app.get("/", (_req, res) => {
    res.json({ service: "tracewise-api", message: "Tracewise API is running.", try: ["/health"] });
  });

  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  // SDK traffic (API key). Mounted before the signed-in routes, so it never needs a cookie.
  app.use("/v1/ingest", ingestRouter);
  app.use("/v1", loadUser, adminRouter, v1Router, teamsRouter, alertsRouter, insightsRouter, promptsRouter, investigationsRouter);
  app.use("/cron", cronRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// Vercel looks for src/app.js and runs its default export,
// so we export a ready-made app here as well.
const app = createApp();
export default app;
