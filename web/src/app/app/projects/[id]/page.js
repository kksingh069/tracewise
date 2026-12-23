import { Suspense } from "react";
import ProjectSettingsScreen from "@/components/ProjectSettingsScreen";

export const metadata = { title: "Project settings — Tracewise" };

// The project id comes from the address (/app/projects/12). It is only known
// when someone opens the page, so the screen sits inside a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectSettingsScreen />
    </Suspense>
  );
}
