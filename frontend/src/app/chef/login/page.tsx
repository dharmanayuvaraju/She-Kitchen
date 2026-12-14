"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Eye, EyeOff, ChefHat } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";
import { BackButton } from "@/components/BackButton";
import { HERO_FOOD_IMAGES } from "@/lib/foodImages";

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
  const [portalError, setPortalError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "customer_account") {
      setPortalError(
        "This Google account is registered as a customer. Use Customer Sign In or a different Google account."
      );
    }
  }, []);

  const handleGoogleChef = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?portal=chef`,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not start Google sign-in.", "error");
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          const msg = (error.message || "").toLowerCase();
          if (msg.includes("banned") || msg.includes("disabled") || msg.includes("suspended")) {
            showToast("Your account has been suspended. Contact support.", "error");
          } else {
            showToast(error.message || "Invalid credentials.", "error");
          }
          return;
        }
        const { data: profile } = await supabase
          .from("profiles")
          .select("role, is_disabled")
          .eq("id", data.user.id)
          .single();
        if (profile?.is_disabled) {
          await supabase.auth.signOut();
          showToast("Your account has been suspended. Contact support.", "error");
          return;
        }
        if (profile?.role !== "chef") {
          await supabase.auth.signOut();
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
    <div className="max-w-4xl mx-auto mt-2 space-y-3">
      <BackButton fallback="/" label="Back to Browse" />
      <div className="bg-white rounded-3xl border border-stone-200 shadow-warm overflow-hidden grid grid-cols-1 md:grid-cols-2">
      {/* Left warm kitchen panel */}
      <div className="relative min-h-[220px] md:min-h-[520px] bg-cocoa text-white p-8 flex flex-col justify-end">
        <Image
          src={HERO_FOOD_IMAGES[0]}
          alt="Home chef cooking"
          fill
          className="object-cover opacity-55"
          sizes="(max-width: 768px) 100vw, 50vw"
        />
        <div className="relative z-10 space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-turmeric text-cocoa text-xs font-bold">
            <ChefHat className="w-3.5 h-3.5" /> For Home Chefs
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold leading-snug">
            Share your ghar ka khana with your neighbourhood
          </h1>
          <p className="text-xs sm:text-sm text-stone-200">
            Manage live orders, daily menu, and stock from one simple kitchen board.
          </p>
        </div>
      </div>

      {/* Right form */}
      <div className="p-6 sm:p-8 space-y-5">
        {portalError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-chilli font-medium">
            {portalError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 p-1 bg-stone-100 rounded-xl">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`rounded-lg font-medium text-sm min-h-[44px] ${
              mode === "signin" ? "bg-white shadow text-cocoa" : "text-stone-600"
            }`}
          >
            Chef Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`rounded-lg font-medium text-sm min-h-[44px] ${
              mode === "signup" ? "bg-white shadow text-cocoa" : "text-stone-600"
            }`}
          >
            Register Kitchen
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogleChef}
          disabled={loading}
          className="w-full rounded-xl border border-stone-300 bg-white hover:bg-stone-50 font-semibold text-sm text-cocoa py-2.5 flex items-center justify-center gap-2 min-h-[44px]"
        >
          Continue with Google
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-stone-200" />
          <span className="px-3 text-xs text-stone-400 uppercase">or</span>
          <div className="flex-grow border-t border-stone-200" />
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
            className="w-full rounded-xl bg-chilli text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
          >
            {loading ? "Please wait..." : mode === "signin" ? "Sign In to Chef Portal" : "Create Chef Account"}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-stone-100">
          <Link href="/auth" className="text-xs text-stone-500 hover:text-chilli">
            Looking to order food? Go to Customer Sign In
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
}
