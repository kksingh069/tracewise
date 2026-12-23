// Entry point.
// - On your computer: `npm run dev` starts a server on PORT (default 4000).
// - On Vercel: Vercel imports the exported app and runs it as one function.
import { createApp } from "./app.js";

const app = createApp();

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 4000;
  app.listen(port, () => {
    console.log(`Tracewise API running on http://localhost:${port}`);
  });
}

export default app;
