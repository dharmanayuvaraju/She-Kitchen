"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";

export default function AuthErrorPage() {
  const [code, setCode] = useState("auth_error");
  const [description, setDescription] = useState("An authentication error occurred.");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCode(params.get("error") || "auth_error");
    setDescription(params.get("error_description") || "An authentication error occurred.");
  }, []);

  return (
    <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-red-200 p-6 space-y-4 shadow-sm">
      <div className="flex items-center gap-2 text-red-700">
        <AlertCircle className="w-6 h-6 shrink-0" />
        <h1 className="text-lg font-bold">Sign-In Error</h1>
      </div>

      <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-sm space-y-1">
        <p className="font-semibold text-red-900">Code: {code}</p>
        <p className="text-red-800">{description}</p>
      </div>

      <Link
        href="/auth"
        className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 flex items-center justify-center hover:bg-brand-700 min-h-[44px]"
      >
        Back to Sign In
      </Link>
    </div>
  );
}
