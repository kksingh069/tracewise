// Sends email from our own Gmail address, with a Gmail "app password".
// Without GMAIL_USER and GMAIL_APP_PASSWORD nothing is sent and the rest works as before.
import nodemailer from "nodemailer";
import { config } from "../config.js";

const APP = "Tracewise";
let post = null; // tests put a stand-in here

export const mailReady = () => Boolean(post || (config.mail.user && config.mail.password));
export const useMailForTests = (fn) => { post = fn; };

const safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// `lines` are plain paragraphs. The same words go out as text and as HTML, so
// every mail app shows them. Throws when Gmail refuses.
export async function sendMail({ to, subject, lines, button }) {
  if (!mailReady()) throw new Error("Email is not set up");
  const text = [...lines, ...(button ? [`${button.label}: ${button.url}`] : []), "", APP].join("\n\n");
  const p = (s) => `<p style="margin:0 0 16px">${safe(s)}</p>`;
  const html = `<div style="max-width:520px;font:16px/1.55 Arial,sans-serif;color:#1c1712">${lines.map(p).join("")}${
    button ? `<p style="margin:24px 0"><a href="${safe(button.url)}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#1c1712;color:#ffffff;font-weight:700;text-decoration:none">${safe(button.label)}</a></p>` : ""
  }<p style="margin:28px 0 0;color:#6f665c">${APP}</p></div>`;
  const message = { from: { name: APP, address: config.mail.user || "test@example.com" }, to, subject, text, html };
  if (post) return post(message);
  const gmail = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user: config.mail.user, pass: config.mail.password },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
  });
  await gmail.sendMail(message);
}
