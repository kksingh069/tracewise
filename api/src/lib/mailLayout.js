// The one look every Tracewise email shares. A template only says what to write; this turns
// it into HTML and into plain text, so both always say the same thing.
//
// A block is one of:
//   "Some words"                          a paragraph
//   { facts: [["When", "26 Dec"]] }       label and value rows
//   { list: [{ text, note, done }] }      things, each with an optional small note
//   { steps: [["Do this", "Because"]] }   numbered steps
//   { code: "123456" }                    a sign-in code
//   { quote: "…" }                        someone's own words
//
// Mail apps ignore most modern CSS, so this uses tables and inline styles. Everything is
// escaped here: a template can never put a person's text into the HTML by mistake.
const BRAND = {
  name: "Tracewise",
  page: "#ecece8", ink: "#0e0e0c", soft: "#5e5e58", line: "#e2e2dc",
  band: "#0e0e0c", onBand: "#ffffff", button: "#ff6a2b", onButton: "#170800",
  links: [["My projects", "/app"], ["Docs", "/docs"], ["Privacy", "/privacy"], ["Terms", "/terms"]],
};

export const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const e = escapeHtml;
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const table = (inside, style = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${style}">${inside}</table>`;
const LINE = `border-bottom:1px solid ${BRAND.line}`;

function blockHtml(b) {
  if (typeof b === "string") return `<p style="margin:0 0 16px">${e(b)}</p>`;
  if (b.facts) return table(b.facts.map(([k, v]) => `<tr><td style="padding:11px 16px 11px 0;${LINE};color:${BRAND.soft};white-space:nowrap;vertical-align:top">${e(k)}</td><td align="right" style="padding:11px 0;${LINE};font-weight:600;word-break:break-word">${e(v)}</td></tr>`).join(""), `margin:4px 0 24px;border-top:1px solid ${BRAND.line}`);
  if (b.list) return table(b.list.map((x) => `<tr><td style="padding:12px 0;${LINE}"><span style="font-weight:600;${x.done ? `color:${BRAND.soft};text-decoration:line-through` : ""}">${e(x.text)}</span>${x.note ? `<br><span style="font-size:14px;color:${BRAND.soft}">${e(x.note)}</span>` : ""}</td></tr>`).join(""), `margin:4px 0 24px;border-top:1px solid ${BRAND.line}`);
  if (b.steps) return table(b.steps.map(([head, words], i) => `<tr><td width="44" style="padding:4px 0 18px;vertical-align:top"><div style="width:28px;height:28px;border-radius:14px;background:${BRAND.band};color:${BRAND.onBand};font-size:14px;font-weight:700;line-height:28px;text-align:center">${i + 1}</div></td><td style="padding:4px 0 18px;vertical-align:top"><strong>${e(head)}</strong><br><span style="color:${BRAND.soft}">${e(words)}</span></td></tr>`).join(""), "margin:8px 0 6px");
  if (b.code) return `<div style="margin:8px 0 24px;padding:20px 12px;background:${BRAND.page};text-align:center;font-family:Consolas,Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:8px;line-height:1.2">${e(b.code)}</div>`;
  if (b.quote) return `<p style="margin:0 0 20px;padding:4px 0 4px 16px;border-left:3px solid ${BRAND.button}">${e(b.quote)}</p>`;
  throw new Error("Unknown email block");
}

function blockText(b) {
  if (typeof b === "string") return b;
  if (b.facts) return b.facts.map(([k, v]) => `${k}: ${v}`).join("\n");
  if (b.list) return b.list.map((x) => `- ${x.text}${x.done ? " (done)" : ""}${x.note ? ` (${x.note})` : ""}`).join("\n");
  if (b.steps) return b.steps.map(([head, words], i) => `${i + 1}. ${head}\n   ${words}`).join("\n");
  return b.code ?? `"${b.quote}"`;
}

// preview: the grey words an inbox shows after the subject.
// why:     one sentence on why this person got the email.
export function layout({ site, preview, title, blocks, button, after = [], why, unsubscribeUrl }) {
  const links = BRAND.links.map(([label, path]) => [label, `${site}${path}`]);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${e(title)}</title></head>
<body style="margin:0;padding:0;background:${BRAND.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(preview)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>
${table(`<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-collapse:collapse;${FONT};font-size:16px;line-height:1.55;color:${BRAND.ink}">
<tr><td style="padding:20px 36px;background:${BRAND.band}"><a href="${e(site)}" style="color:${BRAND.onBand};text-decoration:none;font-size:20px;font-weight:700"><img src="${e(site)}/email/logo.png" width="36" height="36" alt="" style="display:inline-block;width:36px;height:36px;border:0;vertical-align:middle"><span style="padding-left:12px;vertical-align:middle">${BRAND.name}</span></a></td></tr>
<tr><td style="padding:36px 36px 28px;background:#ffffff">
<h1 style="margin:0 0 18px;font-size:26px;line-height:1.25;font-weight:700;color:${BRAND.ink}">${e(title)}</h1>
${blocks.map(blockHtml).join("\n")}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 26px"><tr><td style="background:${BRAND.button};border-radius:6px"><a href="${e(button.url)}" style="display:inline-block;padding:14px 26px;color:${BRAND.onButton};font-weight:700;text-decoration:none">${e(button.label)}</a></td></tr></table>` : ""}
${after.map(blockHtml).join("\n")}
</td></tr>
<tr><td style="padding:24px 36px 8px;font-size:13px;line-height:1.6;color:${BRAND.soft}">
<p style="margin:0 0 10px">${e(why)}${unsubscribeUrl ? ` <a href="${e(unsubscribeUrl)}" style="color:${BRAND.soft}">Stop these emails</a>` : ""}</p>
<p style="margin:0 0 10px">${links.map(([label, url]) => `<a href="${e(url)}" style="color:${BRAND.soft}">${e(label)}</a>`).join(" &nbsp; ")}</p>
<p style="margin:0">${BRAND.name} is made by Krishna Kant Singh in India. Reply to this email to reach him.</p>
</td></tr></table></td></tr>`)}
</body></html>`;
  const text = [title, ...blocks.map(blockText), button && `${button.label}:\n${button.url}`, ...after.map(blockText), "--", why, unsubscribeUrl && `Stop these emails: ${unsubscribeUrl}`, `${BRAND.name}, ${site}`].filter(Boolean).join("\n\n");
  return { html, text };
}
