"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Star, ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";

const STEPS = ["placed", "accepted", "preparing", "ready", "delivered"];

interface OrderDetail {
  id: string;
  status: string;
  rejection_reason?: string;
  total_amount: number;
  delivery_address: string;
  delivery_area: string;
  pincode: string;
  placed_at: string;
  chefs?: { kitchen_name: string; area: string };
  order_items: { id: string; dish_id: string; dish_name_snapshot: string; price_snapshot: number; qty: number }[];
}

interface Rating {
  id: string;
  stars: number;
  review: string;
}

export default function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [rating, setRating] = useState<Rating | null>(null);
  const [loading, setLoading] = useState(true);

  const [stars, setStars] = useState(5);
  const [review, setReview] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await apiFetch<{ order: OrderDetail; rating: Rating | null }>(
        `/api/customer/orders/${id}`
      );
      setOrder(res.order);
      setRating(res.rating);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Order not found.", "error");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadOrder();

    // Realtime subscription on this specific order row (no polling)
    const channel = supabase
      .channel(`order-${id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${id}`,
        },
        (payload) => {
          setOrder((prev) => (prev ? { ...prev, ...(payload.new as Partial<OrderDetail>) } : prev));
          showToast(`Order status updated to ${(payload.new as { status: string }).status}.`, "info");
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadOrder, showToast]);

  const handleRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || order.order_items.length === 0) return;
    setSubmittingRating(true);
    try {
      const res = await apiFetch<{ rating: Rating }>("/api/customer/ratings", {
        method: "POST",
        body: JSON.stringify({
          order_id: order.id,
          dish_id: order.order_items[0].dish_id,
          stars,
          review: review.trim(),
        }),
      });
      setRating(res.rating);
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

  const currentIdx = STEPS.indexOf(order.status);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-stone-900 min-h-[44px]">
        <ArrowLeft className="w-4 h-4" /> Back to orders
      </Link>

      <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-stone-900">{order.chefs?.kitchen_name}</h1>
            <p className="text-xs text-stone-500">Order #{order.id.slice(0, 8)}</p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-brand-50 text-brand-700 capitalize">
            {order.status}
          </span>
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
                <div key={step} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${
                      done ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-500"
                    }`}
                  >
                    {done ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-4 h-4" />}
                  </div>
                  <span className={`text-xs capitalize ${done ? "font-semibold text-stone-900" : "text-stone-400"}`}>
                    {step}
                  </span>
                </div>
              );
            })}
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
            <span>Total (Cash on Delivery)</span>
            <span>₹{order.total_amount}</span>
          </div>
        </div>
      </div>

      {/* Rate & Review after delivery */}
      {order.status === "delivered" && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
          <h2 className="text-lg font-bold">Rate your meal</h2>
          {rating ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm">
              <p className="font-semibold text-emerald-900">You rated this order {rating.stars}/5 ★</p>
              {rating.review && <p className="text-emerald-800 mt-1">{rating.review}</p>}
            </div>
          ) : (
            <form onSubmit={handleRate} className="space-y-4">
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
