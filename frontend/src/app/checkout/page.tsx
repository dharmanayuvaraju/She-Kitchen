"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { BackButton } from "@/components/BackButton";
import { apiFetch } from "@/lib/api";

interface Address {
  id: string;
  label: string;
  line1: string;
  area: string;
  pincode: string;
  lat: number;
  lng: number;
  is_default: boolean;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, chefId, deliveryFee, totalAmount, clearCart } = useCart();
  const { showToast } = useToast();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [showNewForm, setShowNewForm] = useState(false);

  const [label, setLabel] = useState("Home");
  const [line1, setLine1] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [isDefault, setIsDefault] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState<"cod" | "demo_upi" | "demo_card">("cod");
  const [submitting, setSubmitting] = useState(false);

  const loadAddresses = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      router.replace("/auth?next=/checkout");
      return;
    }
    try {
      const res = await apiFetch<{ addresses: Address[] }>("/api/customer/addresses");
      setAddresses(res.addresses);
      if (res.addresses.length > 0 && !selectedId) {
        const def = res.addresses.find((a) => a.is_default) || res.addresses[0];
        setSelectedId(def.id);
      } else if (res.addresses.length === 0) {
        setShowNewForm(true);
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not load saved addresses.", "error");
    }
  }, [selectedId, router, showToast]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ address: Address }>("/api/customer/addresses", {
        method: "POST",
        body: JSON.stringify({ label, line1, area, pincode, is_default: isDefault }),
      });
      setShowNewForm(false);
      setLine1("");
      setSelectedId(res.address.id);
      showToast("Address saved!", "success");
      loadAddresses();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save address.", "error");
    }
  };

  const handlePlaceOrder = async () => {
    if (!chefId || items.length === 0) return;
    if (!selectedId) {
      showToast("Please select or add a delivery address.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: { id: string } }>("/api/customer/orders", {
        method: "POST",
        body: JSON.stringify({
          chef_id: chefId,
          items: items.map((i) => ({ dish_id: i.dish_id, qty: i.qty })),
          address_id: selectedId,
          payment_method: paymentMethod,
        }),
      });
      clearCart();
      showToast("Order placed successfully!", "success");
      router.push(`/orders/${res.order.id}`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not place order.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
        <h1 className="text-xl font-bold text-stone-900">Your cart is empty</h1>
        <p className="text-sm text-stone-500">Add dishes from a kitchen before checking out.</p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]"
        >
          Browse Restaurants
        </Link>
      </div>
    );
  }

  const taxAmount = Math.round(totalAmount * 0.05 * 100) / 100;
  const grandTotal = Math.round((totalAmount + deliveryFee + taxAmount) * 100) / 100;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback="/cart" label="Cart" />
        <span className="font-serif font-bold text-cocoa">Checkout</span>
        <Link href="/cart" className="text-xs font-semibold text-chilli min-h-[44px] flex items-center px-1">
          Edit
        </Link>
      </div>
      <div className="hidden md:flex items-center justify-between">
        <BackButton fallback="/cart" label="Back to cart" />
        <h1 className="font-serif text-2xl font-bold text-cocoa">Checkout</h1>
        <Link href="/cart" className="text-xs font-semibold text-chilli hover:underline min-h-[44px] flex items-center">
          Edit items
        </Link>
      </div>

      {/* Saved Addresses */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <MapPin className="w-5 h-5 text-brand-600" /> Delivery Address
          </h2>
          <button
            onClick={() => setShowNewForm(!showNewForm)}
            className="text-sm font-semibold text-brand-600 flex items-center gap-1 min-h-[44px]"
          >
            <Plus className="w-4 h-4" /> Add New
          </button>
        </div>

        <div className="space-y-2">
          {addresses.map((a) => (
            <label
              key={a.id}
              className={`block p-3.5 rounded-xl border cursor-pointer ${
                selectedId === a.id ? "border-brand-600 bg-brand-50" : "border-stone-200"
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="address"
                  checked={selectedId === a.id}
                  onChange={() => setSelectedId(a.id)}
                />
                <span className="font-semibold text-sm">{a.label}</span>
                {a.is_default && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-stone-200 text-stone-700">Default</span>
                )}
              </div>
              <p className="text-xs text-stone-600 mt-1 ml-6">
                {a.line1}, {a.area} - {a.pincode}
              </p>
            </label>
          ))}
        </div>

        {showNewForm && (
          <form onSubmit={handleSaveAddress} className="space-y-3 pt-3 border-t border-stone-100">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="addr-label" className="sr-only">Address label</label>
                <input
                  id="addr-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Label (Home/Work)"
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-pincode" className="sr-only">Pincode</label>
                <input
                  id="addr-pincode"
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="Pincode"
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="addr-line1" className="sr-only">House/Flat no, Street</label>
              <input
                id="addr-line1"
                type="text"
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="House/Flat no, Street"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="addr-area" className="sr-only">Area</label>
              <input
                id="addr-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Area"
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-stone-600">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              Set as default address
            </label>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold min-h-[44px]"
            >
              Save Address
            </button>
          </form>
        )}
      </section>

      {/* Payment Method */}
      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="font-bold text-lg">Payment Method</h2>
        {(
          [
            ["cod", "Cash on Delivery", "Pay cash when your meal arrives"],
            ["demo_upi", "UPI (DEMO)", "Instant simulated UPI payment — always succeeds"],
            ["demo_card", "Card (DEMO)", "Instant simulated card payment — always succeeds"],
          ] as const
        ).map(([id, title, desc]) => (
          <label
            key={id}
            className={`block p-3.5 rounded-xl border cursor-pointer ${
              paymentMethod === id ? "border-brand-600 bg-brand-50" : "border-stone-200"
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === id}
                onChange={() => setPaymentMethod(id)}
              />
              <span className="font-semibold text-sm">{title}</span>
            </div>
            <p className="text-xs text-stone-500 ml-6 mt-0.5">{desc}</p>
          </label>
        ))}
      </section>

      {/* Bill & Place Order */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-stone-700">Order Summary ({items.length} items)</span>
          <Link href="/cart" className="text-xs font-semibold text-chilli hover:underline">
            Edit items
          </Link>
        </div>
        <div className="flex justify-between font-bold text-lg">
          <span>Grand Total</span>
          <span>₹{grandTotal.toFixed(2)}</span>
        </div>
        <button
          onClick={handlePlaceOrder}
          disabled={submitting}
          className="w-full rounded-xl bg-brand-600 text-white font-semibold py-3 hover:bg-brand-700 disabled:opacity-50 min-h-[44px]"
        >
          {submitting ? "Placing Order..." : `Place Order (₹${grandTotal.toFixed(2)})`}
        </button>
      </div>
    </div>
  );
}
