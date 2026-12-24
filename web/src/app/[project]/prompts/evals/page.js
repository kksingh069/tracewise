import { Suspense } from "react";
import EvalsScreen from "@/components/prompts/EvalsScreen";

export const metadata = { title: "Evals — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EvalsScreen />
    </Suspense>
  );
}
