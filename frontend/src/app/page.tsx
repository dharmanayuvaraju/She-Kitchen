"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Star, MapPin, Sparkles, Search, Clock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { CardSkeleton } from "@/components/Skeleton";

interface Restaurant {
  id: string;
  kitchen_name: string;
  bio: string;
  area: string;
  pincode: string;
  rating_avg: number;
  rating_count: number;
  cover_url?: string;
  cuisines?: string[];
  is_open?: boolean;
  delivery_fee?: number;
  min_order?: number;
  prep_time_minutes?: number;
  price_for_two?: number;
}

interface RecDish {
  id: string;
  chef_id: string;
  name: string;
  price: number;
  chefs: { id: string; kitchen_name: string };
}

const CUISINE_CHIPS = ["All", "South Indian", "North Indian", "Biryani", "Thali", "Snacks", "Sweets"];

export default function HomePage() {
  const { showToast } = useToast();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [recs, setRecs] = useState<RecDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [pincode, setPincode] = useState("560038");
  const [pinInput, setPinInput] = useState("560038");
  const [pinError, setPinError] = useState("");
  const [editingPin, setEditingPin] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCuisine, setSelectedCuisine] = useState("All");
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        supabase
          .from("profiles")
          .select("pincode")
          .eq("id", data.user.id)
          .single()
          .then(({ data: p }) => {
            if (p?.pincode) setPincode(p.pincode);
          });
      }
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      if (pincode) params.set("pincode", pincode);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (selectedCuisine !== "All") params.set("cuisine", selectedCuisine);

      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        const [restRes, recRes] = await Promise.all([
          apiFetch<{ restaurants: Restaurant[] }>(`/api/customer/restaurants?${params.toString()}`),
          apiFetch<{ dishes: RecDish[] }>("/api/customer/recommendations"),
        ]);
        setRestaurants(restRes.restaurants);
        setRecs(recRes.dishes);
      } else {
        const restRes = await apiFetch<{ restaurants: Restaurant[] }>(`/api/customer/restaurants?${params.toString()}`);
        setRestaurants(restRes.restaurants);
        setRecs([]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load kitchens.";
      setFetchError(msg);
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [pincode, debouncedSearch, selectedCuisine, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      {/* Delivery Pincode Bar & Search */}
      <section className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            <MapPin className="w-4 h-4 text-brand-600" />
            <span className="text-stone-600">Delivering to</span>
            {editingPin ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!/^\d{6}$/.test(pinInput.trim())) {
                    setPinError("Enter a valid 6-digit pincode.");
                    return;
                  }
                  setPinError("");
                  setPincode(pinInput.trim());
                  setEditingPin(false);
                }}
                className="flex flex-col gap-1"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, ""));
                      setPinError("");
                    }}
                    className="w-28 rounded-lg border border-stone-300 px-2 py-1 text-sm"
                  />
                  <button type="submit" className="text-xs font-semibold text-brand-600 px-2 min-h-[44px]">
                    Save
                  </button>
                </div>
                {pinError && <p className="text-xs text-red-600">{pinError}</p>}
              </form>
            ) : (
              <>
                <strong className="text-stone-900">{pincode}</strong>
                <button
                  onClick={() => setEditingPin(true)}
                  className="text-xs font-semibold text-brand-600 hover:underline px-2 min-h-[44px]"
                >
                  Change
                </button>
              </>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search home kitchens or areas..."
            className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-2 text-sm min-h-[44px]"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {CUISINE_CHIPS.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCuisine(c)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap min-h-[44px] ${
                selectedCuisine === c
                  ? "bg-brand-600 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {/* Recommended for you rail */}
      {recs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-brand-600" />
            Recommended for you
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recs.map((d) => (
              <Link
                key={d.id}
                href={`/restaurant/${d.chef_id}`}
                className="min-w-[210px] bg-white rounded-2xl border border-stone-200 p-3.5 hover:shadow-sm shrink-0"
              >
                <p className="font-semibold text-stone-900 text-sm">{d.name}</p>
                <p className="text-xs text-stone-500 mt-0.5">{d.chefs.kitchen_name}</p>
                <p className="font-bold text-brand-700 text-sm mt-2">₹{d.price}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Restaurants Near You */}
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-stone-900">Restaurants near you</h2>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
            <p className="font-semibold text-red-800">{fetchError}</p>
            <button
              onClick={loadData}
              className="px-5 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold min-h-[44px]"
            >
              Retry
            </button>
          </div>
        ) : restaurants.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
            <p className="font-semibold text-stone-800">No kitchens found.</p>
            <p className="text-sm text-stone-500">Try another pincode or clear your search.</p>
            {(search || selectedCuisine !== "All") && (
              <button
                onClick={() => {
                  setSearch("");
                  setSelectedCuisine("All");
                }}
                className="px-4 py-2 rounded-xl bg-brand-50 text-brand-700 text-xs font-semibold min-h-[44px]"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {restaurants.map((r) => {
              const isOpen = r.is_open !== false;
              const eta = (r.prep_time_minutes || 20) + 10;
              const cardContent = (
                <div
                  className={`bg-white rounded-2xl border border-stone-200 overflow-hidden transition ${
                    isOpen ? "hover:shadow-md cursor-pointer" : "opacity-55 grayscale cursor-not-allowed"
                  }`}
                >
                  {r.cover_url ? (
                    <img src={r.cover_url} alt={r.kitchen_name} className="w-full h-40 object-cover" />
                  ) : (
                    <div className="w-full h-36 bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-brand-800 font-bold text-lg px-4 text-center">
                      {r.kitchen_name}
                    </div>
                  )}
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-stone-900">{r.kitchen_name}</h3>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                          isOpen ? "bg-emerald-50 text-emerald-700" : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {isOpen ? "Open" : "Closed"}
                      </span>
                    </div>

                    <p className="text-xs text-stone-500 truncate">
                      {(r.cuisines && r.cuisines.length > 0 ? r.cuisines : ["Home-cooked"]).join(", ")} • {r.area}
                    </p>

                    <div className="flex items-center justify-between text-xs text-stone-700 pt-1">
                      <span className="flex items-center gap-1 font-semibold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                        {r.rating_avg || "New"} ({r.rating_count})
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {eta} mins
                      </span>
                      <span>₹{r.price_for_two || 250} for two</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500">
                      <span>Delivery: ₹{r.delivery_fee ?? 30}</span>
                      {(r.min_order ?? 0) > 0 && <span>Min order: ₹{r.min_order}</span>}
                    </div>
                  </div>
                </div>
              );

              return isOpen ? (
                <Link key={r.id} href={`/restaurant/${r.id}`}>
                  {cardContent}
                </Link>
              ) : (
                <div key={r.id}>{cardContent}</div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
