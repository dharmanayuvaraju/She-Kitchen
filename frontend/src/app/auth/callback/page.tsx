"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const errParam = params.get("error");
      const errDesc = params.get("error_description");
      if (errParam || errDesc) {
        router.replace(
          `/auth/error?error=${encodeURIComponent(errParam || "oauth_error")}&error_description=${encodeURIComponent(errDesc || "Authentication failed.")}`
        );
        return;
      }

      const code = params.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error("[SheKitchen Auth Error] exchangeCodeForSession:", error);
          router.replace(
            `/auth/error?error=${encodeURIComponent(error.name || "exchange_error")}&error_description=${encodeURIComponent(error.message)}`
          );
          return;
        }
      }

      const { data: userData, error: userErr } = await supabase.auth.getUser();
      const user = userData.user;
      if (userErr || !user) {
        router.replace(
          `/auth/error?error=no_session&error_description=${encodeURIComponent(userErr?.message || "No user session found after callback.")}`
        );
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, phone")
        .eq("id", user.id)
        .single();

      if (!profile?.phone || !profile?.role) {
        router.replace("/auth/complete-profile");
        return;
      }

      if (profile.role === "chef") router.replace("/chef");
      else if (profile.role === "admin") router.replace("/admin");
      else router.replace("/");
    };

    handleCallback();
  }, [router]);

  return (
    <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl border border-stone-200 p-8 text-center">
      <p className="font-semibold text-stone-800">Completing sign-in...</p>
      <p className="text-sm text-stone-500 mt-1">Please wait a moment.</p>
    </div>
  );
}
