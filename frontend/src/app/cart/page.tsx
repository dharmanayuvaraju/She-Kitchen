"use client";

import React from "react";
import Link from "next/link";
import { Trash2, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { BackButton } from "@/components/BackButton";

export default function CartPage() {
  const { items, chefId, kitchenName, deliveryFee, updateQty, clearCart, totalAmount } = useCart();

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
          <BackButton fallback="/" label="Back to browsing" />
          <span className="font-serif font-bold text-cocoa">Cart</span>
          <span className="w-11" />
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-stone-900">Your cart is empty</h1>
          <p className="text-sm text-stone-500">Add fresh home-cooked dishes from our verified kitchens.</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]"
          >
            Back to browsing
          </Link>
        </div>
      </div>
    );
  }

  const taxAmount = Math.round(totalAmount * 0.05 * 100) / 100;
  const grandTotal = Math.round((totalAmount + deliveryFee + taxAmount) * 100) / 100;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback={chefId ? `/restaurant/${chefId}` : "/"} label="Back" />
        <span className="font-serif font-bold text-cocoa">Your Cart</span>
        <span className="min-w-[44px] flex justify-end text-chilli">
          <ShoppingBag className="w-5 h-5" />
        </span>
      </div>
      <div className="hidden md:block">
        <BackButton fallback={chefId ? `/restaurant/${chefId}` : "/"} label="Continue shopping" />
      </div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Your Cart</h1>
          <p className="text-sm text-stone-500">Ordering from {kitchenName}</p>
        </div>
        <button onClick={clearCart} className="text-sm text-red-600 hover:underline min-h-[44px] px-2">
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
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2 text-sm">
        <div className="flex justify-between text-stone-600">
          <span>Item Total</span>
          <span>₹{totalAmount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-stone-600">
          <span>Delivery Fee</span>
          <span>₹{deliveryFee.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-stone-600">
          <span>Taxes (5%)</span>
          <span>₹{taxAmount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between font-bold text-lg text-stone-900 pt-2 border-t border-stone-100">
          <span>Grand Total</span>
          <span>₹{grandTotal.toFixed(2)}</span>
        </div>
      </div>

      <Link
        href="/checkout"
        className="w-full rounded-xl bg-brand-600 text-white font-semibold py-3 hover:bg-brand-700 flex items-center justify-center min-h-[44px]"
      >
        Proceed to Checkout
      </Link>
    </div>
  );
}
