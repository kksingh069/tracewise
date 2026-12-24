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
  session: {
    cookieName: "tw_session",
    days: 30,
  },
  // Vercel's daily scheduled check sends this secret, so nobody else can trigger it.
  cronSecret: process.env.CRON_SECRET || "",
  webhooks: {
    allowedHosts: ["hooks.slack.com", "discord.com", "discordapp.com"],
    allowHttp: false, // tests switch this on for a local stand-in server
  },
  limits: {
    projectsPerUser: 3,
    activeKeysPerProject: 10,
    membersPerProject: 10,
    alertRulesPerProject: 10,
    tracesPerMonth: 10_000,
    demoTracesMax: 200, // demo button works until a project has this many traces
  },
};
