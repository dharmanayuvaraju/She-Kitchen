"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Star, Phone, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";

const STEPS = [
  { key: "placed", label: "Placed" },
  { key: "accepted", label: "Accepted" },
  { key: "preparing", label: "Preparing" },
  { key: "out_for_delivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

interface OrderDetail {
  id: string;
  status: string;
  rejection_reason?: string;
  total_amount: number;
  eta_minutes?: number;
  placed_at: string;
  chefs?: { kitchen_name: string; area: string; profiles?: { phone?: string } };
  order_items: { id: string; dish_id: string; dish_name_snapshot: string; price_snapshot: number; qty: number }[];
}

interface HistoryEntry {
  id: string;
  status: string;
  note: string;
  created_at: string;
}

interface Rating {
  id: string;
  dish_id: string;
  stars: number;
  review: string;
}

export default function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDishId, setSelectedDishId] = useState("");
  const [stars, setStars] = useState(5);
  const [review, setReview] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);

  const loadOrder = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.replace(`/auth?next=/orders/${id}`);
      return;
    }
    try {
      const res = await apiFetch<{ order: OrderDetail; history: HistoryEntry[]; ratings: Rating[] }>(
        `/api/customer/orders/${id}`
      );
      setOrder(res.order);
      setHistory(res.history || []);
      setRatings(res.ratings || []);
      if (res.order.order_items.length > 0 && !selectedDishId) {
        setSelectedDishId(res.order.order_items[0].dish_id);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Order not found.", "error");
    } finally {
      setLoading(false);
    }
  }, [id, router, selectedDishId, showToast]);

  useEffect(() => {
    loadOrder();

    const channel = supabase
      .channel(`order-history-${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "order_status_history",
          filter: `order_id=eq.${id}`,
        },
        (payload) => {
          const entry = payload.new as HistoryEntry;
          setHistory((prev) => [...prev, entry]);
          setOrder((prev) => (prev ? { ...prev, status: entry.status } : prev));
          showToast(`Order status: ${entry.status.replace(/_/g, " ")}`, "info");
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadOrder, showToast]);

  const handleRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !selectedDishId) return;
    setSubmittingRating(true);
    try {
      const res = await apiFetch<{ rating: Rating }>("/api/customer/ratings", {
        method: "POST",
        body: JSON.stringify({
          order_id: order.id,
          dish_id: selectedDishId,
          stars,
          review: review.trim(),
        }),
      });
      const nextRatings = [...ratings, res.rating];
      setRatings(nextRatings);
      const nextUnrated = order.order_items.find(
        (i) => !nextRatings.some((r) => r.dish_id === i.dish_id)
      );
      setSelectedDishId(nextUnrated ? nextUnrated.dish_id : "");
      setReview("");
      showToast("Thank you for your review!", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not submit review.", "error");
    } finally {
      setSubmittingRating(false);
    }
  };

  if (loading) return <ListSkeleton rows={3} />;
  if (!order) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center">
        <p className="font-semibold text-stone-800">Order not found.</p>
        <Link href="/orders" className="text-brand-600 text-sm mt-2 inline-block">
          Back to my orders
        </Link>
      </div>
    );
  }

  const currentIdx = STEPS.findIndex((s) => s.key === order.status);
  const progressPct = currentIdx >= 0 ? Math.min(100, Math.round((currentIdx / (STEPS.length - 1)) * 100)) : 0;
  const kitchenPhone = order.chefs?.profiles?.phone || "";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback="/orders" label="Back" />
        <span className="font-serif font-bold text-sm text-cocoa truncate px-2">Order #{order.id.slice(0, 8)}</span>
        <Link href="/cart" aria-label="View cart" className="min-h-[44px] min-w-[44px] flex items-center justify-center text-chilli text-xs font-bold">
          Cart
        </Link>
      </div>
      <div className="hidden md:block">
        <BackButton fallback="/orders" label="My Orders" />
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-stone-900">{order.chefs?.kitchen_name}</h1>
            <p className="text-xs text-stone-500">
              Order #{order.id.slice(0, 8)} • ETA ~{order.eta_minutes || 30} mins
            </p>
          </div>
          {kitchenPhone && (
            <a
              href={`tel:${kitchenPhone}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold hover:bg-stone-50 min-h-[44px]"
            >
              <Phone className="w-3.5 h-3.5 text-brand-600" /> Call Kitchen
            </a>
          )}
        </div>

        {/* Live Status Stepper */}
        {order.status === "rejected" || order.status === "cancelled" ? (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            <p className="font-semibold capitalize">Order {order.status}</p>
            {order.rejection_reason && <p className="mt-1">Reason: {order.rejection_reason}</p>}
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-2 pt-2">
            {STEPS.map((step, idx) => {
              const done = idx <= currentIdx;
              return (
                <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${
                      done ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-500"
                    }`}
                  >
                    {done ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-4 h-4" />}
                  </div>
                  <span className={`text-[11px] leading-tight ${done ? "font-semibold text-stone-900" : "text-stone-400"}`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Simulated Map Panel */}
        <div className="rounded-xl bg-stone-100 border border-stone-200 p-4 space-y-2">
          <div className="flex justify-between text-xs font-semibold text-stone-700">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-brand-600" /> {order.chefs?.kitchen_name}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Your Location
            </span>
          </div>
          <div className="relative h-3 bg-stone-300 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand-600 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-[11px] text-stone-500 text-center">
            {order.status === "delivered"
              ? "Delivered!"
              : order.status === "out_for_delivery"
              ? "Delivery partner is on the way"
              : "Kitchen is preparing your meal"}
          </p>
        </div>

        {/* Status History */}
        {history.length > 0 && (
          <div className="text-xs text-stone-500 space-y-1 border-t border-stone-100 pt-3">
            {history.map((h) => (
              <div key={h.id} className="flex justify-between">
                <span className="capitalize">{h.status.replace(/_/g, " ")}</span>
                <span>{new Date(h.created_at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        )}

        {/* Items */}
        <div className="border-t border-stone-100 pt-4 space-y-2">
          {order.order_items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>
                {item.dish_name_snapshot} × {item.qty}
              </span>
              <span className="font-medium">₹{(item.price_snapshot * item.qty).toFixed(2)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold pt-2 border-t border-stone-100">
            <span>Total</span>
            <span>₹{order.total_amount}</span>
          </div>
        </div>
      </div>

      {/* Rate & Review after delivery */}
      {order.status === "delivered" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
          <h2 className="text-lg font-bold">Rate your dishes</h2>
          {ratings.length > 0 && (
            <div className="space-y-2">
              {ratings.map((r) => {
                const dName = order.order_items.find((i) => i.dish_id === r.dish_id)?.dish_name_snapshot || "Dish";
                return (
                  <div key={r.id} className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm">
                    <p className="font-semibold text-emerald-900">{dName}: {r.stars}/5 ★</p>
                    {r.review && <p className="text-emerald-800 mt-0.5">{r.review}</p>}
                  </div>
                );
              })}
            </div>
          )}
          {order.order_items.some((i) => !ratings.some((r) => r.dish_id === i.dish_id)) && (
            <form onSubmit={handleRate} className="space-y-4">
              <div>
                <label htmlFor="rate-dish" className="block text-sm font-medium text-stone-700 mb-1">
                  Select Dish
                </label>
                <select
                  id="rate-dish"
                  value={selectedDishId}
                  onChange={(e) => setSelectedDishId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                >
                  {order.order_items
                    .filter((i) => !ratings.some((r) => r.dish_id === i.dish_id))
                    .map((i) => (
                      <option key={i.dish_id} value={i.dish_id}>
                        {i.dish_name_snapshot}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStars(s)}
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center ${
                      s <= stars ? "bg-amber-50 border-amber-400 text-amber-600" : "border-stone-200 text-stone-400"
                    }`}
                  >
                    <Star className={`w-5 h-5 ${s <= stars ? "fill-amber-500" : ""}`} />
                  </button>
                ))}
              </div>
              <textarea
                value={review}
                onChange={(e) => setReview(e.target.value)}
                rows={2}
                placeholder="How was the food? (optional)"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={submittingRating}
                className="px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm hover:bg-brand-700 min-h-[44px]"
              >
                {submittingRating ? "Submitting..." : "Submit Review"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
