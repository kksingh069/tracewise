import { Suspense } from "react";
import InvestigatorScreen from "@/components/investigator/InvestigatorScreen";

export const metadata = { title: "Investigator — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <InvestigatorScreen />
    </Suspense>
  );
}
