import { Suspense } from "react";
import OverviewScreen from "@/components/OverviewScreen";

export const metadata = { title: "Overview — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OverviewScreen />
    </Suspense>
  );
}
