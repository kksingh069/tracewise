// All settings read from environment variables, in one place.

const isProduction = Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production";

// The website's address. Login redirects and the OAuth callback use it.
const webUrl = (process.env.WEB_URL || "http://localhost:3000").replace(/\/$/, "");

// Websites allowed to call the API from a browser (CORS) and to make changes (CSRF check).
const webOrigins = (process.env.WEB_ORIGIN || webUrl)
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const config = {
  isProduction,
  webUrl,
  webOrigins,
  github: {
    clientId: process.env.GITHUB_CLIENT_ID || "",
    clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
    // GitHub sends people back here after they approve. It goes through the
    // website's /api forwarding, so the login cookie is set on the website's address.
    callbackUrl: `${webUrl}/api/auth/github/callback`,
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    callbackUrl: `${webUrl}/api/auth/google/callback`,
    // Google's addresses (tests point these at a local stand-in).
    endpoints: {
      authorize: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
    },
  },
  // LOCAL ONLY: sign in as this GitHub username without contacting GitHub.
  // For laptops whose network blocks Node from reaching github.com.
  // Ignored on Vercel / in production, whatever the variable says.
  devLoginAs: isProduction ? "" : (process.env.DEV_LOGIN_AS || "").trim(),
  // Who may open the admin page (/app/admin): Tracewise user ids, comma-separated.
  // Ids, not usernames or emails, because nobody can choose or copy someone's id.
  // Your id is shown on the admin page's "not allowed" message and in /v1/me.
  adminUserIds: (process.env.ADMIN_USER_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s)),
  session: {
    cookieName: "tw_session",
    days: 30,
  },
  // Vercel's daily scheduled check sends this secret, so nobody else can trigger it.
  cronSecret: process.env.CRON_SECRET || "",
  // Prompt Lab and evals call Groq and Google's Gemini with THIS server's keys.
  // Shortening prompts and scoring answers tries Groq first, then Gemini.
  // With neither key the Lab pages show "not set up" and nothing is called.
  lab: {
    groq: {
      apiKey: (process.env.GROQ_API_KEY || "").trim(),
      model: (process.env.GROQ_MODEL || "openai/gpt-oss-120b").trim(),
      endpoint: "https://api.groq.com/openai/v1", // tests point this at a stand-in
    },
    apiKey: (process.env.GEMINI_API_KEY || "").trim(),
    // Gemini models, cheapest first, strongest last. Change with LAB_MODELS="a,b,c".
    models: (process.env.LAB_MODELS || "gemini-3.5-flash-lite,gemini-3.7-flash,gemini-3.8-flash")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    // Rewrites prompts and judges answers. Default: Groq, then the strongest Gemini model.
    helperModel: (process.env.LAB_HELPER_MODEL || "").trim(),
    endpoint: "https://generativelanguage.googleapis.com/v1beta", // tests point this at a stand-in
    timeoutMs: 40_000,
  },
  // Email goes out from this Gmail address. The app password is made in the Google Account
  // (Security → App passwords); Google shows it with spaces, which don't matter.
  mail: {
    user: (process.env.GMAIL_USER || "").trim(),
    password: (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, ""),
  },
  webhooks: {
    allowedHosts: ["hooks.slack.com", "discord.com", "discordapp.com"],
    allowHttp: false, // tests switch this on for a local stand-in server
  },
  limits: {
    projectsPerUser: 3,
    activeKeysPerProject: 10,
    membersPerProject: 10,
    waitingRequestsPerProject: 20, // so a leaked link can't flood the owner's inbox
    alertRulesPerProject: 10,
    tracesPerMonth: 10_000,
    labRunsPerDay: 20, // per project; each run is a few model calls on the shared key
    evalSetsPerProject: 10,
    evalRunsPerDay: 10,
    evalCases: 4, // test inputs per eval
    evalVariants: 2, // prompt versions per eval (v1 vs v2)
    evalChecks: 6,
    investigationsPerDay: 30, // started by people; alerts start their own
    fixesPerDay: 3, // per project; each is about 13 model calls on the shared free keys
    fixTries: 2, // per report, if the first try failed
  },
};
