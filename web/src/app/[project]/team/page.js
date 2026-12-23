import { Suspense } from "react";
import TeamScreen from "@/components/TeamScreen";

export const metadata = { title: "Team — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TeamScreen />
    </Suspense>
  );
}
