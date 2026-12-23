"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function OldAddressRedirect() {
  const { id, rest = [] } = useParams();
  const router = useRouter();
  useEffect(() => {
    api(`/v1/projects/${id}`)
      .then(({ project }) => router.replace(["", project.slug, ...rest].join("/")))
      .catch(() => router.replace("/app"));
  }, [id, rest, router]);
  return <p className="p-10 text-muted">Opening…</p>;
}
