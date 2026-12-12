"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { showToast } = useToast();

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }

        const { data: userData } = await supabase.auth.getUser();
        const user = userData.user;
        if (!user) {
          router.replace("/auth");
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
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Sign-in failed.", "error");
        router.replace("/auth");
      }
    };

    handleCallback();
  }, [router, showToast]);

  return (
    <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl border border-stone-200 p-8 text-center">
      <p className="font-semibold text-stone-800">Completing sign-in...</p>
      <p className="text-sm text-stone-500 mt-1">Please wait a moment.</p>
    </div>
  );
}
