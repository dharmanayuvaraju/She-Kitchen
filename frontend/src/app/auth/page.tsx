"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";
import { OtpInput } from "@/components/OtpInput";

type AuthMode = "signin" | "signup";
type LoginTab = "password" | "email_otp";

export default function AuthPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [loginTab, setLoginTab] = useState<LoginTab>("password");

  // Shared fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Signup fields
  const [signupVerify, setSignupVerify] = useState(false);
  const [role, setRole] = useState<"customer" | "chef">("customer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");

  // Login OTP state
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const redirectByRole = async (userId: string) => {
    const params = new URLSearchParams(window.location.search);
    const nextUrl = params.get("next");
    if (nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//") && !nextUrl.includes("\\")) {
      router.push(nextUrl);
      return;
    }
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();
    if (profile?.role === "chef") router.push("/chef");
    else if (profile?.role === "admin") router.push("/admin");
    else router.push("/");
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        console.error("[SheKitchen Auth Error] signUp:", error);
        throw error;
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not start Google sign-in.", "error");
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        console.error("[SheKitchen Auth Error] signInWithPassword:", error);
        showToast(error.message || "Invalid credentials or email not yet confirmed.", "error");
        return;
      }
      showToast("Signed in successfully!", "success");
      await redirectByRole(data.user.id);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not sign in.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.includes("@")) {
      showToast("Enter your email address above first.", "error");
      return;
    }
    setLoading(true);
    try {
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      showToast("If an account exists for this email, a reset link has been sent.", "info");
    } catch {
      showToast("If an account exists for this email, a reset link has been sent.", "info");
    } finally {
      setLoading(false);
    }
  };

  const handleSendLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setOtpError("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) {
        console.error("[SheKitchen Auth Error] signInWithOtp:", error);
        showToast(error.message || "Could not send verification code.", "error");
        return;
      }
      setLoginOtpSent(true);
      showToast("6-digit code sent to your email.", "success");
    } catch (err: unknown) {
      console.error("[SheKitchen Auth Error] signInWithOtp exception:", err);
      showToast(err instanceof Error ? err.message : "Could not send verification code.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (code: string) => {
    setLoading(true);
    setOtpError("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      if (error || !data.user) {
        setOtpError("The code is incorrect or expired. Please try again.");
        return;
      }
      showToast("Signed in successfully!", "success");
      await redirectByRole(data.user.id);
    } catch {
      setOtpError("The code is incorrect or expired. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Please enter your full name.";
    if (!email.includes("@")) next.email = "Please enter a valid email address.";
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      next.phone = "Enter a valid 10-digit Indian mobile number.";
    }
    if (area.trim().length < 2) next.area = "Please enter your area.";
    if (pincode.trim().length < 4) next.pincode = "Please enter a valid pincode.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    setOtpError("");
    try {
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
      if (error) {
        console.error("[SheKitchen Auth Error] signUp:", error);
        throw error;
      }
      setSignupVerify(true);
      showToast("Confirmation code sent to your email.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not create account.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignupEmail = async (code: string) => {
    setLoading(true);
    setOtpError("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "signup",
      });
      if (error || !data.user) {
        setOtpError("The code is incorrect or expired. Please check your inbox.");
        return;
      }
      showToast("Email verified! Welcome to SheKitchen.", "success");
      await redirectByRole(data.user.id);
    } catch {
      setOtpError("The code is incorrect or expired.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-6 bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-5">
      <div className="grid grid-cols-2 gap-2 p-1 bg-stone-100 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setMode("signin");
            setLoginOtpSent(false);
            setOtpError("");
          }}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signin" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setSignupVerify(false);
            setOtpError("");
          }}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signup" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Sign Up
        </button>
      </div>

      {/* Continue with Google */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="w-full rounded-xl border border-stone-300 bg-white hover:bg-stone-50 font-semibold text-sm text-stone-800 py-2.5 flex items-center justify-center gap-2 min-h-[44px]"
      >
        <span>Continue with Google</span>
      </button>

      <div className="relative flex items-center">
        <div className="flex-grow border-t border-stone-200" />
        <span className="px-3 text-xs text-stone-400 uppercase">or</span>
        <div className="flex-grow border-t border-stone-200" />
      </div>

      {mode === "signin" && (
        <>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ["password", "Email & Password"],
                ["email_otp", "Email Code"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setLoginTab(id);
                  setLoginOtpSent(false);
                  setOtpError("");
                }}
                className={`rounded-xl border py-2 font-semibold min-h-[44px] ${
                  loginTab === id
                    ? "border-brand-600 bg-brand-50 text-brand-700"
                    : "border-stone-200 text-stone-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loginTab === "password" && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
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
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-brand-600 hover:underline min-h-[44px]"
                >
                  Forgot password?
                </button>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>
          )}

          {loginTab === "email_otp" && !loginOtpSent && (
            <form onSubmit={handleSendLoginOtp} className="space-y-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
              >
                {loading ? "Sending..." : "Send 6-Digit Code"}
              </button>
            </form>
          )}

          {loginTab === "email_otp" && loginOtpSent && (
            <OtpInput
              title="Enter 6-digit code"
              subtitle={`We sent a verification code to ${email}.`}
              onVerify={handleVerifyLoginOtp}
              onResend={async () => {
                await supabase.auth.signInWithOtp({
                  email,
                  options: { shouldCreateUser: false },
                });
              }}
              error={otpError}
              loading={loading}
            />
          )}
        </>
      )}

      {mode === "signup" && !signupVerify && (
        <form onSubmit={handleSignup} className="space-y-3">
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
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
          </div>

          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
          </div>

          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password}</p>}
          </div>

          <div>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number (e.g. 9876543210)"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Area"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              {errors.area && <p className="text-xs text-red-600 mt-1">{errors.area}</p>}
            </div>
            <div>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Pincode"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              {errors.pincode && <p className="text-xs text-red-600 mt-1">{errors.pincode}</p>}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>
      )}

      {mode === "signup" && signupVerify && (
        <OtpInput
          title="Verify your email"
          subtitle={`Enter the 6-digit confirmation code sent to ${email}.`}
          onVerify={handleVerifySignupEmail}
          onResend={async () => {
            await supabase.auth.resend({ type: "signup", email });
          }}
          error={otpError}
          loading={loading}
        />
      )}
    </div>
  );
}
