"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Star, MapPin, Sparkles, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { CardSkeleton } from "@/components/Skeleton";

interface Dish {
  id: string;
  chef_id: string;
  name: string;
  description: string;
  category: string;
  is_veg: boolean;
  price: number;
  quantity_available: number;
  photo_url: string;
  chefs: {
    id: string;
    kitchen_name: string;
    area: string;
    pincode: string;
    rating_avg: number;
    rating_count: number;
  };
}

interface RecMetrics {
  cf_precision_at_5: number;
  baseline_precision_at_5: number;
  beats_baseline: boolean;
  eval_summary: string;
}

export default function HomePage() {
  const { addItem, replaceCartAndAdd, kitchenName } = useCart();
  const { showToast } = useToast();

  const [dishes, setDishes] = useState<Dish[]>([]);
  const [recs, setRecs] = useState<Dish[]>([]);
  const [recMetrics, setRecMetrics] = useState<RecMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [areaFilter, setAreaFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [vegFilter, setVegFilter] = useState<"all" | "veg" | "nonveg">("all");
  const [conflictDish, setConflictDish] = useState<Dish | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) {
        const params = new URLSearchParams();
        if (areaFilter) params.set("area", areaFilter);
        if (categoryFilter) params.set("category", categoryFilter);
        if (vegFilter === "veg") params.set("is_veg", "true");
        if (vegFilter === "nonveg") params.set("is_veg", "false");

        const [browseRes, recRes] = await Promise.all([
          apiFetch<{ dishes: Dish[] }>(`/api/customer/browse?${params.toString()}`),
          apiFetch<{ dishes: Dish[]; metrics: RecMetrics }>("/api/customer/recommendations"),
        ]);
        setDishes(browseRes.dishes);
        setRecs(recRes.dishes);
        setRecMetrics(recRes.metrics);
      } else {
        // Public browse via Supabase anon RLS
        let q = supabase
          .from("dishes")
          .select("*, chefs!inner(id, kitchen_name, area, pincode, rating_avg, rating_count, status)")
          .eq("is_available", true)
          .eq("chefs.status", "approved");
        if (categoryFilter) q = q.eq("category", categoryFilter);
        if (vegFilter === "veg") q = q.eq("is_veg", true);
        if (vegFilter === "nonveg") q = q.eq("is_veg", false);
        const { data } = await q;
        setDishes((data as Dish[]) || []);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load dishes.", "error");
    } finally {
      setLoading(false);
    }
  }, [areaFilter, categoryFilter, vegFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdd = (d: Dish) => {
    const res = addItem({
      dish_id: d.id,
      name: d.name,
      price: Number(d.price),
      chef_id: d.chef_id,
      kitchen_name: d.chefs.kitchen_name,
    });
    if (res.conflict) {
      setConflictDish(d);
    } else {
      showToast(`Added ${d.name} to cart.`, "success");
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="rounded-2xl bg-gradient-to-r from-brand-600 to-amber-500 text-white p-6 sm:p-8 shadow-sm">
        <h1 className="text-2xl sm:text-3xl font-bold">Fresh home-cooked meals near you</h1>
        <p className="text-brand-50 mt-1 text-sm sm:text-base max-w-xl">
          Made daily by verified women home-chefs in your neighborhood. Cash on delivery.
        </p>
      </section>

      {/* Recommended for you rail */}
      {recs.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-600" />
              Recommended for you
            </h2>
            {recMetrics && (
              <span className="text-xs text-stone-500">
                CF Precision@5: {recMetrics.cf_precision_at_5} vs Baseline: {recMetrics.baseline_precision_at_5}
              </span>
            )}
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {recs.map((d) => (
              <div
                key={d.id}
                className="min-w-[240px] max-w-[240px] bg-white rounded-2xl border border-stone-200 p-3 flex flex-col justify-between shrink-0"
              >
                <div>
                  <Link href={`/dishes/${d.id}`} className="font-semibold text-stone-900 hover:text-brand-600 block">
                    {d.name}
                  </Link>
                  <p className="text-xs text-stone-500 mt-0.5">{d.chefs.kitchen_name}</p>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-bold text-stone-900">₹{d.price}</span>
                  <button
                    onClick={() => handleAdd(d)}
                    className="px-3 py-1.5 rounded-xl bg-brand-50 text-brand-700 font-medium text-sm hover:bg-brand-100 min-h-[44px] flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filters */}
      <section className="flex flex-wrap gap-3 items-center bg-white p-4 rounded-2xl border border-stone-200">
        <select
          value={vegFilter}
          onChange={(e) => setVegFilter(e.target.value as "all" | "veg" | "nonveg")}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="all">All (Veg & Non-Veg)</option>
          <option value="veg">Pure Veg</option>
          <option value="nonveg">Non-Veg</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
        >
          <option value="">All Categories</option>
          <option value="Thali">Thali</option>
          <option value="Biryani">Biryani</option>
          <option value="Breakfast">Breakfast</option>
          <option value="Curry">Curry</option>
          <option value="Rice">Rice</option>
          <option value="Snacks">Snacks</option>
          <option value="Sweets">Sweets</option>
        </select>

        <input
          type="text"
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          placeholder="Filter by area (e.g. Indiranagar)"
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm flex-1 min-w-[180px] min-h-[44px]"
        />
      </section>

      {/* Dish Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : dishes.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-stone-200">
          <p className="text-stone-700 font-medium">No dishes match your current filters.</p>
          <p className="text-sm text-stone-500 mt-1">Try clearing the area or category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {dishes.map((d) => (
            <div
              key={d.id}
              className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between hover:shadow-sm transition"
            >
              <div>
                {d.photo_url ? (
                  <img
                    src={d.photo_url}
                    alt={d.name}
                    className="w-full h-40 object-cover rounded-xl mb-3"
                  />
                ) : (
                  <div className="w-full h-32 rounded-xl bg-amber-50 flex items-center justify-center text-brand-700 font-semibold text-sm mb-3">
                    {d.category}
                  </div>
                )}
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/dishes/${d.id}`} className="font-bold text-stone-900 hover:text-brand-600">
                    {d.name}
                  </Link>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
                      d.is_veg ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                    }`}
                  >
                    {d.is_veg ? "Veg" : "Non-Veg"}
                  </span>
                </div>
                <p className="text-xs text-stone-600 mt-1 line-clamp-2">{d.description}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-stone-500">
                  <span className="font-medium text-stone-700">{d.chefs.kitchen_name}</span>
                  <span>•</span>
                  <span className="flex items-center gap-0.5">
                    <MapPin className="w-3.5 h-3.5" /> {d.chefs.area}
                  </span>
                  {d.chefs.rating_count > 0 && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-0.5 text-amber-600 font-medium">
                        <Star className="w-3.5 h-3.5 fill-amber-500" /> {d.chefs.rating_avg}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between pt-3 border-t border-stone-100">
                <span className="text-base font-bold text-stone-900">₹{d.price}</span>
                <button
                  onClick={() => handleAdd(d)}
                  disabled={d.quantity_available <= 0}
                  className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-40 min-h-[44px]"
                >
                  {d.quantity_available > 0 ? "Add to Cart" : "Sold Out"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Single-chef cart conflict modal */}
      {conflictDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-stone-900">Start a new order?</h3>
            <p className="text-sm text-stone-600">
              Your cart already has items from <strong>{kitchenName}</strong>. You can only order from one kitchen at a time.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConflictDish(null)}
                className="flex-1 rounded-xl border border-stone-300 py-2 text-sm font-medium min-h-[44px]"
              >
                Keep Current
              </button>
              <button
                onClick={() => {
                  replaceCartAndAdd({
                    dish_id: conflictDish.id,
                    name: conflictDish.name,
                    price: Number(conflictDish.price),
                    chef_id: conflictDish.chef_id,
                    kitchen_name: conflictDish.chefs.kitchen_name,
                  });
                  showToast(`Started new order with ${conflictDish.name}.`, "success");
                  setConflictDish(null);
                }}
                className="flex-1 rounded-xl bg-brand-600 text-white py-2 text-sm font-semibold min-h-[44px]"
              >
                Start New Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
