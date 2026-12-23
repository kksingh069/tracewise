import { Suspense } from "react";
import OldAddressRedirect from "@/components/OldAddressRedirect";

// Old addresses like /app/projects/1/traces still work: they forward to /career-os/traces.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <OldAddressRedirect />
    </Suspense>
  );
}
