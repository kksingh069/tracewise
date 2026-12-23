"use client";

// Asks the backend "who is signed in?". If nobody is, sends the person to the home page.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export function useSession() {
  const router = useRouter();
  const [user, setUser] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api("/v1/me")
      .then((body) => !cancelled && setUser(body.user))
      .catch((err) => {
        if (!cancelled && err.status === 401) router.replace("/");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/");
  }

  return { user, signOut };
}
