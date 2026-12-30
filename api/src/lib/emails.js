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
    picture: "top-welcome.png",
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
    picture: "top-signin.png",
    blocks: [{ facts: [["Account", p.email], ["When", `${when.format(at)} (India)`], ["Device", deviceName(userAgent)], ["Signed in with", provider]] }, "If this was you, there is nothing to do."],
    after: [`If it wasn't you, change your ${provider} password first. Then check the API keys in your projects, and delete any you don't know.`],
    why: "You get this each time your account signs in, so you notice if somebody else does.",
  });

// `title` is the sentence the Alerts page shows, like "Firing · Too many errors: …".
// `cause` is the Investigator's answer, when it has one; `page` is then its report.
export function alert({ to, project, title, page, cause = null }) {
  const [, label, words] = /^([A-Z][\w %]{1,30}) · ([\s\S]*)$/.exec(title) || [null, "Alert", title];
  const [heading, picture] = {
    Firing: ["An alert is firing", "top-firing.png"],
    Resolved: ["Back to normal", "top-resolved.png"],
    "Budget used up": ["Your monthly budget is used up", "top-budget-used.png"],
  }[label] || (label.startsWith("Budget") ? ["Your budget is running out", "top-budget.png"] : ["An alert is firing", "top-firing.png"]);
  return make(to, `${project}: ${label}. ${words}`.slice(0, 150), {
    preview: words,
    title: heading,
    picture,
    blocks: [words, { facts: [["Project", project], ["Status", label], ...(cause ? [["Likely reason", cause.replace(/^Likely reason: /, "")]] : []), ["Checked", `${when.format(new Date())} (India)`]] }],
    button: { label: cause ? "See what broke" : "Open alerts", url: page },
    why: `You get this because you own ${project}. You can turn alert emails off on its Alerts page.`,
  });
}

export const joinRequest = ({ to, project, person, role, page }) =>
  make(to, `${person.name || person.login} wants to join ${project}`.slice(0, 150), {
    preview: "They can't see anything until you approve.",
    title: "Someone asks to join",
    picture: "top-signin.png",
    blocks: [
      `Someone opened your invite link and asks to join ${project}. They can't see anything in it until you approve.`,
      { facts: [["Name", person.name || person.login], ["Username", `@${person.login}`], ["Email", person.email || "Not shared"], ["Would join as", role]] },
    ],
    button: { label: "Approve or decline", url: page },
    after: ["Don't know this person? Decline, and cancel the invite link on the same page."],
    why: `You get this because you own ${project}.`,
  });

export const joinApproved = ({ person, project, role, page }) =>
  make(person.email, `You can open ${project} now`.slice(0, 150), {
    preview: `The owner approved you as a ${role}.`,
    title: "You're in",
    picture: "top-welcome.png",
    blocks: [`The owner of ${project} approved your request. You joined as a ${role}.`],
    button: { label: "Open the project", url: page },
    why: "You get this once, because you asked to join this project.",
  });
