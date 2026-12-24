import { Suspense } from "react";
import AdminScreen from "@/components/AdminScreen";

export const metadata = { title: "Admin — Tracewise", robots: { index: false } };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AdminScreen />
    </Suspense>
  );
}
