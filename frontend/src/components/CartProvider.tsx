"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "./ToastProvider";

export interface CartItem {
  dish_id: string;
  name: string;
  price: number;
  qty: number;
  chef_id: string;
  kitchen_name: string;
  delivery_fee?: number;
}

interface CartContextValue {
  items: CartItem[];
  chefId: string | null;
  kitchenName: string | null;
  deliveryFee: number;
  addItem: (item: Omit<CartItem, "qty">) => { conflict: boolean };
  replaceCartAndAdd: (item: Omit<CartItem, "qty">) => void;
  replaceCartWithItems: (newItems: CartItem[]) => void;
  updateQty: (dishId: string, qty: number) => void;
  clearCart: () => void;
  totalAmount: number;
  totalCount: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

export const CART_STORAGE_KEY = "shekitchen_cart";
export const PENDING_CART_ITEM_KEY = "shekitchen_pending_cart_item";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const applyPendingItem = () => {
      try {
        const pendingRaw = sessionStorage.getItem(PENDING_CART_ITEM_KEY);
        if (!pendingRaw) return;
        const pending = JSON.parse(pendingRaw) as Omit<CartItem, "qty">;
        sessionStorage.removeItem(PENDING_CART_ITEM_KEY);
        if (!pending?.dish_id) return;
        setItems((prev) => {
          if (prev.length > 0 && prev[0].chef_id !== pending.chef_id) {
            return [{ ...pending, qty: 1 }];
          }
          const existing = prev.find((i) => i.dish_id === pending.dish_id);
          if (existing) {
            return prev.map((i) =>
              i.dish_id === pending.dish_id ? { ...i, qty: i.qty + 1 } : i
            );
          }
          return [...prev, { ...pending, qty: 1 }];
        });
        showToast(`Added ${pending.name} to cart!`, "success");
      } catch {
        // ignore storage errors
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) applyPendingItem();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        applyPendingItem();
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [showToast]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems(parsed);
          const ids = parsed.map((i) => i.dish_id);
          supabase
            .from("dishes")
            .select("id, price, stock_count, sold_out, is_available")
            .in("id", ids)
            .then(({ data }) => {
              if (!data) return;
              const byId = new Map(data.map((d) => [d.id, d]));
              let changed = false;
              const next = parsed
                .filter((i) => {
                  const d = byId.get(i.dish_id);
                  const ok = d && d.is_available && !d.sold_out && (d.stock_count ?? 0) > 0;
                  if (!ok) changed = true;
                  return ok;
                })
                .map((i) => {
                  const d = byId.get(i.dish_id)!;
                  const newPrice = Number(d.price);
                  const newQty = Math.min(i.qty, d.stock_count ?? i.qty);
                  if (newPrice !== i.price || newQty !== i.qty) changed = true;
                  return { ...i, price: newPrice, qty: newQty };
                });
              setItems(next);
              if (changed) {
                showToast("Your cart was updated based on current menu availability.", "info");
              }
            });
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [showToast]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }, [items, hydrated]);

  const chefId = items.length > 0 ? items[0].chef_id : null;
  const kitchenName = items.length > 0 ? items[0].kitchen_name : null;
  const deliveryFee = items.length > 0 ? Number(items[0].delivery_fee ?? 30) : 0;

  const addItem = (item: Omit<CartItem, "qty">) => {
    if (chefId && chefId !== item.chef_id) {
      return { conflict: true };
    }
    setItems((prev) => {
      const existing = prev.find((i) => i.dish_id === item.dish_id);
      if (existing) {
        return prev.map((i) =>
          i.dish_id === item.dish_id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { ...item, qty: 1 }];
    });
    return { conflict: false };
  };

  const replaceCartAndAdd = (item: Omit<CartItem, "qty">) => {
    setItems([{ ...item, qty: 1 }]);
  };

  const replaceCartWithItems = (newItems: CartItem[]) => {
    setItems(newItems);
  };

  const updateQty = (dishId: string, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => i.dish_id !== dishId));
    } else {
      setItems((prev) =>
        prev.map((i) => (i.dish_id === dishId ? { ...i, qty } : i))
      );
    }
  };

  const clearCart = () => setItems([]);

  const totalAmount = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const totalCount = items.reduce((sum, i) => sum + i.qty, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        chefId,
        kitchenName,
        deliveryFee,
        addItem,
        replaceCartAndAdd,
        replaceCartWithItems,
        updateQty,
        clearCart,
        totalAmount,
        totalCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
