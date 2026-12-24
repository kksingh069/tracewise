import { Suspense } from "react";
import UsersScreen from "@/components/UsersScreen";

export const metadata = { title: "Users — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <UsersScreen />
    </Suspense>
  );
}
