"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";
import { BackButton } from "@/components/BackButton";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [linkExpired, setLinkExpired] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") || params.get("error_description")) {
      setLinkExpired(true);
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) {
        setLinkExpired(false);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!data.session && !window.location.hash.includes("type=recovery") && !params.get("code")) {
        setLinkExpired(true);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  if (linkExpired) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-red-200 p-6 shadow-sm space-y-4 text-center">
        <h1 className="text-xl font-bold text-stone-900">Reset link expired</h1>
        <p className="text-sm text-stone-600">
          This password reset link is invalid or has expired. Please request a new one.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      showToast("Password updated! Please sign in.", "success");
      router.push("/auth");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update password.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-6 space-y-3">
      <BackButton fallback="/auth" label="Back to Sign In" />
      <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-warm space-y-4">
      <h1 className="text-xl font-bold text-stone-900">Set a new password</h1>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-stone-700 mb-1">
            New Password
          </label>
          <input
            id="new-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-stone-700 mb-1">
            Confirm Password
          </label>
          <input
            id="confirm-password"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
          />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 disabled:opacity-50 min-h-[44px]"
        >
          {loading ? "Updating..." : "Update Password"}
        </button>
      </form>
      </div>
    </div>
  );
}
