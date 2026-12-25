// Every email Tracewise sends. Each one returns { to, subject, html, text }.
import { config } from "../config.js";
import { layout } from "./mailLayout.js";

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
const first = (name) => String(name || "").trim().split(/\s+/)[0];

// "Chrome on Windows". Only what the person needs to recognise their own device.
export function deviceName(userAgent = "") {
  const has = (r) => r.test(userAgent);
  const browser = has(/Edg/) ? "Edge" : has(/OPR|Opera/) ? "Opera" : has(/SamsungBrowser/) ? "Samsung Internet" : has(/Firefox|FxiOS/) ? "Firefox" : has(/Chrome|CriOS/) ? "Chrome" : has(/Safari/) ? "Safari" : null;
  const system = has(/iPhone|iPad/) ? "iPhone or iPad" : has(/Android/) ? "Android" : has(/Windows/) ? "Windows" : has(/Mac OS/) ? "Mac" : has(/Linux/) ? "Linux" : null;
  return browser && system ? `${browser} on ${system}` : browser || system || "Not known";
}

const make = (to, subject, content) => ({ to, subject, ...layout({ site: config.webUrl, ...content }) });

export const welcome = (p) =>
  make(p.email, "Welcome to Tracewise", {
    preview: "See what your app's AI calls are doing in about five minutes.",
    title: "Welcome to Tracewise",
    picture: { file: "welcome.png", says: true },
    blocks: [
      `${first(p.name) ? `${first(p.name)}, your` : "Your"} account is ready. Tracewise shows you every AI call your app makes: what it cost, how long it took, and why it failed.`,
      {
        steps: [
          ["Create a project", "One project for each app. Then make an API key for it."],
          ["Install the SDK", "npm install tracewise-js. The docs also show how to add it to a Python app."],
          ["Wrap one AI call", "Copy the example from the docs. The first trace shows up a few seconds after the call."],
        ],
      },
    ],
    button: { label: "Create my first project", url: `${config.webUrl}/app` },
    after: ["The SDKs hide email addresses, phone numbers and API keys before anything leaves your app."],
    why: "You get this once, because you just created a Tracewise account.",
  });

export const signedIn = (p, { provider, userAgent, at = new Date() } = {}) =>
  make(p.email, "New sign-in to Tracewise", {
    preview: `${deviceName(userAgent)}, ${when.format(at)}`,
    title: "You signed in",
    picture: { file: "signin.png", says: true },
    blocks: [{ facts: [["Account", p.email], ["When", `${when.format(at)} (India)`], ["Device", deviceName(userAgent)], ["Signed in with", provider]] }, "If this was you, there is nothing to do."],
    after: [`If it wasn't you, change your ${provider} password first. Then check the API keys in your projects, and delete any you don't know.`],
    why: "You get this each time your account signs in, so you notice if somebody else does.",
  });

// `title` is the sentence the Alerts page shows, like "Firing · Too many errors: …".
export function alert({ to, project, title, page }) {
  const [, label, words] = /^([A-Z][\w %]{1,30}) · ([\s\S]*)$/.exec(title) || [null, "Alert", title];
  const [heading, file] = {
    Firing: ["An alert is firing", "firing.png"],
    Resolved: ["Back to normal", "resolved.png"],
    "Budget used up": ["Your monthly budget is used up", "budget-used.png"],
  }[label] || (label.startsWith("Budget") ? ["Your budget is running out", "budget.png"] : ["An alert is firing", "firing.png"]);
  return make(to, `${project}: ${label}. ${words}`.slice(0, 150), {
    preview: words,
    title: heading,
    picture: { file, says: true },
    blocks: [words, { facts: [["Project", project], ["Status", label], ["Checked", `${when.format(new Date())} (India)`]] }],
    button: { label: "Open alerts", url: page },
    why: `You get this because you own ${project}. You can turn alert emails off on its Alerts page.`,
  });
}
