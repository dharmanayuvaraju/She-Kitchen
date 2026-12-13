"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, UtensilsCrossed, LogOut, User, Menu, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCart } from "./CartProvider";
import { useToast } from "./ToastProvider";

export function Navbar() {
  const router = useRouter();
  const { totalCount } = useCart();
  const { showToast } = useToast();
  const [role, setRole] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const loadUser = async () => {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        setEmail(data.user.email || null);
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();
        setRole(profile?.role || "customer");
      } else {
        setEmail(null);
        setRole(null);
      }
    };
    loadUser();

    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    showToast("Signed out successfully.", "info");
    router.push("/auth");
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200">
      <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold text-lg text-brand-700 min-h-[44px] px-1"
        >
          <UtensilsCrossed className="w-6 h-6 text-brand-600" />
          <span>SheKitchen</span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-3 text-sm font-medium">
          <Link
            href="/"
            className="px-3 py-2 rounded-xl hover:bg-stone-100 min-h-[44px] flex items-center"
          >
            Browse
          </Link>

          {(!role || role === "customer") && (
            <>
              {role === "customer" && (
                <Link
                  href="/orders"
                  className="px-3 py-2 rounded-xl hover:bg-stone-100 min-h-[44px] flex items-center"
                >
                  Orders
                </Link>
              )}
              <Link
                href="/cart"
                className="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 min-h-[44px] flex items-center gap-1.5"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Cart ({totalCount})</span>
              </Link>
            </>
          )}

          {role === "chef" && (
            <Link
              href="/chef"
              className="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 min-h-[44px] flex items-center"
            >
              Chef Portal
            </Link>
          )}

          {role === "admin" && (
            <Link
              href="/admin"
              className="px-3 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 min-h-[44px] flex items-center"
            >
              Admin
            </Link>
          )}

          {email ? (
            <button
              onClick={handleSignOut}
              className="px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-100 min-h-[44px] flex items-center gap-1.5 text-stone-700"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : (
            <Link
              href="/auth"
              className="px-4 py-2 rounded-xl bg-brand-600 text-white hover:bg-brand-700 min-h-[44px] flex items-center gap-1.5"
            >
              <User className="w-4 h-4" />
              <span>Sign in</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
