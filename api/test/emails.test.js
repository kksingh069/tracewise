import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { alert, signedIn, welcome } from "../src/lib/emails.js";

const bad = "<img src=x onerror=alert(1)>";
const p = { email: "asha@example.com", name: bad };
const alertFor = (title) => alert({ to: p.email, project: bad, title, page: "https://example.com" });

test("emails: every picture exists, people's words stay words, and there is a text copy", () => {
  const all = [welcome(p), signedIn(p, { provider: "GitHub" }), alertFor("Firing · Too many errors"), alertFor("Resolved · Too many errors"), alertFor("Budget 80% used · $4 of $5"), alertFor("Budget used up · $5 of $5"), alertFor("Something new")];
  for (const m of all) {
    assert.ok(!m.html.includes("<img src=x") && !m.html.includes("undefined"));
    assert.ok(m.text.length > 100);
    for (const [, file] of m.html.matchAll(/\/email\/([\w-]+\.\w+)/g)) assert.ok(existsSync(new URL(`../../web/public/email/${file}`, import.meta.url)), file);
  }
  assert.match(all[3].text, /^Back to normal/);
  assert.match(all[4].text, /^Your budget is running out/);
});
