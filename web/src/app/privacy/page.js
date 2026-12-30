import { H, LegalPage, List } from "@/components/LegalPage";

export const metadata = {
  title: "Privacy — Tracewise",
  description: "What Tracewise stores, why, and how to delete it.",
};

const CONTACT = "my.kk.works@gmail.com";

export default function PrivacyPage() {
  return (
    <LegalPage label="Privacy" title="Privacy policy" updated="26 December 2026">
      <p>
        Tracewise is an open-source tool for seeing what your app&apos;s AI calls did. This page says, in plain words, what it stores about you and your
        app, and how to get rid of it.
      </p>

      <H>When you sign in</H>
      <p>You sign in with GitHub or Google. From them, Tracewise only asks for your basic profile and keeps:</p>
      <List
        items={[
          "your account id at GitHub or Google, your name, your email address and your profile picture link;",
          "a sign-in session, kept as a cookie in your browser and as a hashed (unreadable) copy on the server, until you sign out or it expires;",
          "when you joined and when you last used the website.",
        ]}
      />
      <p>
        Tracewise does not read your repositories, files, contacts or anything else in those accounts. It never sees your GitHub or Google password.
      </p>

      <p>
        The person who runs Tracewise can see a list of accounts (name, email, sign-in method, when you joined and were last active) and how many projects
        and traces each has, to understand how Tracewise is used. That list never includes your traces, prompts or answers.
      </p>

      <H>What your app sends</H>
      <p>
        When you connect an app, it sends <strong>traces</strong>: which feature called which model, how long it took, tokens, cost, errors, and the
        prompt and answer if you choose to send them. The SDKs mask email addresses, phone numbers and API keys before anything leaves your app.
        You decide what else goes in. Send your users&apos; ids, not their names or emails.
      </p>
      <p>
        Each project keeps traces for 7, 30 or 90 days (set in Settings). Older ones are deleted automatically every night, along with old Prompt Lab and
        eval runs.
      </p>

      <H>The Prompt Lab and evals</H>
      <p>
        Prompts you type into the Prompt Lab or evals are sent to Groq and to Google&apos;s Gemini API to count tokens and produce answers, under those companies&apos; terms. The Investigator&apos;s &quot;Suggest a fix&quot; sends up to 4 of a project&apos;s saved calls, with their prompts, to the same two companies. It is off until the project&apos;s owner allows it, and runs only when a member presses the button.
        Don&apos;t paste secrets or personal data there.
      </p>

      <H>Who else handles the data</H>
      <List
        items={[
          "Vercel runs the website and the API.",
          "Neon stores the database (Postgres).",
          "GitHub and Google handle sign-in.",
          "Groq and Google's Gemini API answer Prompt Lab, eval and suggested-fix requests.",
          "Gmail sends our emails: a welcome, a notice each time your account signs in, and alerts to the project owner (who can turn those off).",
          "Slack or Discord receive alert messages, only if you add a webhook.",
        ]}
      />
      <p>Tracewise does not sell data, show ads, or use analytics or tracking cookies.</p>

      <H>Deleting your data</H>
      <List
        items={[
          "Delete a project in its Settings: its traces, keys, alerts and history are deleted with it.",
          "Remove someone from a team on the Team page.",
          `To delete your whole account, email ${CONTACT} from the address you signed in with.`,
        ]}
      />

      <H>Contact</H>
      <p>
        Questions about this policy: <a className="text-accent underline-offset-4 hover:underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
    </LegalPage>
  );
}
