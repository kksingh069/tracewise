import { Suspense } from "react";
import TracesScreen from "@/components/TracesScreen";

export const metadata = { title: "Traces — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TracesScreen />
    </Suspense>
  );
}
