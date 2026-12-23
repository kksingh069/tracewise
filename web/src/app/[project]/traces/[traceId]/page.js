import { Suspense } from "react";
import TraceDetailScreen from "@/components/TraceDetailScreen";

export const metadata = { title: "Trace — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TraceDetailScreen />
    </Suspense>
  );
}
