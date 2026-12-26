// The one look every Tracewise email shares. A template only says what to write; this turns
// it into HTML and into plain text, so both always say the same thing.
//
// A block is one of:
//   "Some words"                          a paragraph
//   { facts: [["When", "26 Dec"]] }       label and value rows
//   { list: [{ text, note, done }] }      things, each with an optional small note
//   { steps: [["Do this", "Because"]] }   what to do, one after the other
//   { code: "123456" }                    a sign-in code
//   { quote: "…" }                        someone's own words
//
// picture: a file in web/public/email, 1100 x 240 and shown at 550 x 120. The title below it is
// real text, so it stays sharp on a phone and shows even when pictures are off.
//
// Sizes: 16px words on 24px lines, 16px between paragraphs, 13px for the small print. The font is
// the reader's own (San Francisco, Segoe UI, Roboto), because mail apps can't load ours.
//
// The email is dark by itself, because Gmail never tells an email which theme it is shown in.
// Apps that do tell (Apple Mail, for one) get the light colours when they are in light mode.
//
// Mail apps ignore most modern CSS, so this uses tables and inline styles. Everything is
// escaped here: a template can never put a person's text into the HTML by mistake.
const BRAND = {
  name: "Tracewise",
  page: "#070707", ink: "#f3f3f1", soft: "#a3a39d", line: "#2c2c2c",
  light: { page: "#ecece8", ink: "#0e0e0c", soft: "#5e5e58", line: "#cfcfc8" },
  button: "#ff6a2b", onButton: "#170800", corner: 24,
  links: [["My projects", "/app"], ["Docs", "/docs"], ["Privacy", "/privacy"], ["Terms", "/terms"]],
};

export const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const e = escapeHtml;
const { page, ink, soft, line, button: main, onButton } = BRAND;
const FONT = "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const table = (inside, style = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${style}">${inside}</table>`;
// Gmail turns addresses into links by itself, in a blue that can't be read on a dark page.
// Making the link first keeps our own colour.
const linked = (words) => e(words).replace(/(https?:\/\/[^\s&<>]+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, (found, url) => `<a class="t" href="${url ? found : `mailto:${found}`}" style="color:${ink}">${found}</a>`);
const small = (words) => `<span class="s" style="font-size:14px;line-height:20px;color:${soft}">${e(words)}</span>`;

// Steps look like a trace: each bar starts where the one before it ended.
const SPANS = [["0%", "34%", "#8f8f8a"], ["34%", "40%", "#ff6a2b"], ["74%", "26%", "#ffd23f"]];
const steps = (items) => items.map(([head, words], i) => {
  const [before, width, colour] = SPANS[i % SPANS.length];
  const gap = before === "0%" ? "" : `<td class="l" width="${before}" style="width:${before};border-bottom:1px solid ${line};font-size:0;line-height:0">&nbsp;</td>`;
  return `${table(`<tr>${gap}<td width="${width}" height="6" bgcolor="${colour}" style="width:${width};height:6px;background:${colour};font-size:0;line-height:0">&nbsp;</td><td class="l" style="border-bottom:1px solid ${line};font-size:0;line-height:0">&nbsp;</td></tr>`)}<p style="margin:8px 0 16px;line-height:20px"><b style="font-size:16px;line-height:22px">${e(head)}</b><br>${small(words)}</p>`;
}).join("");
const list = (items) => table(items.map((x) => `<tr><td class="l" style="padding:8px 0;border-bottom:1px solid ${line};line-height:20px"><b style="line-height:22px">${e(x.text)}</b>${x.note ? `<br>${small(x.note)}` : ""}</td></tr>`).join(""), "margin:0 0 20px");

function blockHtml(b, site) {
  if (typeof b === "string") return `<p style="margin:0 0 16px">${linked(b)}</p>`;
  if (b.facts) return table(b.facts.map(([k, v]) => `<tr><td class="s l" width="112" style="width:112px;padding:7px 12px 7px 0;border-bottom:1px solid ${line};color:${soft};vertical-align:top">${e(k)}</td><td class="l" style="padding:7px 0;border-bottom:1px solid ${line};font-family:Consolas,Menlo,monospace;font-size:14px;word-break:break-word">${linked(v)}</td></tr>`).join(""), "margin:0 0 20px;font-size:15px;line-height:22px");
  if (b.list) return list(b.list, site);
  if (b.steps) return steps(b.steps, site);
  if (b.code) return `<p style="margin:0 0 16px;font-family:Consolas,Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:5px;line-height:44px;color:${ink}" class="t">${e(b.code)}</p>`;
  if (b.quote) return `<p style="margin:0 0 16px;font-size:18px;line-height:26px">&#8220;${e(b.quote)}&#8221;</p>`;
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
export function layout({ site, preview, title, picture, blocks, button, after = [], why, unsubscribeUrl }) {
  const links = BRAND.links.map(([label, path]) => [label, `${site}${path}`]);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>${e(title)}</title>
<style>:root{color-scheme:dark light}@media (prefers-color-scheme:light){.p{background:${BRAND.light.page}!important}.t{color:${BRAND.light.ink}!important}.s{color:${BRAND.light.soft}!important}.l{border-color:${BRAND.light.line}!important}}</style></head>
<body class="p" bgcolor="${page}" style="margin:0;padding:0;background:${page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(preview)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>
<table role="presentation" class="p" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${page}" style="border-collapse:collapse;background:${page}"><tr><td align="center">
<table role="presentation" class="t" width="582" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:582px;border-collapse:collapse;font-family:${FONT};font-size:16px;line-height:24px;color:${ink}">
<tr><td style="padding:16px 16px 0"><a href="${e(site)}" style="display:block;color:${ink};text-decoration:none"><img src="${e(site)}/email/${picture}" width="550" alt="${BRAND.name}" style="display:block;width:100%;height:auto;border:0;font-size:20px;line-height:28px;font-weight:700;color:${ink}"></a></td></tr>
<tr><td style="padding:22px 16px 4px">
<h1 class="t" style="margin:0 0 12px;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.02em;color:${ink};word-break:break-word">${e(title)}</h1>
${blocks.map((b) => blockHtml(b, site)).join("\n")}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px"><tr><td bgcolor="${main}" style="background:${main};border-radius:${BRAND.corner}px"><a href="${e(button.url)}" style="display:inline-block;padding:11px 20px;color:${onButton};font-size:15px;line-height:20px;font-weight:700;text-decoration:none">${e(button.label)}</a></td></tr></table>` : ""}
${after.map((b) => blockHtml(b, site)).join("\n")}
</td></tr>
<tr><td style="padding:4px 16px 28px">${table(`<tr><td class="l" width="36" style="width:36px;padding-top:16px;border-top:1px solid ${line};vertical-align:top"><img src="${e(site)}/email/logo.png" width="24" height="24" alt="" style="display:block;border:0"></td><td class="s l" style="padding-top:14px;border-top:1px solid ${line};font-size:13px;line-height:18px;color:${soft}">${e(why)}${unsubscribeUrl ? ` <a class="s" href="${e(unsubscribeUrl)}" style="color:${soft}">Stop these emails</a>` : ""}<br>Made by Krishna Kant Singh in India. Reply to this email to reach him.<br>${links.map(([label, url]) => `<a class="s" href="${e(url)}" style="color:${soft}">${e(label)}</a>`).join(" &nbsp; ")}</td></tr>`)}</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = [title, ...blocks.map(blockText), button && `${button.label}:\n${button.url}`, ...after.map(blockText), "--", why, unsubscribeUrl && `Stop these emails: ${unsubscribeUrl}`, `${BRAND.name}, ${site}`].filter(Boolean).join("\n\n");
  return { html, text };
}
