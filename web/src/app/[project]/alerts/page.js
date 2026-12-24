import { Suspense } from "react";
import AlertsScreen from "@/components/AlertsScreen";

export const metadata = { title: "Alerts — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AlertsScreen />
    </Suspense>
  );
}
