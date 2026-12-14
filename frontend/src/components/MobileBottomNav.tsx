"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, Search, ShoppingBag, Receipt, User } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCart } from "./CartProvider";

export function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { totalCount } = useCart();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data: listener } = supabase.auth.onAuthStateChange((_, session) => {
      setSignedIn(Boolean(session));
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (pathname?.startsWith("/chef") || pathname?.startsWith("/admin")) {
    return null;
  }

  const handleSearchClick = (e: React.MouseEvent) => {
    if (pathname === "/") {
      e.preventDefault();
      const el = document.getElementById("home-search");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    } else {
      router.push("/#search-box");
    }
  };

  const profileHref = signedIn ? "/orders" : "/auth";

  const tabs = [
    { href: "/", label: "Home", icon: Home },
    { href: "/#search-box", label: "Search", icon: Search, onClick: handleSearchClick },
    { href: "/cart", label: "Cart", icon: ShoppingBag, badge: totalCount },
    { href: "/orders", label: "Orders", icon: Receipt },
    { href: profileHref, label: signedIn ? "Account" : "Sign in", icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 px-2 py-1 flex items-center justify-around"
    >
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = pathname === t.href;
        return (
          <Link
            key={t.label}
            href={t.href}
            onClick={t.onClick}
            className={`relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 text-[11px] font-medium ${
              active ? "text-chilli font-bold" : "text-stone-600"
            }`}
          >
            <Icon className="w-5 h-5" />
            <span>{t.label}</span>
            {t.badge ? (
              <span className="absolute top-1 right-1 bg-chilli text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {t.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
