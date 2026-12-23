// Entry point for running on your computer: `npm run dev`.
// (On Vercel, src/app.js's default export is used instead.)
import app from "./app.js";

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 4000;
  app.listen(port, () => {
    console.log(`Tracewise API running on http://localhost:${port}`);
  });
}

export default app;
