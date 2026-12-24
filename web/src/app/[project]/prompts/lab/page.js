import { Suspense } from "react";
import LabScreen from "@/components/prompts/LabScreen";

export const metadata = { title: "Prompt Lab — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <LabScreen />
    </Suspense>
  );
}
