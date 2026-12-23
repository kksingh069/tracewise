import { Suspense } from "react";
import ProjectSettingsScreen from "@/components/ProjectSettingsScreen";

export const metadata = { title: "Project settings — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectSettingsScreen />
    </Suspense>
  );
}
