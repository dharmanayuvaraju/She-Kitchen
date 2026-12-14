"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";
import { BackButton } from "@/components/BackButton";

export default function CompleteProfilePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user) {
        router.replace("/auth");
        return;
      }

      const { error: updateErr } = await supabase
        .from("profiles")
        .update({
          phone: phone.trim(),
          area: area.trim(),
          pincode: pincode.trim(),
        })
        .eq("id", user.id);

      if (updateErr) throw updateErr;

      showToast("Profile completed!", "success");
      const params = new URLSearchParams(window.location.search);
      const nextUrl = params.get("next");
      if (nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//")) {
        router.replace(nextUrl);
      } else {
        router.replace("/");
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-4 space-y-3">
      <BackButton fallback="/auth" label="Back" />
      <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-warm space-y-4">
      <h1 className="font-serif text-2xl font-bold text-cocoa">Complete your profile</h1>
      <p className="text-sm text-stone-600">
        Add your contact number and delivery area to continue.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cp-phone" className="block text-xs font-medium text-stone-700 mb-1">
            Mobile Number
          </label>
          <input
            id="cp-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number (e.g. 9876543210)"
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          {error && <p className="text-xs text-chilli mt-1">{error}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cp-area" className="block text-xs font-medium text-stone-700 mb-1">
              Area
            </label>
            <input
              id="cp-area"
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area"
              required
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cp-pin" className="block text-xs font-medium text-stone-700 mb-1">
              Pincode
            </label>
            <input
              id="cp-pin"
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="Pincode"
              required
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-chilli text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
        >
          {loading ? "Saving..." : "Continue"}
        </button>
      </form>
      </div>
    </div>
  );
}
