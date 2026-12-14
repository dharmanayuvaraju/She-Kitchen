"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { BrandPotLoader } from "@/components/SplashLoader";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    const routeUser = async (userId: string, portal: string | null) => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, role_set, phone")
        .eq("id", userId)
        .single();

      if (!active) return;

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
    };

    const handleCallback = async () => {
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

      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        await routeUser(sessionData.session.user.id, portal);
        return;
      }

      const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
        if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session?.user) {
          listener.subscription.unsubscribe();
          await routeUser(session.user.id, portal);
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
    <div className="min-h-[60vh] flex items-center justify-center">
      <BrandPotLoader label="Completing sign-in..." />
    </div>
  );
}
