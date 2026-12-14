"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface BackButtonProps {
  fallback?: string;
  label?: string;
  className?: string;
}

export function BackButton({
  fallback = "/",
  label = "Back",
  className = "",
}: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined") {
      try {
        const ref = document.referrer;
        if (ref && new URL(ref).origin === window.location.origin) {
          router.back();
          return;
        }
      } catch {
        // ignore invalid referrer
      }
    }
    router.push(fallback);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label={label || "Go back"}
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-cocoa hover:text-chilli min-h-[44px] min-w-[44px] px-2 rounded-xl ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" />
      {label && <span>{label}</span>}
    </button>
  );
}
