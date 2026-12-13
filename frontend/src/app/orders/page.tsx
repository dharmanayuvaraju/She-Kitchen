"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";

interface OrderSummary {
  id: string;
  chef_id: string;
  status: string;
  total_amount: number;
  delivery_fee?: number;
  placed_at: string;
  chefs?: { kitchen_name: string; area: string };
  order_items?: { dish_id: string; dish_name_snapshot: string; price_snapshot: number; qty: number }[];
}

export default function OrdersPage() {
  const router = useRouter();
  const { replaceCartWithItems } = useCart();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/auth?next=/orders");
        return;
      }
      apiFetch<{ orders: OrderSummary[] }>("/api/customer/orders")
        .then((res) => setOrders(res.orders))
        .catch((err) => showToast(err.message, "error"))
        .finally(() => setLoading(false));
    });
  }, [router, showToast]);

  const handleReorder = (e: React.MouseEvent, o: OrderSummary) => {
    e.preventDefault();
    if (!o.order_items || o.order_items.length === 0) return;
    replaceCartWithItems(
      o.order_items.map((i) => ({
        dish_id: i.dish_id,
        name: i.dish_name_snapshot,
        price: Number(i.price_snapshot),
        qty: i.qty,
        chef_id: o.chef_id,
        kitchen_name: o.chefs?.kitchen_name || "Kitchen",
        delivery_fee: Number(o.delivery_fee ?? 30),
      }))
    );
    showToast("Cart refilled from your past order!", "success");
    router.push("/cart");
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">My Orders</h1>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
          <p className="font-semibold text-stone-800">You haven&apos;t placed any orders yet.</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]"
          >
            Browse Restaurants
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <Link
              key={o.id}
              href={`/orders/${o.id}`}
              className="block bg-white rounded-2xl border border-stone-200 p-4 hover:shadow-sm transition"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-stone-900">{o.chefs?.kitchen_name || "Kitchen"}</p>
                  <p className="text-xs text-stone-500">
                    {new Date(o.placed_at).toLocaleString()} •{" "}
                    {o.order_items?.map((i) => `${i.dish_name_snapshot} ×${i.qty}`).join(", ")}
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 capitalize">
                    {o.status.replace(/_/g, " ")}
                  </span>
                  <p className="font-bold text-stone-900">₹{o.total_amount}</p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-stone-100 flex justify-end">
                <button
                  onClick={(e) => handleReorder(e, o)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 text-brand-700 text-xs font-semibold hover:bg-brand-100 min-h-[44px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reorder
                </button>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
