"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";

export default function AuthPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [role, setRole] = useState<"customer" | "chef">("customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const next: Record<string, string> = {};
    if (!email.includes("@")) next.email = "Please enter a valid email address.";
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    if (mode === "signup") {
      if (fullName.trim().length < 2) next.fullName = "Please enter your full name.";
      if (phone.trim().length < 8) next.phone = "Please enter a valid phone number.";
      if (area.trim().length < 2) next.area = "Please enter your area.";
      if (pincode.trim().length < 4) next.pincode = "Please enter a valid pincode.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      if (mode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();
        showToast("Welcome back!", "success");
        if (profile?.role === "chef") router.push("/chef");
        else if (profile?.role === "admin") router.push("/admin");
        else router.push("/");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              role,
              full_name: fullName.trim(),
              phone: phone.trim(),
              area: area.trim(),
              pincode: pincode.trim(),
            },
          },
        });
        if (error) throw error;
        showToast("Account created! Please sign in.", "success");
        if (role === "chef") router.push("/chef");
        else router.push("/");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-6 bg-white rounded-2xl border border-stone-200 p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-stone-900">
        {mode === "signin" ? "Sign in to SheKitchen" : "Create your account"}
      </h1>
      <p className="text-sm text-stone-600 mt-1">
        {mode === "signin"
          ? "Order fresh home-cooked meals or manage your kitchen."
          : "Join as a customer or register your home kitchen."}
      </p>

      <div className="grid grid-cols-2 gap-2 mt-5 p-1 bg-stone-100 rounded-xl">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signin" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signup" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Sign Up
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {mode === "signup" && (
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">I am joining as</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole("customer")}
                className={`rounded-xl border px-3 py-2 text-sm font-medium min-h-[44px] ${
                  role === "customer"
                    ? "border-brand-600 bg-brand-50 text-brand-700"
                    : "border-stone-200 text-stone-700"
                }`}
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => setRole("chef")}
                className={`rounded-xl border px-3 py-2 text-sm font-medium min-h-[44px] ${
                  role === "chef"
                    ? "border-brand-600 bg-brand-50 text-brand-700"
                    : "border-stone-200 text-stone-700"
                }`}
              >
                Home Chef
              </button>
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            placeholder="you@example.com"
          />
          {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            placeholder="Minimum 6 characters"
          />
          {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password}</p>}
        </div>

        {mode === "signup" && (
          <>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                placeholder="Ananya Rao"
              />
              {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                placeholder="9876543210"
              />
              {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Area</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                {errors.area && <p className="text-xs text-red-600 mt-1">{errors.area}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Pincode</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                {errors.pincode && <p className="text-xs text-red-600 mt-1">{errors.pincode}</p>}
              </div>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 disabled:opacity-50 min-h-[44px]"
        >
          {loading ? "Please wait..." : mode === "signin" ? "Sign In" : "Create Account"}
        </button>
      </form>
    </div>
  );
}
