"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { BrandPotLoader } from "@/components/SplashLoader";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runCallback = useCallback(async () => {
    setErrorMsg(null);
    const params = new URLSearchParams(window.location.search);
    const portal = params.get("portal");
    const errParam = params.get("error");
    const errDesc = params.get("error_description");
    if (errParam || errDesc) {
      router.replace(
        `/auth/error?error=${encodeURIComponent(errParam || "oauth_error")}&error_description=${encodeURIComponent(errDesc || "Authentication failed.")}`
      );
      return;
    }

    const routeUser = async (userId: string) => {
      try {
        const { data: profile, error: profErr } = await supabase
          .from("profiles")
          .select("role, role_set, phone")
          .eq("id", userId)
          .single();
        if (profErr) throw profErr;

        if (portal === "chef") {
          if (profile?.role === "customer" && profile?.role_set) {
            await supabase.auth.signOut();
            router.replace("/chef/login?error=customer_account");
            return;
          }
          if (!profile?.role_set) {
            await apiFetch("/api/auth/init-role", {
              method: "POST",
              body: JSON.stringify({ portal: "chef" }),
            });
          }
          if (!profile?.phone) {
            router.replace("/auth/complete-profile?next=/chef");
            return;
          }
          router.replace("/chef");
          return;
        }

        if (!profile?.role_set) {
          await apiFetch("/api/auth/init-role", {
            method: "POST",
            body: JSON.stringify({ portal: "customer" }),
          });
        }
        if (!profile?.phone) {
          router.replace("/auth/complete-profile");
          return;
        }
        if (profile.role === "chef") router.replace("/chef");
        else if (profile.role === "admin") router.replace("/admin");
        else router.replace("/");
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : "Could not complete account setup. Please try again.");
      }
    };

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
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        listener.subscription.unsubscribe();
        setErrorMsg("Sign-in session timed out. Please try again.");
      }
    }, 5000);
  }, [router]);

  useEffect(() => {
    runCallback();
  }, [runCallback]);

  if (errorMsg) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4">
        <p className="font-semibold text-chilli">{errorMsg}</p>
        <div className="flex gap-3 justify-center">
          <button
            type="button"
            onClick={runCallback}
            className="px-5 py-2.5 rounded-xl bg-chilli text-white text-sm font-semibold min-h-[44px]"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => router.replace("/auth")}
            className="px-5 py-2.5 rounded-xl border border-stone-300 text-sm font-semibold min-h-[44px]"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <BrandPotLoader label="Completing sign-in..." />
    </div>
  );
}
