import { Suspense } from "react";
import ProjectShell from "@/components/ProjectShell";

// Every page under /<project-slug> (e.g. /career-os/traces) shares this frame (header, breadcrumb, tabs).
// It reads the id from the address, so it sits inside Suspense.
export default function ProjectLayout({ children }) {
  return (
    <Suspense fallback={null}>
      <ProjectShell>{children}</ProjectShell>
    </Suspense>
  );
}
