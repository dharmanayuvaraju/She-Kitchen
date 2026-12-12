"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/components/ToastProvider";
import { OtpInput } from "@/components/OtpInput";

type AuthMode = "signin" | "signup";
type LoginTab = "password" | "email_otp" | "phone_otp";
type SignupStep = "form" | "verify_email" | "link_phone" | "verify_phone";

export default function AuthPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [loginTab, setLoginTab] = useState<LoginTab>("password");

  // Shared fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("+91");

  // Signup fields
  const [signupStep, setSignupStep] = useState<SignupStep>("form");
  const [role, setRole] = useState<"customer" | "chef">("customer");
  const [fullName, setFullName] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");

  // Login OTP state
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [phoneConflict, setPhoneConflict] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const redirectByRole = async (userId: string) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();
    if (profile?.role === "chef") router.push("/chef");
    else if (profile?.role === "admin") router.push("/admin");
    else router.push("/");
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      showToast("Signed in successfully!", "success");
      await redirectByRole(data.user.id);
    } catch {
      // Generic message — never reveal whether email is registered
      showToast("Invalid credentials or email not yet confirmed.", "error");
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
        redirectTo: `${window.location.origin}/auth`,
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
      if (loginTab === "email_otp") {
        await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false },
        });
      } else {
        await supabase.auth.signInWithOtp({
          phone,
          options: { shouldCreateUser: false },
        });
      }
      setLoginOtpSent(true);
      showToast("If this account exists, a 6-digit code has been sent.", "info");
    } catch {
      setLoginOtpSent(true);
      showToast("If this account exists, a 6-digit code has been sent.", "info");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (code: string) => {
    setLoading(true);
    setOtpError("");
    try {
      const { data, error } =
        loginTab === "email_otp"
          ? await supabase.auth.verifyOtp({ email, token: code, type: "email" })
          : await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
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

  const handleSignupStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!email.includes("@")) next.email = "Please enter a valid email address.";
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    if (fullName.trim().length < 2) next.fullName = "Please enter your full name.";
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
            area: area.trim(),
            pincode: pincode.trim(),
          },
        },
      });
      if (error) throw error;
      setSignupStep("verify_email");
      showToast("Confirmation code sent to your email.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not start signup.", "error");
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
      showToast("Email verified! Now link your phone number.", "success");
      setSignupStep("link_phone");
    } catch {
      setOtpError("The code is incorrect or expired.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendPhoneLinkOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPhoneConflict(false);
    setOtpError("");
    try {
      const { error } = await supabase.auth.updateUser({ phone });
      if (error) {
        if (error.message.toLowerCase().includes("already") || error.message.toLowerCase().includes("registered")) {
          setPhoneConflict(true);
        } else {
          showToast(error.message, "error");
        }
        return;
      }
      setSignupStep("verify_phone");
      showToast("6-digit SMS code sent to your phone.", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not send SMS code.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneLink = async (code: string) => {
    setLoading(true);
    setOtpError("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: "phone_change",
      });
      if (error || !data.user) {
        setOtpError("The SMS code is incorrect or expired.");
        return;
      }
      showToast("Phone linked and verified! Welcome to SheKitchen.", "success");
      await redirectByRole(data.user.id);
    } catch {
      setOtpError("The SMS code is incorrect or expired.");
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
            setSignupStep("form");
            setOtpError("");
          }}
          className={`rounded-lg font-medium text-sm min-h-[44px] ${
            mode === "signup" ? "bg-white shadow text-stone-900" : "text-stone-600"
          }`}
        >
          Sign Up
        </button>
      </div>

      {mode === "signin" && (
        <>
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            {(
              [
                ["password", "Password"],
                ["email_otp", "Email Code"],
                ["phone_otp", "Phone Code"],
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
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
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

          {(loginTab === "email_otp" || loginTab === "phone_otp") && !loginOtpSent && (
            <form onSubmit={handleSendLoginOtp} className="space-y-4">
              {loginTab === "email_otp" ? (
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              ) : (
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
              >
                {loading ? "Sending..." : "Send 6-Digit Code"}
              </button>
            </form>
          )}

          {(loginTab === "email_otp" || loginTab === "phone_otp") && loginOtpSent && (
            <OtpInput
              title="Enter 6-digit code"
              subtitle={`We sent a verification code to ${loginTab === "email_otp" ? email : phone}.`}
              onVerify={handleVerifyLoginOtp}
              onResend={async () => {
                await supabase.auth.signInWithOtp(
                  loginTab === "email_otp"
                    ? { email, options: { shouldCreateUser: false } }
                    : { phone, options: { shouldCreateUser: false } }
                );
              }}
              error={otpError}
              loading={loading}
            />
          )}
        </>
      )}

      {mode === "signup" && signupStep === "form" && (
        <form onSubmit={handleSignupStep1} className="space-y-4">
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
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="Pincode"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
          >
            {loading ? "Creating account..." : "Continue"}
          </button>
        </form>
      )}

      {mode === "signup" && signupStep === "verify_email" && (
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

      {mode === "signup" && signupStep === "link_phone" && (
        <form onSubmit={handleSendPhoneLinkOtp} className="space-y-4">
          <h2 className="text-lg font-bold">Step 2: Link your phone number</h2>
          <p className="text-sm text-stone-600">
            Add your phone number so you can sign in with either email or phone.
          </p>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919876543210"
            required
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          {phoneConflict && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
              <p>This phone number is already linked to another account.</p>
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setLoginTab("phone_otp");
                }}
                className="font-semibold text-brand-700 underline"
              >
                Sign in with this phone instead
              </button>
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
          >
            {loading ? "Sending OTP..." : "Send Phone OTP"}
          </button>
        </form>
      )}

      {mode === "signup" && signupStep === "verify_phone" && (
        <OtpInput
          title="Verify your phone"
          subtitle={`Enter the 6-digit SMS code sent to ${phone}.`}
          onVerify={handleVerifyPhoneLink}
          onResend={async () => {
            await supabase.auth.updateUser({ phone });
          }}
          error={otpError}
          loading={loading}
        />
      )}
    </div>
  );
}
