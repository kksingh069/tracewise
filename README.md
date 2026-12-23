# Tracewise

**Every AI call, in plain sight.** Tracewise records each AI call your app makes — prompt, response, model, latency, tokens, cost at paid rates, and every fallback between models — so you can find slow calls, catch silent failures and test prompts before users see them.

Built for apps that run on free-tier models (Gemini, Groq, Ollama). Free and open source.

> Status: **Phase 0 — setup.** The web app, API and database are connected. See [docs/ROADMAP.md](docs/ROADMAP.md).

## What's inside

| Folder | What it is | Tech |
|---|---|---|
| `api/` | Backend: receives traces, serves the dashboard's data | Express 5, plain SQL, Neon Postgres |
| `web/` | Frontend: dashboard and landing page | Next.js 16 (JavaScript), Tailwind CSS |
| `docs/` | How it works and why it was built this way | Markdown |

`api/` and `web/` are separate apps with their own `package.json`, deployed as two Vercel projects.

## Run it on your computer

You need **Node.js 20.19 or newer** (`node -v`).

**1. Backend**

```bash
cd api
npm install
copy env.example .env        # on Mac/Linux: cp env.example .env
```

Open `api/.env` and paste your Neon connection string into `DATABASE_URL`. Then:

```bash
npm run migrate              # creates the tables
npm run dev                  # API on http://localhost:4000
```

Check it: open http://localhost:4000/health — you should see `"database":"connected"`.

**2. Frontend** (in a second terminal)

```bash
cd web
npm install
copy env.example .env.local  # on Mac/Linux: cp env.example .env.local
npm run dev                  # web app on http://localhost:3000
```

Open http://localhost:3000 — all three status rows should be green.

## Scripts

| Where | Command | Does |
|---|---|---|
| `api/` | `npm run dev` | Start the API and restart on file changes |
| `api/` | `npm run migrate` | Run new SQL files in `db/migrations/` |
| `api/` | `npm test` | Run the API tests (no database needed) |
| `web/` | `npm run dev` | Start the web app |
| `web/` | `npm run build` | Production build |
| `web/` | `npm run lint` | Check the code |

## Docs

- [Architecture](docs/ARCHITECTURE.md) — the pieces and how a trace flows through them
- [Database](docs/DATABASE.md) — every table and why it exists
- [Decisions](docs/DECISIONS.md) — the choices made and the reasons
- [Roadmap](docs/ROADMAP.md) — phases and what's done
- [Study guide](docs/STUDY_GUIDE.md) — plain-language explanation of everything

## License

MIT
