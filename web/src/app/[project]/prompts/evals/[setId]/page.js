import { Suspense } from "react";
import EvalScreen from "@/components/prompts/EvalScreen";

export const metadata = { title: "Eval — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <EvalScreen />
    </Suspense>
  );
}
