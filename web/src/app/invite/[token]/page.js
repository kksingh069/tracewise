import { Suspense } from "react";
import InviteScreen from "@/components/InviteScreen";

export const metadata = { title: "Join a project — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <InviteScreen />
    </Suspense>
  );
}
