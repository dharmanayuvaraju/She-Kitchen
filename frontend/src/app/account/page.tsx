"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, MapPin, Phone, User } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";

interface Profile {
  full_name: string;
  email: string;
  phone: string;
  area: string;
  pincode: string;
  role: string;
}

interface Address {
  id: string;
  label: string;
  line1: string;
  area: string;
  pincode: string;
  is_default: boolean;
}

export default function AccountPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        router.replace("/auth?next=/account");
        return;
      }
      try {
        const { data: prof } = await supabase
          .from("profiles")
          .select("full_name, email, phone, area, pincode, role")
          .eq("id", data.session.user.id)
          .single();
        setProfile(prof as Profile);

        if (prof?.role === "customer") {
          const addrRes = await apiFetch<{ addresses: Address[] }>("/api/customer/addresses");
          setAddresses(addrRes.addresses);
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Could not load account.", "error");
      } finally {
        setLoading(false);
      }
    });
  }, [router, showToast]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    showToast("Signed out.", "info");
    router.push("/");
  };

  if (loading) return <ListSkeleton rows={3} />;

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback="/" label="Back" />
        <h1 className="font-serif text-lg font-bold text-cocoa">My Account</h1>
        <Link href="/cart" aria-label="View cart" className="min-h-[44px] min-w-[44px] flex items-center justify-center text-chilli">
          <span className="text-xs font-bold">Cart</span>
        </Link>
      </div>
      <div className="hidden md:flex items-center justify-between">
        <BackButton fallback="/" label="Home" />
        <h1 className="font-serif text-xl font-bold text-cocoa">My Account</h1>
        <div className="w-16" />
      </div>

      {profile && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 shadow-warm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-turmeric/20 text-cocoa flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-cocoa">{profile.full_name || "SheKitchen Member"}</p>
              <p className="text-xs text-stone-500">{profile.email}</p>
            </div>
          </div>
          <div className="text-sm text-stone-700 space-y-1 pt-2 border-t border-stone-100">
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-stone-400" /> {profile.phone || "No phone added"}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-stone-400" /> {profile.area} ({profile.pincode})
            </p>
          </div>
        </div>
      )}

      {profile?.role === "customer" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-cocoa">Saved Addresses</h2>
            <Link href="/orders" className="text-xs font-semibold text-chilli hover:underline min-h-[44px] flex items-center">
              View Orders
            </Link>
          </div>
          {addresses.length === 0 ? (
            <p className="text-xs text-stone-500">No saved addresses yet. Add one during checkout.</p>
          ) : (
            <div className="space-y-2">
              {addresses.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-cream border border-stone-200 text-xs">
                  <p className="font-semibold text-cocoa">
                    {a.label} {a.is_default ? "(Default)" : ""}
                  </p>
                  <p className="text-stone-600 mt-0.5">
                    {a.line1}, {a.area} - {a.pincode}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={handleSignOut}
        className="w-full rounded-xl border border-red-200 bg-white text-chilli font-semibold py-2.5 flex items-center justify-center gap-2 hover:bg-red-50 min-h-[44px]"
      >
        <LogOut className="w-4 h-4" /> Sign Out
      </button>
    </div>
  );
}
