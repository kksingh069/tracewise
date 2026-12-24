import { Suspense } from "react";
import VersionsScreen from "@/components/prompts/VersionsScreen";

export const metadata = { title: "Prompt versions — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <VersionsScreen />
    </Suspense>
  );
}
