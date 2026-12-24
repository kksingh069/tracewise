"use client";

// Shows why sign-in failed, when the API sends someone back with ?error=...
import { useSearchParams } from "next/navigation";
import { ErrorNote } from "./brand";

const MESSAGES = {
  github_denied: "Sign-in was cancelled on GitHub.",
  google_denied: "Sign-in was cancelled on Google.",
  login_expired: "That sign-in link expired. Please try again.",
  login_failed: "Sign-in didn't work. Please try again.",
  login_not_configured: "Sign-in isn't set up on this server yet.",
};

export default function SignInNotice() {
  const error = useSearchParams().get("error");
  return <ErrorNote>{error ? MESSAGES[error] || "Something went wrong. Please try again." : null}</ErrorNote>;
}
