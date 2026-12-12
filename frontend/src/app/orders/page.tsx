"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";

interface OrderSummary {
  id: string;
  status: string;
  total_amount: number;
  placed_at: string;
  chefs?: { kitchen_name: string; area: string };
  order_items?: { dish_name_snapshot: string; qty: number }[];
}

export default function OrdersPage() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ orders: OrderSummary[] }>("/api/customer/orders")
      .then((res) => setOrders(res.orders))
      .catch((err) => showToast(err.message, "error"))
      .finally(() => setLoading(false));
  }, [showToast]);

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
            Browse Dishes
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
                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 capitalize">
                    {o.status}
                  </span>
                  <p className="font-bold text-stone-900 mt-1">₹{o.total_amount}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
