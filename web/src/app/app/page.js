import { Suspense } from "react";
import ProjectsScreen from "@/components/ProjectsScreen";

export const metadata = { title: "Projects — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectsScreen />
    </Suspense>
  );
}
