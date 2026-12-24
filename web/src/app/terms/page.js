import Link from "next/link";
import { H, LegalPage, List } from "@/components/LegalPage";

export const metadata = {
  title: "Terms — Tracewise",
  description: "The simple rules for using Tracewise.",
};

const CONTACT = "kantkrishna542@gmail.com";

export default function TermsPage() {
  return (
    <LegalPage label="Terms" title="Terms of service" updated="24 December 2026">
      <p>
        Tracewise is a free, open-source project built by one developer. By signing in you agree to these terms. If you don&apos;t agree, please don&apos;t
        use the hosted version. You can always run the code yourself.
      </p>

      <H>Using Tracewise</H>
      <List
        items={[
          "Only send traces from apps you're allowed to send that data from, and follow your company's rules and the law where you are.",
          "Don't send passwords, payment details, health records or other sensitive personal data.",
          "Don't try to break, overload or get around the limits of the service, or get into projects you weren't invited to.",
          "You're responsible for what happens with your API keys. Revoke a key in Settings if it leaks.",
        ]}
      />

      <H>Free plan and limits</H>
      <p>
        The hosted version is free and has limits (listed in the Docs), such as traces per month and Prompt Lab runs per day. They may change, and the
        service may be paused, changed or shut down. Keep your own copy of anything you can&apos;t lose.
      </p>

      <H>No warranty</H>
      <p>
        Tracewise is provided &quot;as is&quot;, without any warranty. Cost figures are estimates from an example price list, and Prompt Lab scores come
        from an AI grader; check anything important yourself. To the extent the law allows, the author isn&apos;t liable for losses from using it.
      </p>

      <H>Your data</H>
      <p>
        Your traces stay yours. How they&apos;re stored and deleted is in the <Link className="text-accent underline-offset-4 hover:underline" href="/privacy">privacy policy</Link>.
        Accounts that break these terms may be removed.
      </p>

      <H>The code</H>
      <p>
        The source code is open on{" "}
        <a className="text-accent underline-offset-4 hover:underline" href="https://github.com/kksingh069/tracewise">GitHub</a> under the MIT license.
      </p>

      <H>Contact</H>
      <p>
        <a className="text-accent underline-offset-4 hover:underline" href={`mailto:${CONTACT}`}>{CONTACT}</a>
      </p>
    </LegalPage>
  );
}
