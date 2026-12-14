"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Star, MapPin, Clock, ShoppingBag } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useCart, PENDING_CART_ITEM_KEY } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";
import { getKitchenCover, getDishImage } from "@/lib/foodImages";

interface DishReview {
  id: string;
  stars: number;
  review: string;
  created_at: string;
  dish_name?: string;
  customer_name: string;
}

interface Dish {
  id: string;
  chef_id: string;
  name: string;
  description: string;
  is_veg: boolean;
  price: number;
  stock_count: number;
  sold_out: boolean;
  photo_url: string;
  rating_avg?: number;
  rating_count?: number;
  reviews?: DishReview[];
}

interface CategoryGroup {
  id: string;
  name: string;
  dishes: Dish[];
}

interface Restaurant {
  id: string;
  kitchen_name: string;
  bio: string;
  area: string;
  pincode: string;
  rating_avg: number;
  rating_count: number;
  cover_url?: string;
  delivery_fee?: number;
  min_order?: number;
  prep_time_minutes?: number;
}

export default function RestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { items, addItem, replaceCartAndAdd, updateQty, kitchenName, totalCount, totalAmount } = useCart();
  const { showToast } = useToast();

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<CategoryGroup[]>([]);
  const [kitchenReviews, setKitchenReviews] = useState<DishReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [conflictDish, setConflictDish] = useState<Dish | null>(null);
  const [reviewDish, setReviewDish] = useState<Dish | null>(null);
  const [showStickyHeader, setShowStickyHeader] = useState(false);
  const [activeCatId, setActiveCatId] = useState<string>("");

  useEffect(() => {
    const onScroll = () => setShowStickyHeader(window.scrollY > 180);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    apiFetch<{ restaurant: Restaurant; categories: CategoryGroup[]; reviews?: DishReview[] }>(`/api/customer/restaurants/${id}`)
      .then((res) => {
        setRestaurant(res.restaurant);
        setCategories(res.categories);
        setKitchenReviews(res.reviews || []);
      })
      .catch((err) => showToast(err.message, "error"))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const getQty = (dishId: string) => items.find((i) => i.dish_id === dishId)?.qty || 0;

  const handleAdd = async (d: Dish) => {
    if (!restaurant) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      try {
        sessionStorage.setItem(
          PENDING_CART_ITEM_KEY,
          JSON.stringify({
            dish_id: d.id,
            name: d.name,
            price: Number(d.price),
            chef_id: restaurant.id,
            kitchen_name: restaurant.kitchen_name,
            delivery_fee: Number(restaurant.delivery_fee ?? 30),
          })
        );
      } catch {
        // ignore storage errors
      }
      showToast("Please sign in to add items to your cart.", "info");
      router.push(`/auth?next=/restaurant/${id}`);
      return;
    }
    const res = addItem({
      dish_id: d.id,
      name: d.name,
      price: Number(d.price),
      chef_id: restaurant.id,
      kitchen_name: restaurant.kitchen_name,
      delivery_fee: Number(restaurant.delivery_fee ?? 30),
    });
    if (res.conflict) setConflictDish(d);
    else showToast(`Added ${d.name} to cart.`, "success");
  };

  if (loading) return <ListSkeleton rows={5} />;
  if (!restaurant) {
    return (
      <div className="bg-white rounded-2xl border p-8 text-center">
        <p className="font-semibold">Restaurant not found.</p>
        <Link href="/" className="text-brand-600 text-sm mt-2 inline-block">
          Back to restaurants
        </Link>
      </div>
    );
  }

  const eta = (restaurant.prep_time_minutes || 20) + 10;
  const usedDishImgs = new Set<string>();

  return (
    <div className={`space-y-6 ${totalCount > 0 ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : "pb-24"}`}>
      {/* Sticky mobile header that fades in once cover scrolls away */}
      <div
        className={`md:hidden fixed top-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200 px-3 py-1.5 flex items-center justify-between transition-opacity duration-200 ${
          showStickyHeader ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <BackButton fallback="/" label="" />
        <span className="font-serif font-bold text-sm text-cocoa truncate px-2">{restaurant.kitchen_name}</span>
        <Link href="/cart" aria-label="View cart" className="min-h-[44px] min-w-[44px] flex items-center justify-center relative text-chilli">
          <ShoppingBag className="w-5 h-5" />
          {totalCount > 0 && (
            <span className="absolute top-1.5 right-1.5 bg-chilli text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {totalCount}
            </span>
          )}
        </Link>
      </div>
      {/* Banner with white circle BackButton */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-warm">
        <div className="relative w-full h-48">
          <Image
            src={restaurant.cover_url || getKitchenCover(restaurant.id)}
            alt={restaurant.kitchen_name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 800px"
          />
          <div className="absolute top-3 left-3 z-10">
            <BackButton
              fallback="/"
              label=""
              className="bg-white/95 shadow-sm rounded-full w-11 h-11 justify-center px-0"
            />
          </div>
        </div>
        <div className="p-5 space-y-2">
          <h1 className="font-serif text-2xl font-bold text-cocoa">{restaurant.kitchen_name}</h1>
          <p className="text-sm text-stone-600">{restaurant.bio}</p>
          <div className="flex flex-wrap items-center gap-4 text-xs text-stone-700 pt-1">
            <span className="flex items-center gap-1 font-semibold text-amber-600">
              <Star className="w-4 h-4 fill-amber-500" /> {restaurant.rating_avg || "New"} ({restaurant.rating_count})
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="w-4 h-4" /> {restaurant.area}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4" /> {eta} mins
            </span>
            <span>Min order: ₹{restaurant.min_order || 0}</span>
          </div>
        </div>
      </div>

      {/* Sticky Category Tabs with right-edge fade */}
      {categories.length > 0 && (
        <div className="sticky top-14 md:top-16 z-30 bg-stone-50/95 backdrop-blur py-2 border-b border-stone-200">
          <div className="relative">
            <div className="flex gap-2 overflow-x-auto scroll-px-4 pr-8 no-scrollbar">
              {categories.map((cat) => (
                <a
                  key={cat.id}
                  href={`#cat-${cat.id}`}
                  onClick={(e) => {
                    setActiveCatId(cat.id);
                    e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                  }}
                  className={`px-4 py-2 rounded-full border text-xs font-semibold whitespace-nowrap min-h-[44px] flex items-center shrink-0 ${
                    activeCatId === cat.id
                      ? "bg-cocoa text-white border-cocoa"
                      : "bg-white border-stone-200 text-stone-800"
                  }`}
                >
                  {cat.name} ({cat.dishes.length})
                </a>
              ))}
            </div>
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-stone-50 to-transparent" />
          </div>
        </div>
      )}

      {/* Menu by Category */}
      <div className="space-y-8">
        {categories.map((cat) => (
          <section key={cat.id} id={`cat-${cat.id}`} className="space-y-3">
            <h2 className="text-lg font-bold text-stone-900">{cat.name}</h2>
            <div className="space-y-3">
              {cat.dishes.map((d) => {
                const qty = getQty(d.id);
                const isSoldOut = d.sold_out || d.stock_count <= 0;
                return (
                  <div
                    key={d.id}
                    className={`bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between gap-4 ${
                      isSoldOut ? "opacity-60" : ""
                    }`}
                  >
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-3 h-3 rounded-sm border ${
                            d.is_veg ? "border-emerald-600 bg-emerald-600" : "border-red-600 bg-red-600"
                          }`}
                        />
                        <h3 className="font-bold text-stone-900">{d.name}</h3>
                      </div>
                      <p className="font-semibold text-sm text-stone-800">₹{d.price}</p>
                      {d.description && <p className="text-xs text-stone-500">{d.description}</p>}
                      <button
                        type="button"
                        onClick={() => setReviewDish(d)}
                        aria-label={`Read reviews for ${d.name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline min-h-[44px]"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {d.rating_count ? `${d.rating_avg} (${d.rating_count} reviews)` : "No reviews yet"}
                      </button>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-stone-200">
                        <Image
                          src={d.photo_url || getDishImage(d.id, d.name, cat.name, usedDishImgs, restaurant.cover_url)}
                          alt={d.name}
                          fill
                          className="object-cover"
                          sizes="96px"
                        />
                      </div>
                      {isSoldOut ? (
                        <span className="px-3 py-2 rounded-xl bg-stone-200 text-stone-600 text-xs font-bold min-h-[44px] flex items-center">
                          Sold Out
                        </span>
                      ) : qty > 0 ? (
                        <div className="flex items-center gap-2 bg-brand-50 border border-brand-200 rounded-xl px-1">
                          <button
                            onClick={() => updateQty(d.id, qty - 1)}
                            className="w-10 h-11 font-bold text-brand-700"
                          >
                            -
                          </button>
                          <span className="font-bold text-sm w-5 text-center">{qty}</span>
                          <button
                            onClick={() => updateQty(d.id, qty + 1)}
                            className="w-10 h-11 font-bold text-brand-700"
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleAdd(d)}
                          className="px-5 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 min-h-[44px]"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Kitchen Ratings & Reviews */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-cocoa">Ratings &amp; reviews</h2>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-curry/10 text-curry text-xs font-bold">
            <Star className="w-3.5 h-3.5 fill-curry" /> {restaurant.rating_avg || "New"} ({restaurant.rating_count})
          </span>
        </div>
        {kitchenReviews.length === 0 ? (
          <p className="text-sm text-stone-500">No reviews yet for this kitchen.</p>
        ) : (
          <div className="space-y-3">
            {kitchenReviews.map((r) => (
              <div key={r.id} className="p-3 rounded-xl bg-cream border border-stone-200 space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{r.customer_name} {r.dish_name ? `• ${r.dish_name}` : ""}</span>
                  <span className="text-turmeric">★ {r.stars}/5</span>
                </div>
                {r.review && <p className="text-sm text-stone-700">{r.review}</p>}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sticky Bottom Bar */}
      {totalCount > 0 && (
        <div className="fixed bottom-20 md:bottom-4 left-4 right-4 z-40 max-w-3xl mx-auto">
          <Link
            href="/cart"
            className="flex items-center justify-between bg-brand-600 text-white rounded-2xl px-5 py-3.5 shadow-lg hover:bg-brand-700 min-h-[52px]"
          >
            <span className="font-semibold text-sm">
              {totalCount} item{totalCount > 1 ? "s" : ""} • ₹{totalAmount.toFixed(2)}
            </span>
            <span className="flex items-center gap-1.5 font-bold text-sm">
              <ShoppingBag className="w-4 h-4" /> View Cart
            </span>
          </Link>
        </div>
      )}

      {/* Single-restaurant conflict modal */}
      {conflictDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Start a new order?</h3>
            <p className="text-sm text-stone-600">
              Your cart has items from <strong>{kitchenName}</strong>. Clear it and add {conflictDish.name}?
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConflictDish(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button
                onClick={() => {
                  replaceCartAndAdd({
                    dish_id: conflictDish.id,
                    name: conflictDish.name,
                    price: Number(conflictDish.price),
                    chef_id: restaurant.id,
                    kitchen_name: restaurant.kitchen_name,
                    delivery_fee: Number(restaurant.delivery_fee ?? 30),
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
      {/* Dish Reviews Modal */}
      {reviewDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-bold text-cocoa">{reviewDish.name}</h3>
                <p className="text-xs text-stone-600">
                  ★ {reviewDish.rating_avg || "0.0"} ({reviewDish.rating_count || 0} reviews)
                </p>
              </div>
              <button onClick={() => setReviewDish(null)} className="text-sm font-semibold text-stone-500 min-h-[44px] px-2">
                Close
              </button>
            </div>

            {reviewDish.reviews && reviewDish.reviews.length > 0 && (
              <div className="space-y-1.5 bg-cream rounded-xl p-3 border border-stone-200">
                {[5, 4, 3, 2, 1].map((star) => {
                  const cnt = reviewDish.reviews!.filter((r) => r.stars === star).length;
                  const pct = Math.round((cnt / reviewDish.reviews!.length) * 100);
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-6 font-semibold">{star}★</span>
                      <div className="flex-1 h-2 bg-stone-200 rounded-full overflow-hidden">
                        <div className="h-full bg-turmeric" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-6 text-right text-stone-500">{cnt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {!reviewDish.reviews || reviewDish.reviews.length === 0 ? (
              <p className="text-sm text-stone-500">No reviews yet for this dish.</p>
            ) : (
              <div className="space-y-3">
                {reviewDish.reviews.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-cream border border-stone-200 space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{r.customer_name}</span>
                      <span className="text-turmeric">★ {r.stars}/5</span>
                    </div>
                    {r.review && <p className="text-sm text-stone-700">{r.review}</p>}
                    <p className="text-[11px] text-stone-400">{new Date(r.created_at).toLocaleDateString()}</p>
                  </div>
                ))}
              </div>
            )}

            <Link
              href="/orders"
              className="w-full rounded-xl bg-chilli text-white text-sm font-semibold py-2.5 flex items-center justify-center min-h-[44px]"
            >
              Ordered this? Write a review
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
