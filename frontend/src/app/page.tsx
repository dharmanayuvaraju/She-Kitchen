"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Star, MapPin, Sparkles, Search, Clock, Utensils, ShieldCheck, Bike } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { CardSkeleton } from "@/components/Skeleton";
import { HERO_FOOD_IMAGES, getKitchenCover, getDishImage } from "@/lib/foodImages";

interface Restaurant {
  id: string;
  kitchen_name: string;
  bio: string;
  area: string;
  pincode: string;
  rating_avg: number;
  rating_count: number;
  cover_url?: string;
  avatar_url?: string;
  cuisines?: string[];
  is_open?: boolean;
  delivery_fee?: number | null;
  min_order?: number | null;
  prep_time_minutes?: number | null;
  price_for_two?: number | null;
}

interface DishCard {
  id: string;
  chef_id: string;
  name: string;
  price: number;
  photo_url?: string;
  category?: string;
  chefs: { id: string; kitchen_name: string };
}

const CUISINE_CHIPS = ["All", "South Indian", "Kerala", "North Indian", "Biryani", "Gujarati", "Snacks", "Sweets"];

export default function HomePage() {
  const { showToast } = useToast();
  const reduced = useReducedMotion();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [matchingDishes, setMatchingDishes] = useState<DishCard[]>([]);
  const [recs, setRecs] = useState<DishCard[]>([]);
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
            if (p?.pincode) {
              setPincode(p.pincode);
              setPinInput(p.pincode);
            }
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
      const restPromise = apiFetch<{ restaurants: Restaurant[] }>(`/api/customer/restaurants?${params.toString()}`);
      const dishSearchPromise = debouncedSearch.trim()
        ? apiFetch<{ dishes: DishCard[] }>(`/api/customer/browse?q=${encodeURIComponent(debouncedSearch.trim())}`)
        : Promise.resolve({ dishes: [] as DishCard[] });
      const recPromise = sessionData.session
        ? apiFetch<{ dishes: DishCard[] }>("/api/customer/recommendations")
        : Promise.resolve({ dishes: [] as DishCard[] });

      const [restRes, dishRes, recRes] = await Promise.all([restPromise, dishSearchPromise, recPromise]);
      setRestaurants(restRes.restaurants);
      setMatchingDishes(dishRes.dishes);
      setRecs(recRes.dishes);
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

  const usedCovers = new Set<string>();
  const usedDishImgs = new Set<string>();
  const isFiltering = Boolean(debouncedSearch.trim()) || selectedCuisine !== "All";

  return (
    <div className="space-y-10">
      {/* Handcrafted Hero */}
      <section className="relative rounded-3xl bg-white border border-stone-200/80 p-6 sm:p-8 shadow-warm bg-grain overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-turmeric/15 text-cocoa text-xs font-semibold">
              <Utensils className="w-3.5 h-3.5 text-chilli" /> Ghar ka khana, made fresh daily
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-cocoa leading-tight">
              Home-cooked meals, made by the women next door
            </h1>
            <p className="text-sm sm:text-base text-stone-600 max-w-lg">
              Verified neighbourhood kitchens cooking small-batch regional thalis, biryanis, and tiffins.
            </p>

            {/* Pincode & Search inside Hero */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <MapPin className="w-4 h-4 text-chilli" />
                <span className="text-stone-600">Delivering to</span>
                {editingPin ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!/^[1-9][0-9]{5}$/.test(pinInput.trim())) {
                        setPinError("Enter a valid 6-digit Indian pincode (cannot start with 0).");
                        return;
                      }
                      setPinError("");
                      setPincode(pinInput.trim());
                      setEditingPin(false);
                    }}
                    className="flex flex-col gap-1"
                  >
                    <div className="flex items-center gap-2">
                      <label htmlFor="hero-pincode" className="sr-only">Delivery pincode</label>
                      <input
                        id="hero-pincode"
                        type="text"
                        maxLength={6}
                        value={pinInput}
                        onChange={(e) => {
                          setPinInput(e.target.value.replace(/\D/g, ""));
                          setPinError("");
                        }}
                        className="w-28 rounded-lg border border-stone-300 px-2 py-1 text-sm"
                      />
                      <button type="submit" className="text-xs font-semibold text-chilli px-2 min-h-[44px]">
                        Save
                      </button>
                    </div>
                    {pinError && <p className="text-xs text-chilli">{pinError}</p>}
                  </form>
                ) : (
                  <>
                    <strong className="text-cocoa">{pincode}</strong>
                    <button
                      onClick={() => setEditingPin(true)}
                      className="text-xs font-semibold text-chilli hover:underline px-2 min-h-[44px]"
                    >
                      Change
                    </button>
                  </>
                )}
              </div>

              <form
                id="search-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  setDebouncedSearch(search);
                }}
                className="relative"
              >
                <label htmlFor="home-search" className="sr-only">Search kitchens or dishes</label>
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="home-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search kitchens, areas, or dishes (e.g. biryani)..."
                  className="w-full rounded-xl border border-stone-300 bg-cream/60 pl-10 pr-4 py-2.5 text-sm min-h-[44px] focus:border-chilli focus:outline-none"
                />
              </form>
            </div>
          </div>

          <div className="md:col-span-5 grid grid-cols-2 gap-3">
            <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden shadow-sm">
              <Image
                src={HERO_FOOD_IMAGES[0]}
                alt="Traditional home-cooked meal"
                fill
                className="object-cover"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            </div>
            <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden shadow-sm mt-4">
              <Image
                src={HERO_FOOD_IMAGES[1]}
                alt="Freshly prepared home dishes"
                fill
                className="object-cover"
                sizes="(max-width: 768px) 50vw, 25vw"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Cuisine Chips with animated active pill & right-edge fade */}
      <div className="relative">
        <div className="flex gap-2 overflow-x-auto pb-1 scroll-px-4 pr-8 no-scrollbar">
          {CUISINE_CHIPS.map((c) => {
            const active = selectedCuisine === c;
            return (
              <button
                key={c}
                onClick={(e) => {
                  setSelectedCuisine(c);
                  e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                }}
                className={`relative px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap min-h-[44px] transition shrink-0 ${
                  active ? "text-white" : "bg-white border border-stone-200 text-cocoa hover:border-turmeric"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-cuisine-pill"
                    transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-chilli -z-0"
                  />
                )}
                <span className="relative z-10">{c}</span>
              </button>
            );
          })}
        </div>
        <div className="pointer-events-none absolute right-0 top-0 bottom-1 w-8 bg-gradient-to-l from-cream to-transparent" />
      </div>

      {/* Dishes matching search */}
      {debouncedSearch.trim() && matchingDishes.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-bold text-cocoa">
            Dishes matching &apos;{debouncedSearch.trim()}&apos;
          </h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {matchingDishes.map((d) => (
              <Link
                key={d.id}
                href={`/restaurant/${d.chef_id}`}
                className="min-w-[200px] bg-white rounded-2xl border border-stone-200 overflow-hidden hover:shadow-warm transition shrink-0"
              >
                <div className="relative h-28 w-full">
                  <Image
                    src={d.photo_url || getDishImage(d.id, d.name, d.category, usedDishImgs)}
                    alt={d.name}
                    fill
                    className="object-cover"
                    sizes="200px"
                  />
                </div>
                <div className="p-3">
                  <p className="font-semibold text-cocoa text-sm truncate">{d.name}</p>
                  <p className="text-xs text-stone-500 truncate">{d.chefs.kitchen_name}</p>
                  <p className="font-bold text-chilli text-sm mt-1">₹{d.price}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* What's cooking today (Recommended rail) */}
      {!isFiltering && recs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-bold flex items-center gap-2 text-cocoa">
            <Sparkles className="w-5 h-5 text-turmeric" />
            What&apos;s cooking today
          </h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {recs.map((d) => (
              <Link
                key={d.id}
                href={`/restaurant/${d.chef_id}`}
                className="min-w-[200px] bg-white rounded-2xl border border-stone-200 overflow-hidden hover:shadow-warm transition shrink-0"
              >
                <div className="relative h-28 w-full">
                  <Image
                    src={d.photo_url || getDishImage(d.id, d.name, d.category, usedDishImgs)}
                    alt={d.name}
                    fill
                    className="object-cover"
                    sizes="200px"
                  />
                </div>
                <div className="p-3">
                  <p className="font-semibold text-cocoa text-sm truncate">{d.name}</p>
                  <p className="text-xs text-stone-500 truncate">{d.chefs.kitchen_name}</p>
                  <p className="font-bold text-chilli text-sm mt-1">₹{d.price}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Restaurants Near You */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-bold text-cocoa">Kitchens near you</h2>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        ) : fetchError ? (
          <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
            <p className="font-semibold text-chilli">{fetchError}</p>
            <button
              onClick={loadData}
              className="px-5 py-2 rounded-xl bg-chilli text-white text-sm font-semibold min-h-[44px]"
            >
              Retry
            </button>
          </div>
        ) : restaurants.length === 0 && matchingDishes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3">
            <svg viewBox="0 0 64 64" className="w-14 h-14 mx-auto text-stone-300" fill="none">
              <circle cx="32" cy="32" r="24" stroke="currentColor" strokeWidth="3" />
              <circle cx="32" cy="32" r="14" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
            </svg>
            <p className="font-serif text-lg font-bold text-cocoa">
              {debouncedSearch.trim()
                ? `No kitchens or dishes found for '${debouncedSearch.trim()}'`
                : selectedCuisine === "All"
                ? "We're not in your area yet"
                : `No kitchens found for ${selectedCuisine}`}
            </p>
            <p className="text-sm text-stone-500">Try another pincode or clear your search filters.</p>
            {isFiltering && (
              <button
                onClick={() => {
                  setSearch("");
                  setDebouncedSearch("");
                  setSelectedCuisine("All");
                }}
                className="px-4 py-2 rounded-xl bg-chilli/10 text-chilli text-xs font-semibold min-h-[44px]"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {restaurants.map((r, idx) => {
              const isOpen = r.is_open !== false;
              const eta = r.prep_time_minutes != null ? r.prep_time_minutes + 10 : null;
              const coverSrc = r.cover_url || getKitchenCover(r.id, r.cuisines, usedCovers);
              const cardContent = (
                <motion.div
                  initial={reduced ? undefined : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.2) }}
                  whileHover={isOpen && !reduced ? { y: -3 } : undefined}
                  whileTap={isOpen && !reduced ? { scale: 0.98 } : undefined}
                  className={`bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-warm transition ${
                    isOpen ? "cursor-pointer" : "opacity-55 grayscale cursor-not-allowed"
                  }`}
                >
                  <div className="relative h-44 w-full">
                    <Image
                      src={coverSrc}
                      alt={r.kitchen_name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                    <span
                      className={`absolute top-3 right-3 text-xs px-2.5 py-1 rounded-full font-semibold shadow-sm ${
                        isOpen ? "bg-curry text-white" : "bg-stone-800/80 text-white"
                      }`}
                    >
                      {isOpen ? "Open" : "Closed"}
                    </span>
                  </div>
                  <div className="p-4 space-y-2">
                    <h3 className="font-serif text-lg font-bold text-cocoa truncate">{r.kitchen_name}</h3>
                    <p className="text-xs text-stone-500 truncate">
                      {(r.cuisines && r.cuisines.length > 0 ? r.cuisines : ["Home-cooked"]).join(", ")} • {r.area}
                    </p>
                    <div className="flex items-center justify-between text-xs text-stone-700 pt-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-curry/10 text-curry font-bold">
                        <Star className="w-3.5 h-3.5 fill-curry" />
                        {r.rating_avg || "New"} ({r.rating_count})
                      </span>
                      {eta !== null && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-stone-400" /> {eta} mins
                        </span>
                      )}
                      {r.price_for_two != null && <span>₹{r.price_for_two} for two</span>}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-stone-100">
                      <span>Delivery: {r.delivery_fee === 0 ? "Free" : `₹${r.delivery_fee}`}</span>
                      {(r.min_order ?? 0) > 0 && <span>Min order: ₹{r.min_order}</span>}
                    </div>
                  </div>
                </motion.div>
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

      {/* Meet our home chefs (hidden while searching/filtering) */}
      {!isFiltering && restaurants.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-xl font-bold text-cocoa">Meet our home chefs</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {restaurants.map((r) => (
              <Link
                key={r.id}
                href={`/restaurant/${r.id}`}
                className="min-w-[160px] bg-white rounded-2xl border border-stone-200 p-4 flex flex-col items-center text-center gap-2 hover:shadow-warm shrink-0"
              >
                {r.avatar_url ? (
                  <div className="relative w-14 h-14 rounded-full overflow-hidden border border-stone-200">
                    <Image src={r.avatar_url} alt={r.kitchen_name} fill className="object-cover" sizes="56px" />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-full bg-turmeric/20 border-2 border-turmeric/40 text-cocoa font-serif font-bold text-lg flex items-center justify-center bg-grain">
                    {r.kitchen_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <p className="font-semibold text-xs text-cocoa line-clamp-1">{r.kitchen_name}</p>
                <p className="text-[11px] text-stone-500">{r.area}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-8 space-y-5">
        <h2 className="font-serif text-xl font-bold text-cocoa text-center">How SheKitchen works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center">
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-turmeric/15 text-cocoa mx-auto flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-curry" />
            </div>
            <h3 className="font-semibold text-sm text-cocoa">1. FSSAI-verified kitchens</h3>
            <p className="text-xs text-stone-500">Every home chef is verified before their kitchen goes live.</p>
          </div>
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-chilli/10 text-chilli mx-auto flex items-center justify-center">
              <Utensils className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-sm text-cocoa">2. Cooked fresh to order</h3>
            <p className="text-xs text-stone-500">Small-batch home meals prepared with clean ingredients.</p>
          </div>
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-curry/10 text-curry mx-auto flex items-center justify-center">
              <Bike className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-sm text-cocoa">3. Tracked to your door</h3>
            <p className="text-xs text-stone-500">Live kitchen status updates from stove to doorstep.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
