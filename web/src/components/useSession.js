"use client";

// Asks the backend "who is signed in?". If nobody is, sends the person to the home page.
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";

export function useSession() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api("/v1/me")
      .then((body) => !cancelled && setUser(body.user))
      .catch((err) => {
        // Not signed in: go to the home page, and come back here after signing in.
        if (!cancelled && err.status === 401) router.replace(`/?next=${encodeURIComponent(pathname)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [router, pathname]);

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/");
  }

  return { user, signOut };
}
