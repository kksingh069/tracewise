// Sends email from our own Gmail address, with a Gmail "app password".
// Without GMAIL_USER and GMAIL_APP_PASSWORD nothing is sent and the rest works as before.
// What the emails say is in lib/emails.js; how they look is in lib/mailLayout.js.
import nodemailer from "nodemailer";
import { waitUntil } from "@vercel/functions";
import { config } from "../config.js";

let post = null; // tests put a stand-in here

export const mailReady = () => Boolean(post || (config.mail.user && config.mail.password));
export const useMailForTests = (fn) => { post = fn; };

// Throws when Gmail refuses, so the caller can decide what that means.
export async function sendMail({ to, subject, html, text }) {
  if (!mailReady()) throw new Error("Email is not set up");
  const message = { from: { name: "Tracewise", address: config.mail.user || "test@example.com" }, to, subject, text, html };
  if (post) return post(message);
  const gmail = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    auth: { user: config.mail.user, pass: config.mail.password },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000,
  });
  await gmail.sendMail(message);
}

// For emails nobody waits for, such as a welcome. The person's page opens at once, and
// Vercel keeps our server awake until the email is out. A failure is only written down.
export function sendLater(message) {
  if (!mailReady() || !message.to) return;
  waitUntil(sendMail(message).catch((err) => console.error("Email failed:", err.message)));
}
