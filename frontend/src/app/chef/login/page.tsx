"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, ChefHat } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";

export default function ChefLoginPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          showToast(error.message || "Invalid credentials.", "error");
          return;
        }
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();
        if (profile?.role !== "chef") {
          showToast("This account is not registered as a Home Chef.", "error");
          return;
        }
        showToast("Welcome to Chef Portal!", "success");
        router.push("/chef");
      } else {
        if (!/^[6-9]\d{9}$/.test(phone.trim())) {
          showToast("Enter a valid 10-digit Indian mobile number.", "error");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              role: "chef",
              full_name: fullName.trim(),
              phone: phone.trim(),
              area: area.trim(),
              pincode: pincode.trim(),
            },
          },
        });
        if (error) throw error;
        if (data.session) {
          showToast("Chef account created! Complete your kitchen verification.", "success");
          router.push("/chef");
        } else {
          showToast("Chef account created! Please sign in.", "success");
          setMode("signin");
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Authentication failed.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-6 bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-2 text-brand-700">
        <ChefHat className="w-6 h-6" />
        <h1 className="text-xl font-bold text-stone-900">Chef Portal</h1>
      </div>
      <p className="text-sm text-stone-600">
        Sign in or register your home kitchen to manage orders, menu, and inventory.
      </p>

      <div className="grid grid-cols-2 gap-2 p-1 bg-stone-100 rounded-xl">
        <button
          type="button"
          onClick={() => setMode("signin")}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signin" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Chef Sign In
        </button>
        <button
          type="button"
          onClick={() => setMode("signup")}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signup" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Register Kitchen
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === "signup" && (
          <div>
            <label htmlFor="chef-name" className="block text-xs font-medium text-stone-700 mb-1">Full Name</label>
            <input
              id="chef-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        )}
        <div>
          <label htmlFor="chef-email" className="block text-xs font-medium text-stone-700 mb-1">Email</label>
          <input
            id="chef-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="chef-password" className="block text-xs font-medium text-stone-700 mb-1">Password</label>
          <div className="relative">
            <input
              id="chef-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full rounded-xl border border-stone-300 px-3 py-2 pr-11 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-stone-500 min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {mode === "signup" && (
          <>
            <div>
              <label htmlFor="chef-phone" className="block text-xs font-medium text-stone-700 mb-1">Mobile Number</label>
              <input
                id="chef-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit Indian mobile"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="chef-area" className="block text-xs font-medium text-stone-700 mb-1">Area</label>
                <input
                  id="chef-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="chef-pin" className="block text-xs font-medium text-stone-700 mb-1">Pincode</label>
                <input
                  id="chef-pin"
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
        >
          {loading ? "Please wait..." : mode === "signin" ? "Sign In to Chef Portal" : "Create Chef Account"}
        </button>
      </form>

      <div className="text-center pt-2 border-t border-stone-100">
        <Link href="/auth" className="text-xs text-stone-500 hover:text-brand-600">
          Looking to order food? Go to Customer Sign In
        </Link>
      </div>
    </div>
  );
}
