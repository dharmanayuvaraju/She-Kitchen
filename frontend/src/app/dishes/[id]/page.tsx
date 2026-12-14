"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Star, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useCart, PENDING_CART_ITEM_KEY } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { CardSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";
import { getDishImage } from "@/lib/foodImages";

interface DishDetail {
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
    bio: string;
    area: string;
    pincode: string;
    rating_avg: number;
    rating_count: number;
    delivery_fee?: number;
  };
}

interface Review {
  id: string;
  stars: number;
  review: string;
  created_at: string;
  profiles?: { full_name: string };
}

export default function DishDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { addItem, replaceCartAndAdd, kitchenName } = useCart();
  const { showToast } = useToast();

  const [dish, setDish] = useState<DishDetail | null>(null);
  const [otherDishes, setOtherDishes] = useState<DishDetail[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [conflictDish, setConflictDish] = useState<DishDetail | null>(null);

  useEffect(() => {
    apiFetch<{ dish: DishDetail; other_dishes: DishDetail[]; reviews: Review[] }>(
      `/api/customer/dishes/${id}`
    )
      .then((res) => {
        setDish(res.dish);
        setOtherDishes(res.other_dishes);
        setReviews(res.reviews);
      })
      .catch((err) => showToast(err.message, "error"))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const handleAdd = async (d: DishDetail) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      try {
        sessionStorage.setItem(
          PENDING_CART_ITEM_KEY,
          JSON.stringify({
            dish_id: d.id,
            name: d.name,
            price: Number(d.price),
            chef_id: d.chef_id,
            kitchen_name: dish?.chefs.kitchen_name || "Kitchen",
            delivery_fee: Number(dish?.chefs.delivery_fee ?? 30),
          })
        );
      } catch {
        // ignore storage errors
      }
      showToast("Please sign in to add items to your cart.", "info");
      router.push(`/auth?next=/dishes/${id}`);
      return;
    }
    const res = addItem({
      dish_id: d.id,
      name: d.name,
      price: Number(d.price),
      chef_id: d.chef_id,
      kitchen_name: dish?.chefs.kitchen_name || "Kitchen",
      delivery_fee: Number(dish?.chefs.delivery_fee ?? 30),
    });
    if (res.conflict) setConflictDish(d);
    else showToast(`Added ${d.name} to cart.`, "success");
  };

  if (loading) return <CardSkeleton />;
  if (!dish) {
    return (
      <div className="bg-white rounded-2xl p-8 text-center border border-stone-200">
        <p className="font-semibold text-stone-800">Dish not found.</p>
        <Link href="/" className="text-brand-600 text-sm mt-2 inline-block">
          Back to browse
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback="/" label="Back" />
        <span className="font-serif font-bold text-sm text-cocoa truncate px-2">{dish.name}</span>
        <Link href="/cart" aria-label="View cart" className="min-h-[44px] min-w-[44px] flex items-center justify-center text-chilli text-xs font-bold">
          Cart
        </Link>
      </div>
      <div className="hidden md:block">
        <BackButton fallback="/" label="Back" />
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="relative w-full h-64 rounded-xl overflow-hidden">
          <Image
            src={dish.photo_url || getDishImage(dish.id, dish.name, dish.category)}
            alt={dish.name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 400px"
          />
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                  dish.is_veg ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                }`}
              >
                {dish.is_veg ? "Pure Veg" : "Non-Veg"}
              </span>
              <span className="text-xs text-stone-500">{dish.category}</span>
            </div>
            <h1 className="text-2xl font-bold text-stone-900 mt-2">{dish.name}</h1>
            <p className="text-stone-600 text-sm mt-2">{dish.description}</p>

            <div className="mt-4 p-3 rounded-xl bg-stone-50 border border-stone-200">
              <p className="font-semibold text-stone-900">{dish.chefs.kitchen_name}</p>
              <p className="text-xs text-stone-600 mt-0.5">{dish.chefs.bio}</p>
              <div className="flex items-center gap-3 mt-2 text-xs text-stone-600">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {dish.chefs.area} ({dish.chefs.pincode})
                </span>
                <span className="flex items-center gap-1 text-amber-600 font-medium">
                  <Star className="w-3.5 h-3.5 fill-amber-500" /> {dish.chefs.rating_avg} ({dish.chefs.rating_count} ratings)
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-stone-100">
            <div>
              <span className="text-2xl font-bold text-stone-900">₹{dish.price}</span>
              <p className="text-xs text-stone-500">{dish.quantity_available} portions left</p>
            </div>
            <button
              onClick={() => handleAdd(dish)}
              disabled={dish.quantity_available <= 0}
              className="px-6 py-3 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-40 min-h-[44px]"
            >
              {dish.quantity_available > 0 ? "Add to Cart" : "Sold Out"}
            </button>
          </div>
        </div>
      </div>

      {/* Other dishes from this chef */}
      {otherDishes.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">More from {dish.chefs.kitchen_name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {otherDishes.map((od) => (
              <Link
                key={od.id}
                href={`/dishes/${od.id}`}
                className="bg-white rounded-2xl border border-stone-200 p-4 hover:shadow-sm transition flex justify-between items-center"
              >
                <div>
                  <p className="font-semibold text-stone-900">{od.name}</p>
                  <p className="text-xs text-stone-500">{od.category}</p>
                </div>
                <span className="font-bold text-stone-900">₹{od.price}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Customer Reviews</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-stone-500 bg-white p-4 rounded-xl border border-stone-200">
            No reviews yet for this dish.
          </p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="bg-white p-4 rounded-xl border border-stone-200">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm">{r.profiles?.full_name || "Customer"}</span>
                  <span className="text-amber-600 text-sm font-semibold">★ {r.stars}/5</span>
                </div>
                {r.review && <p className="text-sm text-stone-600 mt-1">{r.review}</p>}
              </div>
            ))}
          </div>
        )}
      </section>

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
                    chef_id: conflictDish.chef_id,
                    kitchen_name: dish.chefs.kitchen_name,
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
