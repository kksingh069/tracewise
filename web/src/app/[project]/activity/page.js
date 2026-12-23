import { Suspense } from "react";
import ActivityScreen from "@/components/ActivityScreen";

export const metadata = { title: "Activity — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ActivityScreen />
    </Suspense>
  );
}
