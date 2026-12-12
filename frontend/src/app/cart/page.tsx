"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { apiFetch } from "@/lib/api";

export default function CartPage() {
  const router = useRouter();
  const { items, chefId, kitchenName, updateQty, clearCart, totalAmount } = useCart();
  const { showToast } = useToast();

  const [address, setAddress] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-stone-900">Your cart is empty</h1>
        <p className="text-sm text-stone-500">Add fresh home-cooked dishes from our verified kitchens.</p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]"
        >
          Browse Dishes
        </Link>
      </div>
    );
  }

  const validate = () => {
    const next: Record<string, string> = {};
    if (address.trim().length < 5) next.address = "Please enter your complete delivery address.";
    if (area.trim().length < 2) next.area = "Please enter your delivery area.";
    if (pincode.trim().length < 4) next.pincode = "Please enter a valid pincode.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !chefId) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: { id: string } }>("/api/customer/orders", {
        method: "POST",
        body: JSON.stringify({
          chef_id: chefId,
          items: items.map((i) => ({ dish_id: i.dish_id, qty: i.qty })),
          delivery_address: address.trim(),
          delivery_area: area.trim(),
          pincode: pincode.trim(),
        }),
      });
      clearCart();
      showToast("Order placed! Cash on delivery.", "success");
      router.push(`/orders/${res.order.id}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not place order.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Your Cart</h1>
          <p className="text-sm text-stone-500">Ordering from {kitchenName}</p>
        </div>
        <button
          onClick={clearCart}
          className="text-sm text-red-600 hover:underline min-h-[44px] px-2"
        >
          Clear Cart
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100">
        {items.map((item) => (
          <div key={item.dish_id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-stone-900">{item.name}</p>
              <p className="text-xs text-stone-500">₹{item.price} each</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => updateQty(item.dish_id, item.qty - 1)}
                className="w-11 h-11 rounded-xl border border-stone-300 font-bold"
              >
                -
              </button>
              <span className="w-8 text-center font-semibold">{item.qty}</span>
              <button
                onClick={() => updateQty(item.dish_id, item.qty + 1)}
                className="w-11 h-11 rounded-xl border border-stone-300 font-bold"
              >
                +
              </button>
              <button
                onClick={() => updateQty(item.dish_id, 0)}
                aria-label="Remove item"
                className="w-11 h-11 rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        <div className="p-4 flex items-center justify-between font-bold text-lg">
          <span>Total (Cash on Delivery)</span>
          <span>₹{totalAmount.toFixed(2)}</span>
        </div>
      </div>

      <form onSubmit={handleCheckout} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
        <h2 className="text-lg font-bold">Delivery Details (Cash on Delivery Only)</h2>
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">Full Address</label>
          <textarea
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={2}
            placeholder="Flat 302, Green View Apartments, 12th Main"
            className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
          />
          {errors.address && <p className="text-xs text-red-600 mt-1">{errors.address}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Area</label>
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.area && <p className="text-xs text-red-600 mt-1">{errors.area}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Pincode</label>
            <input
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            {errors.pincode && <p className="text-xs text-red-600 mt-1">{errors.pincode}</p>}
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-3 hover:bg-brand-700 disabled:opacity-50 min-h-[44px]"
        >
          {submitting ? "Placing Order..." : `Place COD Order (₹${totalAmount.toFixed(2)})`}
        </button>
      </form>
    </div>
  );
}
