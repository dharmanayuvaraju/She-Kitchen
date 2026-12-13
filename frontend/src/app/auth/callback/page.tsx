"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    const routeUser = async (userId: string) => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, phone")
        .eq("id", userId)
        .single();

      if (!active) return;
      if (!profile?.phone || !profile?.role) {
        router.replace("/auth/complete-profile");
        return;
      }
      if (profile.role === "chef") router.replace("/chef");
      else if (profile.role === "admin") router.replace("/admin");
      else router.replace("/");
    };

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

      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        await routeUser(sessionData.session.user.id);
        return;
      }

      const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
        if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session?.user) {
          listener.subscription.unsubscribe();
          await routeUser(session.user.id);
        }
      });

      setTimeout(async () => {
        if (!active) return;
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          listener.subscription.unsubscribe();
          router.replace(
            `/auth/error?error=no_session&error_description=${encodeURIComponent("Could not complete Google sign-in. Please try again.")}`
          );
        }
      }, 5000);
    };

    handleCallback();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl border border-stone-200 p-8 text-center">
      <p className="font-semibold text-stone-800">Completing sign-in...</p>
      <p className="text-sm text-stone-500 mt-1">Please wait a moment.</p>
    </div>
  );
}
