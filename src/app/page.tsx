"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { FullPageLoader } from "@/components/ui";

export default function Home() {
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && user) {
      if (user.role === "admin") {
        router.replace("/admin/curriculum");
        return;
      }
      if (user.role === "student") {
        if (user.status === "pending") {
          router.replace("/pending");
        } else if (user.status === "suspended") {
          router.replace("/suspended");
        } else if (user.status !== "approved") {
          router.replace("/login");
        } else {
          router.replace(user.is_profile_completed ? "/student/learn" : "/student/profile");
        }
      }
    }
  }, [status, user, router]);

  return (
    <FullPageLoader
      label={status === "loading" ? "Memeriksa sesi..." : "Mengalihkan..."}
    />
  );
}
