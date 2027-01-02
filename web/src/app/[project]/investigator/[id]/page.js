import { Suspense } from "react";
import ReportScreen from "@/components/investigator/ReportScreen";

export const metadata = { title: "Report - Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ReportScreen />
    </Suspense>
  );
}
