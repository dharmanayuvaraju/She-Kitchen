"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";

export default function CompleteProfilePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [role, setRole] = useState<"customer" | "chef">("customer");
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

      const { error: roleErr } = await supabase.rpc("set_initial_role", {
        p_role: role,
      });
      if (roleErr) throw roleErr;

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
      if (role === "chef") router.replace("/chef");
      else router.replace("/");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-6 bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4">
      <h1 className="text-xl font-bold text-stone-900">Complete your profile</h1>
      <p className="text-sm text-stone-600">
        Choose your role and add your contact number to continue.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(["customer", "chef"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-xl border py-2 text-sm font-medium capitalize min-h-[44px] ${
                role === r ? "border-brand-600 bg-brand-50 text-brand-700" : "border-stone-200"
              }`}
            >
              {r === "chef" ? "Home Chef" : "Customer"}
            </button>
          ))}
        </div>

        <div>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number (e.g. 9876543210)"
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            type="text"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Area"
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            placeholder="Pincode"
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
        >
          {loading ? "Saving..." : "Continue"}
        </button>
      </form>
    </div>
  );
}
