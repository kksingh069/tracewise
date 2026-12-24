import { Suspense } from "react";
import UserDetailScreen from "@/components/UserDetailScreen";

export const metadata = { title: "User — Tracewise" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <UserDetailScreen />
    </Suspense>
  );
}
