"use client";

import React, { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";

interface ChefProfile {
  id: string;
  kitchen_name: string;
  bio: string;
  fssai_number: string;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string;
  area: string;
  pincode: string;
  rating_avg: number;
  rating_count: number;
}

interface Dish {
  id: string;
  name: string;
  description: string;
  category: string;
  is_veg: boolean;
  price: number;
  quantity_available: number;
  is_available: boolean;
  photo_url: string;
}

interface ChefOrder {
  id: string;
  status: string;
  total_amount: number;
  delivery_address: string;
  delivery_area: string;
  placed_at: string;
  profiles?: { full_name: string; phone: string };
  order_items: { id: string; dish_name_snapshot: string; qty: number }[];
}

interface ChefReview {
  id: string;
  stars: number;
  review: string;
  created_at: string;
  dishes?: { name: string };
  profiles?: { full_name: string };
}

export default function ChefPortalPage() {
  const { showToast } = useToast();
  const [chef, setChef] = useState<ChefProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"orders" | "menu" | "reviews">("orders");

  // Registration / Resubmission form
  const [kitchenName, setKitchenName] = useState("");
  const [bio, setBio] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [fssaiFile, setFssaiFile] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [savingKitchen, setSavingKitchen] = useState(false);

  // Dashboard & data
  const [stats, setStats] = useState({ today_orders_count: 0, earnings_today: 0, earnings_week: 0, rating_avg: 0, rating_count: 0 });
  const [orders, setOrders] = useState<ChefOrder[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [reviews, setReviews] = useState<ChefReview[]>([]);

  // New dish form
  const [dishName, setDishName] = useState("");
  const [dishDesc, setDishDesc] = useState("");
  const [dishCategory, setDishCategory] = useState("Thali");
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishPrice, setDishPrice] = useState("150");
  const [dishQty, setDishQty] = useState("10");
  const [dishPhoto, setDishPhoto] = useState<File | null>(null);

  const loadChefData = useCallback(async () => {
    try {
      const me = await apiFetch<{ chef: ChefProfile | null }>("/api/chef/me");
      setChef(me.chef);
      if (me.chef) {
        setKitchenName(me.chef.kitchen_name);
        setBio(me.chef.bio);
        setFssaiNumber(me.chef.fssai_number);
        setArea(me.chef.area);
        setPincode(me.chef.pincode);

        if (me.chef.status === "approved") {
          const [dashRes, ordRes, dishRes, revRes] = await Promise.all([
            apiFetch<typeof stats>("/api/chef/dashboard"),
            apiFetch<{ orders: ChefOrder[] }>("/api/chef/orders"),
            apiFetch<{ dishes: Dish[] }>("/api/chef/dishes"),
            apiFetch<{ reviews: ChefReview[] }>("/api/chef/reviews"),
          ]);
          setStats(dashRes);
          setOrders(ordRes.orders);
          setDishes(dishRes.dishes);
          setReviews(revRes.reviews);
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load chef portal.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadChefData();
  }, [loadChefData]);

  // Realtime subscription for incoming & updated orders
  useEffect(() => {
    if (!chef || chef.status !== "approved") return;
    const channel = supabase
      .channel(`chef-orders-${chef.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `chef_id=eq.${chef.id}`,
        },
        () => {
          showToast("New order update received!", "info");
          loadChefData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [chef, loadChefData, showToast]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kitchenName.trim().length < 2 || fssaiNumber.trim().length < 8) {
      showToast("Please enter a valid kitchen name and FSSAI number.", "error");
      return;
    }
    setSavingKitchen(true);
    try {
      const res = await apiFetch<{ chef: ChefProfile }>("/api/chef/register", {
        method: "POST",
        body: JSON.stringify({
          kitchen_name: kitchenName.trim(),
          bio: bio.trim(),
          fssai_number: fssaiNumber.trim(),
          area: area.trim(),
          pincode: pincode.trim(),
        }),
      });
      const chefId = res.chef.id;

      if (fssaiFile) {
        const path = `${chefId}/fssai_${Date.now()}_${fssaiFile.name}`;
        const { error } = await supabase.storage.from("verification-docs").upload(path, fssaiFile);
        if (error) throw error;
        await apiFetch("/api/chef/docs", {
          method: "POST",
          body: JSON.stringify({ doc_type: "fssai", storage_path: path }),
        });
      }
      if (idFile) {
        const path = `${chefId}/id_proof_${Date.now()}_${idFile.name}`;
        const { error } = await supabase.storage.from("verification-docs").upload(path, idFile);
        if (error) throw error;
        await apiFetch("/api/chef/docs", {
          method: "POST",
          body: JSON.stringify({ doc_type: "id_proof", storage_path: path }),
        });
      }

      showToast("Kitchen submitted for admin verification!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Submission failed.", "error");
    } finally {
      setSavingKitchen(false);
    }
  };

  const handleOrderAction = async (orderId: string, status: string) => {
    let rejection_reason = "";
    if (status === "rejected") {
      rejection_reason = window.prompt("Please enter a reason for rejecting this order:") || "";
      if (!rejection_reason.trim()) return;
    }
    try {
      await apiFetch(`/api/chef/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, rejection_reason }),
      });
      showToast(`Order marked as ${status}.`, "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update order.", "error");
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chef) return;
    try {
      let photo_url = "";
      if (dishPhoto) {
        const path = `${chef.id}/${Date.now()}_${dishPhoto.name}`;
        const { error } = await supabase.storage.from("dish-photos").upload(path, dishPhoto);
        if (error) throw error;
        const { data } = supabase.storage.from("dish-photos").getPublicUrl(path);
        photo_url = data.publicUrl;
      }
      await apiFetch("/api/chef/dishes", {
        method: "POST",
        body: JSON.stringify({
          name: dishName.trim(),
          description: dishDesc.trim(),
          category: dishCategory,
          is_veg: dishIsVeg,
          price: Number(dishPrice),
          quantity_available: Number(dishQty),
          is_available: true,
          photo_url,
        }),
      });
      setDishName("");
      setDishDesc("");
      setDishPhoto(null);
      showToast("Dish added to your menu!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not add dish.", "error");
    }
  };

  const toggleDishAvailability = async (d: Dish) => {
    try {
      await apiFetch(`/api/chef/dishes/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_available: !d.is_available }),
      });
      showToast(`${d.name} is now ${!d.is_available ? "available" : "hidden"}.`, "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Update failed.", "error");
    }
  };

  const deleteDish = async (dishId: string) => {
    try {
      await apiFetch(`/api/chef/dishes/${dishId}`, { method: "DELETE" });
      showToast("Dish deleted.", "info");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Delete failed.", "error");
    }
  };

  if (loading) return <ListSkeleton rows={4} />;

  // Pending or Rejected or Unregistered state
  if (!chef || chef.status === "pending" || chef.status === "rejected") {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        {chef?.status === "pending" && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-2">
            <h1 className="text-xl font-bold text-amber-900">Verification in Progress</h1>
            <p className="text-sm text-amber-800">
              Your kitchen <strong>{chef.kitchen_name}</strong> is currently under review. Our team is checking your
              FSSAI licence ({chef.fssai_number}) and ID proof. Until approved, your kitchen is hidden from customers.
            </p>
          </div>
        )}

        {chef?.status === "rejected" && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-2">
            <h1 className="text-xl font-bold text-red-900">Verification Rejected</h1>
            <p className="text-sm text-red-800">
              <strong>Reason:</strong> {chef.rejection_reason}
            </p>
            <p className="text-xs text-red-700">Please update your details or documents below and resubmit.</p>
          </div>
        )}

        {(!chef || chef.status === "rejected") && (
          <form onSubmit={handleRegisterSubmit} className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
            <h2 className="text-lg font-bold">
              {chef ? "Resubmit Kitchen Details" : "Register Your Home Kitchen"}
            </h2>
            <div>
              <label className="block text-sm font-medium mb-1">Kitchen Name</label>
              <input
                type="text"
                value={kitchenName}
                onChange={(e) => setKitchenName(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Bio</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">FSSAI Number</label>
              <input
                type="text"
                value={fssaiNumber}
                onChange={(e) => setFssaiNumber(e.target.value)}
                required
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium mb-1">Area</label>
                <input
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Pincode</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">FSSAI Licence Document</label>
              <input type="file" onChange={(e) => setFssaiFile(e.target.files?.[0] || null)} className="text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">ID Proof Document</label>
              <input type="file" onChange={(e) => setIdFile(e.target.files?.[0] || null)} className="text-sm" />
            </div>
            <button
              type="submit"
              disabled={savingKitchen}
              className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 hover:bg-brand-700 min-h-[44px]"
            >
              {savingKitchen ? "Submitting..." : "Submit for Verification"}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">{chef.kitchen_name}</h1>
          <p className="text-sm text-stone-500">{chef.area} • Rating {stats.rating_avg} ★ ({stats.rating_count})</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Today&apos;s Orders</p>
          <p className="text-2xl font-bold mt-1">{stats.today_orders_count}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Earnings Today</p>
          <p className="text-2xl font-bold mt-1">₹{stats.earnings_today}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Earnings This Week</p>
          <p className="text-2xl font-bold mt-1">₹{stats.earnings_week}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Average Rating</p>
          <p className="text-2xl font-bold mt-1">{stats.rating_avg} ★</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-stone-200 pb-2">
        {(["orders", "menu", "reviews"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize min-h-[44px] ${
              tab === t ? "bg-brand-600 text-white" : "bg-white border border-stone-200 text-stone-700"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "orders" && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <p className="bg-white p-6 rounded-2xl border text-center text-stone-500 text-sm">
              No orders yet. New orders will appear here live.
            </p>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold">{o.profiles?.full_name || "Customer"}</p>
                    <p className="text-xs text-stone-500">{o.delivery_address}, {o.delivery_area}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 capitalize">
                    {o.status}
                  </span>
                </div>
                <p className="text-sm text-stone-700">
                  {o.order_items.map((i) => `${i.dish_name_snapshot} ×${i.qty}`).join(", ")} — <strong>₹{o.total_amount}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {o.status === "placed" && (
                    <>
                      <button
                        onClick={() => handleOrderAction(o.id, "accepted")}
                        className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[44px]"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleOrderAction(o.id, "rejected")}
                        className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold min-h-[44px]"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {o.status === "accepted" && (
                    <button
                      onClick={() => handleOrderAction(o.id, "preparing")}
                      className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold min-h-[44px]"
                    >
                      Mark Preparing
                    </button>
                  )}
                  {o.status === "preparing" && (
                    <button
                      onClick={() => handleOrderAction(o.id, "ready")}
                      className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold min-h-[44px]"
                    >
                      Mark Ready
                    </button>
                  )}
                  {o.status === "ready" && (
                    <button
                      onClick={() => handleOrderAction(o.id, "delivered")}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[44px]"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "menu" && (
        <div className="space-y-6">
          <form onSubmit={handleAddDish} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <h2 className="font-bold text-lg">Add New Dish</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Dish name"
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                required
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <select
                value={dishCategory}
                onChange={(e) => setDishCategory(e.target.value)}
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="Thali">Thali</option>
                <option value="Biryani">Biryani</option>
                <option value="Breakfast">Breakfast</option>
                <option value="Curry">Curry</option>
                <option value="Rice">Rice</option>
                <option value="Snacks">Snacks</option>
                <option value="Sweets">Sweets</option>
              </select>
              <input
                type="number"
                placeholder="Price (₹)"
                value={dishPrice}
                onChange={(e) => setDishPrice(e.target.value)}
                required
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Quantity available"
                value={dishQty}
                onChange={(e) => setDishQty(e.target.value)}
                required
                className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              placeholder="Short description"
              value={dishDesc}
              onChange={(e) => setDishDesc(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={dishIsVeg} onChange={(e) => setDishIsVeg(e.target.checked)} />
                Pure Veg
              </label>
              <input type="file" accept="image/*" onChange={(e) => setDishPhoto(e.target.files?.[0] || null)} className="text-sm" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]">
              Add Dish
            </button>
          </form>

          <div className="space-y-3">
            {dishes.map((d) => (
              <div key={d.id} className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold">{d.name} — ₹{d.price}</p>
                  <p className="text-xs text-stone-500">{d.category} • {d.quantity_available} left</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => toggleDishAvailability(d)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold min-h-[44px] ${
                      d.is_available ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {d.is_available ? "Available" : "Hidden"}
                  </button>
                  <button
                    onClick={() => deleteDish(d.id)}
                    className="px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-semibold min-h-[44px]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-3">
          {reviews.length === 0 ? (
            <p className="bg-white p-6 rounded-2xl border text-center text-stone-500 text-sm">No reviews yet.</p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="bg-white rounded-2xl border border-stone-200 p-4">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold">{r.dishes?.name} • {r.profiles?.full_name}</span>
                  <span className="text-amber-600 font-bold">★ {r.stars}/5</span>
                </div>
                {r.review && <p className="text-sm text-stone-600 mt-1">{r.review}</p>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
