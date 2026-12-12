"use client";

import React, { createContext, useContext, useState } from "react";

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

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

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
