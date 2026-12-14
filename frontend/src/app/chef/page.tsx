"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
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
  is_open?: boolean;
  cover_url?: string;
  rating_avg: number;
  rating_count: number;
}

interface MenuCategory {
  id: string;
  name: string;
  sort_order: number;
}

interface Dish {
  id: string;
  name: string;
  description: string;
  category: string;
  category_id?: string;
  is_veg: boolean;
  price: number;
  stock_count: number;
  sold_out: boolean;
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
  order_items: { id: string; dish_name_snapshot: string; price_snapshot: number; qty: number }[];
}

interface ChefReview {
  id: string;
  stars: number;
  review: string;
  dishes?: { name: string };
  profiles?: { full_name: string };
}

function playNotificationBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export default function ChefPortalPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [chef, setChef] = useState<ChefProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"kanban" | "menu" | "inventory" | "reviews">("kanban");

  // Reject modal & Edit/Delete Dish modals
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [editPhoto, setEditPhoto] = useState<File | null>(null);
  const [deletingDish, setDeletingDish] = useState<Dish | null>(null);
  const [kitchenName, setKitchenName] = useState("");
  const [bio, setBio] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [fssaiFile, setFssaiFile] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [savingKitchen, setSavingKitchen] = useState(false);

  // Dashboard & data
  const [stats, setStats] = useState({ today_orders_count: 0, earnings_today: 0, earnings_week: 0, rating_avg: 0, rating_count: 0 });
  const [orders, setOrders] = useState<ChefOrder[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [reviews, setReviews] = useState<ChefReview[]>([]);
  const [restockMap, setRestockMap] = useState<Record<string, number>>({});

  // New category & dish
  const [newCatName, setNewCatName] = useState("");
  const [dishName, setDishName] = useState("");
  const [dishDesc, setDishDesc] = useState("");
  const [dishCategoryId, setDishCategoryId] = useState("");
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishPrice, setDishPrice] = useState("150");
  const [dishStock, setDishStock] = useState("10");
  const [dishPhoto, setDishPhoto] = useState<File | null>(null);

  const loadChefData = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.replace("/chef/login");
      return;
    }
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
          const [dashRes, ordRes, catRes, dishRes, revRes] = await Promise.all([
            apiFetch<typeof stats>("/api/chef/dashboard"),
            apiFetch<{ orders: ChefOrder[] }>("/api/chef/orders"),
            apiFetch<{ categories: MenuCategory[] }>("/api/chef/categories"),
            apiFetch<{ dishes: Dish[] }>("/api/chef/dishes"),
            apiFetch<{ reviews: ChefReview[] }>("/api/chef/reviews"),
          ]);
          setStats(dashRes);
          setOrders(ordRes.orders);
          setCategories(catRes.categories);
          setDishes(dishRes.dishes);
          setReviews(revRes.reviews);
          const initialRestock: Record<string, number> = {};
          dishRes.dishes.forEach((d) => {
            initialRestock[d.id] = d.stock_count ?? 0;
          });
          setRestockMap(initialRestock);
        }
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load chef portal.", "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    loadChefData();
  }, [loadChefData]);

  useEffect(() => {
    if (!chef || chef.status !== "approved") return;
    const channel = supabase
      .channel(`chef-orders-${chef.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `chef_id=eq.${chef.id}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            playNotificationBeep();
            showToast("New order received!", "success");
          }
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
    if (!coverFile && !chef?.cover_url) {
      showToast("Please upload a kitchen cover photo.", "error");
      return;
    }
    if (coverFile) {
      if (coverFile.size > 5 * 1024 * 1024) {
        showToast("Cover photo must be under 5 MB.", "error");
        return;
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(coverFile.type)) {
        showToast("Cover photo must be JPEG, PNG, or WebP.", "error");
        return;
      }
    }
    setSavingKitchen(true);
    try {
      let cover_url = chef?.cover_url || "";
      if (coverFile) {
        const { data: uData } = await supabase.auth.getUser();
        const uid = uData.user?.id || "kitchen";
        const ext = coverFile.name.split(".").pop() || "jpg";
        const path = `${uid}/cover_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, coverFile);
        if (upErr) throw upErr;
        cover_url = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
      }
      const res = await apiFetch<{ chef: ChefProfile }>("/api/chef/register", {
        method: "POST",
        body: JSON.stringify({ kitchen_name: kitchenName, bio, fssai_number: fssaiNumber, area, pincode, cover_url }),
      });
      const chefId = res.chef.id;
      if (fssaiFile) {
        const path = `${chefId}/fssai_${Date.now()}_${fssaiFile.name}`;
        const { error: upErr } = await supabase.storage.from("verification-docs").upload(path, fssaiFile);
        if (upErr) throw upErr;
        await apiFetch("/api/chef/docs", { method: "POST", body: JSON.stringify({ doc_type: "fssai", storage_path: path }) });
      }
      if (idFile) {
        const path = `${chefId}/id_proof_${Date.now()}_${idFile.name}`;
        const { error: upErr } = await supabase.storage.from("verification-docs").upload(path, idFile);
        if (upErr) throw upErr;
        await apiFetch("/api/chef/docs", { method: "POST", body: JSON.stringify({ doc_type: "id_proof", storage_path: path }) });
      }
      showToast("Kitchen submitted for admin verification!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Submission failed.", "error");
    } finally {
      setSavingKitchen(false);
    }
  };

  const handleOrderAction = async (orderId: string, status: string, reason = "") => {
    if (status === "rejected" && !reason.trim()) {
      setRejectOrderId(orderId);
      setRejectReason("");
      return;
    }
    try {
      await apiFetch(`/api/chef/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, rejection_reason: reason.trim() }),
      });
      setRejectOrderId(null);
      setRejectReason("");
      showToast(`Order moved to ${status.replace(/_/g, " ")}.`, "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update order.", "error");
    }
  };

  const handleToggleKitchenOpen = async () => {
    if (!chef) return;
    const nextOpen = !(chef.is_open !== false);
    try {
      await apiFetch(`/api/chef/kitchen/open?is_open=${nextOpen}`, { method: "PATCH" });
      showToast(`Kitchen is now ${nextOpen ? "Open" : "Closed"}.`, "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update kitchen status.", "error");
    }
  };

  const handleToggleDishAvailability = async (d: Dish) => {
    try {
      await apiFetch(`/api/chef/dishes/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_available: !d.is_available }),
      });
      showToast(`${d.name} is now ${!d.is_available ? "available" : "hidden"}.`, "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update dish.", "error");
    }
  };

  const handleDeleteDish = async (dishId: string) => {
    try {
      await apiFetch(`/api/chef/dishes/${dishId}`, { method: "DELETE" });
      setDeletingDish(null);
      showToast("Dish archived.", "info");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not delete dish.", "error");
    }
  };

  const handleSaveEditDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDish || !chef) return;
    try {
      let photo_url = editingDish.photo_url;
      if (editPhoto) {
        if (editPhoto.size > 5 * 1024 * 1024) {
          showToast("Image must be under 5 MB.", "error");
          return;
        }
        const path = `${chef.id}/${Date.now()}_${editPhoto.name}`;
        const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, editPhoto);
        if (upErr) throw upErr;
        photo_url = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
      }
      const catName = categories.find((c) => c.id === editingDish.category_id)?.name || editingDish.category;
      await apiFetch(`/api/chef/dishes/${editingDish.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editingDish.name.trim(),
          description: editingDish.description.trim(),
          category: catName,
          category_id: editingDish.category_id || null,
          is_veg: editingDish.is_veg,
          price: Number(editingDish.price),
          quantity_available: Number(editingDish.stock_count),
          photo_url,
        }),
      });
      setEditingDish(null);
      setEditPhoto(null);
      showToast("Dish updated!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update dish.", "error");
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiFetch("/api/chef/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCatName.trim(), sort_order: categories.length }),
      });
      setNewCatName("");
      showToast("Category created.", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not create category.", "error");
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chef) return;
    try {
      let photo_url = "";
      if (dishPhoto) {
        const path = `${chef.id}/${Date.now()}_${dishPhoto.name}`;
        const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, dishPhoto);
        if (upErr) throw upErr;
        photo_url = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
      }
      const catName = categories.find((c) => c.id === dishCategoryId)?.name || "Specials";
      await apiFetch("/api/chef/dishes", {
        method: "POST",
        body: JSON.stringify({
          name: dishName.trim(),
          description: dishDesc.trim(),
          category: catName,
          category_id: dishCategoryId || null,
          is_veg: dishIsVeg,
          price: Number(dishPrice),
          quantity_available: Number(dishStock),
          is_available: true,
          photo_url,
        }),
      });
      setDishName("");
      setDishDesc("");
      setDishPhoto(null);
      showToast("Dish added!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not add dish.", "error");
    }
  };

  const handleBulkRestock = async () => {
    try {
      await apiFetch("/api/chef/inventory/restock", {
        method: "POST",
        body: JSON.stringify({
          items: Object.entries(restockMap).map(([dish_id, new_stock]) => ({ dish_id, new_stock })),
          reason: "Bulk restock",
        }),
      });
      showToast("Inventory updated!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Restock failed.", "error");
    }
  };

  if (loading) return <ListSkeleton rows={4} />;

  if (!chef || chef.status === "pending" || chef.status === "rejected") {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        {chef?.status === "pending" && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-2">
            <h1 className="text-xl font-bold text-amber-900">Verification in Progress</h1>
            <p className="text-sm text-amber-800">
              Your kitchen <strong>{chef.kitchen_name}</strong> is under review. Until approved, it is hidden from customers.
            </p>
          </div>
        )}
        {chef?.status === "rejected" && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-2">
            <h1 className="text-xl font-bold text-red-900">Verification Rejected</h1>
            <p className="text-sm text-red-800"><strong>Reason:</strong> {chef.rejection_reason}</p>
          </div>
        )}
        {(!chef || chef.status === "rejected") && (
          <form onSubmit={handleRegisterSubmit} className="bg-white rounded-2xl border p-6 space-y-4">
            <h2 className="text-lg font-bold">{chef ? "Resubmit Kitchen" : "Register Your Home Kitchen"}</h2>
            <input type="text" value={kitchenName} onChange={(e) => setKitchenName(e.target.value)} placeholder="Kitchen Name" required className="w-full rounded-xl border px-3 py-2 text-sm" />
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Bio" rows={2} className="w-full rounded-xl border px-3 py-2 text-sm" />
            <input type="text" value={fssaiNumber} onChange={(e) => setFssaiNumber(e.target.value)} placeholder="FSSAI Number" required className="w-full rounded-xl border px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area" required className="rounded-xl border px-3 py-2 text-sm" />
              <input type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="Pincode" required className="rounded-xl border px-3 py-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label htmlFor="cover-upload" className="block text-sm font-medium text-stone-700">
                Kitchen Cover Photo (Required)
              </label>
              <p className="text-xs text-stone-500">JPEG, PNG, or WebP under 5 MB.</p>
              {coverPreview && (
                <img src={coverPreview} alt="Cover preview" className="w-full h-40 object-cover rounded-xl border" />
              )}
              <input
                id="cover-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setCoverFile(f);
                  if (f) setCoverPreview(URL.createObjectURL(f));
                }}
                className="text-sm block w-full"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="fssai-upload" className="block text-sm font-medium text-stone-700">
                FSSAI Licence Certificate
              </label>
              <p className="text-xs text-stone-500">Upload PDF or clear photo of your FSSAI registration.</p>
              <input id="fssai-upload" type="file" onChange={(e) => setFssaiFile(e.target.files?.[0] || null)} className="text-sm block w-full" />
            </div>
            <div className="space-y-1">
              <label htmlFor="cover-upload" className="block text-sm font-medium text-stone-700">
                Kitchen Cover Photo (Required)
              </label>
              <p className="text-xs text-stone-500">JPEG, PNG, or WebP under 5 MB.</p>
              {coverPreview && (
                <img src={coverPreview} alt="Cover preview" className="w-full h-40 object-cover rounded-xl border" />
              )}
              <input
                id="cover-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setCoverFile(f);
                  if (f) setCoverPreview(URL.createObjectURL(f));
                }}
                className="text-sm block w-full"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="id-upload" className="block text-sm font-medium text-stone-700">
                Government ID Proof
              </label>
              <p className="text-xs text-stone-500">Aadhaar, PAN, or Passport for identity verification.</p>
              <input id="id-upload" type="file" onChange={(e) => setIdFile(e.target.files?.[0] || null)} className="text-sm block w-full" />
            </div>
            <button type="submit" disabled={savingKitchen} className="w-full rounded-xl bg-brand-600 text-white font-semibold py-2.5 min-h-[44px]">
              {savingKitchen ? "Submitting..." : "Submit for Verification"}
            </button>
          </form>
        )}
      </div>
    );
  }

  const waitingCount = orders.filter((o) => o.status === "placed").length;
  const lowStockDishes = dishes.filter((d) => (d.stock_count ?? 0) <= 5);

  const kanbanColumns = [
    { title: "Received", statuses: ["placed", "accepted"] },
    { title: "Preparing", statuses: ["preparing"] },
    { title: "Out for delivery", statuses: ["ready", "out_for_delivery"] },
    { title: "Delivered", statuses: ["delivered"] },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">{chef.kitchen_name}</h1>
          <p className="text-sm text-stone-500">{chef.area} • Rating {stats.rating_avg} ★ ({stats.rating_count})</p>
        </div>
        <button
          onClick={handleToggleKitchenOpen}
          className={`px-4 py-2 rounded-xl text-sm font-semibold min-h-[44px] ${
            chef.is_open !== false ? "bg-emerald-600 text-white" : "bg-stone-200 text-stone-700"
          }`}
        >
          {chef.is_open !== false ? "Kitchen Open" : "Kitchen Closed"}
        </button>
      </div>

      {/* Dashboard Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">Today&apos;s Orders</p>
          <p className="text-2xl font-bold mt-1">{stats.today_orders_count}</p>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">Today&apos;s Earnings</p>
          <p className="text-2xl font-bold mt-1">₹{stats.earnings_today}</p>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">This Week</p>
          <p className="text-2xl font-bold mt-1">₹{stats.earnings_week}</p>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">Orders Waiting</p>
          <p className="text-2xl font-bold mt-1 text-brand-600">{waitingCount}</p>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">Average Rating</p>
          <p className="text-2xl font-bold mt-1">{stats.rating_avg} ★</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {(
          [
            ["kanban", "Live Orders"],
            ["menu", "Menu"],
            ["inventory", `Inventory (${lowStockDishes.length} low)`],
            ["reviews", "Reviews"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold min-h-[44px] ${
              tab === id ? "bg-brand-600 text-white" : "bg-white border border-stone-200 text-stone-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Kora-style Live Orders Kanban */}
      {tab === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {kanbanColumns.map((col) => {
            const colOrders = orders.filter((o) => col.statuses.includes(o.status));
            return (
              <div key={col.title} className="bg-stone-100 rounded-2xl p-3 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-bold text-sm text-stone-800">{col.title}</h2>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white text-stone-700">
                    {colOrders.length}
                  </span>
                </div>
                {colOrders.length === 0 ? (
                  <p className="text-xs text-stone-400 text-center py-6">No orders</p>
                ) : (
                  colOrders.map((o) => (
                    <div key={o.id} className="bg-white rounded-xl border border-stone-200 p-3 space-y-2 shadow-sm">
                      <div className="flex justify-between text-xs text-stone-500">
                        <span className="font-bold text-stone-900">#{o.id.slice(0, 6)}</span>
                        <span>{new Date(o.placed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                      <p className="text-xs font-semibold text-stone-800">
                        {o.profiles?.full_name} • {o.profiles?.phone}
                      </p>
                      <p className="text-[11px] text-stone-500">{o.delivery_address}</p>
                      <div className="text-xs text-stone-700 border-t pt-2 space-y-0.5">
                        {o.order_items.map((i) => (
                          <div key={i.id} className="flex justify-between">
                            <span>{i.dish_name_snapshot} ×{i.qty}</span>
                            <span>₹{i.price_snapshot * i.qty}</span>
                          </div>
                        ))}
                        <div className="flex justify-between font-bold pt-1">
                          <span>Total</span>
                          <span>₹{o.total_amount}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {o.status === "placed" && (
                          <>
                            <button onClick={() => handleOrderAction(o.id, "preparing")} className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold min-h-[44px]">
                              Accept
                            </button>
                            <button onClick={() => handleOrderAction(o.id, "rejected")} className="flex-1 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold min-h-[44px]">
                              Reject
                            </button>
                          </>
                        )}
                        {o.status === "accepted" && (
                          <button onClick={() => handleOrderAction(o.id, "preparing")} className="w-full py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold min-h-[44px]">
                            Mark Preparing
                          </button>
                        )}
                        {o.status === "preparing" && (
                          <button onClick={() => handleOrderAction(o.id, "out_for_delivery")} className="w-full py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold min-h-[44px]">
                            Out for delivery
                          </button>
                        )}
                        {(o.status === "ready" || o.status === "out_for_delivery") && (
                          <button onClick={() => handleOrderAction(o.id, "delivered")} className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold min-h-[44px]">
                            Mark Delivered
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "menu" && (
        <div className="space-y-6">
          <form onSubmit={handleCreateCategory} className="bg-white rounded-2xl border p-4 flex gap-3">
            <input type="text" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New category (e.g. Thalis)" className="flex-1 rounded-xl border px-3 py-2 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-stone-900 text-white text-sm font-semibold min-h-[44px]">
              Add Category
            </button>
          </form>

          <form onSubmit={handleAddDish} className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="font-bold text-lg">Add Dish</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="text" placeholder="Dish name" value={dishName} onChange={(e) => setDishName(e.target.value)} required className="rounded-xl border px-3 py-2 text-sm" />
              <select value={dishCategoryId} onChange={(e) => setDishCategoryId(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input type="number" placeholder="Price (₹)" value={dishPrice} onChange={(e) => setDishPrice(e.target.value)} required className="rounded-xl border px-3 py-2 text-sm" />
              <input type="number" placeholder="Stock count" value={dishStock} onChange={(e) => setDishStock(e.target.value)} required className="rounded-xl border px-3 py-2 text-sm" />
            </div>
            <textarea placeholder="Description" value={dishDesc} onChange={(e) => setDishDesc(e.target.value)} rows={2} className="w-full rounded-xl border px-3 py-2 text-sm" />
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={dishIsVeg} onChange={(e) => setDishIsVeg(e.target.checked)} /> Pure Veg
              </label>
              <input type="file" accept="image/*" onChange={(e) => setDishPhoto(e.target.files?.[0] || null)} className="text-sm" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm min-h-[44px]">
              Add Dish
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="font-bold text-lg">Your Dishes ({dishes.length})</h2>
            {dishes.map((d) => (
              <div key={d.id} className="bg-white rounded-2xl border p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm">{d.name} — ₹{d.price}</p>
                  <p className="text-xs text-stone-500">{d.category} • Stock: {d.stock_count ?? 0}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setEditingDish(d);
                      setEditPhoto(null);
                    }}
                    className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggleDishAvailability(d)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold min-h-[44px] ${
                      d.is_available ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {d.is_available ? "Available" : "Hidden"}
                  </button>
                  <button
                    onClick={() => setDeletingDish(d)}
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

      {tab === "inventory" && (
        <div className="bg-white rounded-2xl border p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg">Bulk Restock</h2>
            <button onClick={handleBulkRestock} className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold min-h-[44px]">
              Save All Stock
            </button>
          </div>
          <div className="divide-y">
            {dishes.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-sm">{d.name}</p>
                  <p className="text-xs text-stone-500">
                    {(d.stock_count ?? 0) <= 5 ? "Low stock" : "In stock"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRestockMap((prev) => ({ ...prev, [d.id]: Math.max(0, (prev[d.id] ?? 0) - 1) }))
                    }
                    className="w-10 h-11 rounded-xl border border-stone-300 font-bold"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={restockMap[d.id] ?? 0}
                    onChange={(e) => setRestockMap((prev) => ({ ...prev, [d.id]: Number(e.target.value) }))}
                    className="w-20 rounded-xl border px-3 py-2 text-sm text-center"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRestockMap((prev) => ({ ...prev, [d.id]: (prev[d.id] ?? 0) + 1 }))
                    }
                    className="w-10 h-11 rounded-xl border border-stone-300 font-bold"
                  >
                    +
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
              <div key={r.id} className="bg-white rounded-2xl border p-4">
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

      {editingDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditDish} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <h3 className="text-lg font-bold">Edit Dish</h3>
            <input
              type="text"
              value={editingDish.name}
              onChange={(e) => setEditingDish({ ...editingDish, name: e.target.value })}
              required
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            <textarea
              value={editingDish.description}
              onChange={(e) => setEditingDish({ ...editingDish, description: e.target.value })}
              rows={2}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={editingDish.price}
                onChange={(e) => setEditingDish({ ...editingDish, price: Number(e.target.value) })}
                required
                className="rounded-xl border px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={editingDish.stock_count}
                onChange={(e) => setEditingDish({ ...editingDish, stock_count: Number(e.target.value) })}
                required
                className="rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <input type="file" accept="image/*" onChange={(e) => setEditPhoto(e.target.files?.[0] || null)} className="text-sm" />
            <div className="flex gap-3">
              <button type="button" onClick={() => setEditingDish(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-xl bg-brand-600 text-white py-2 text-sm font-semibold min-h-[44px]">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Delete Dish?</h3>
            <p className="text-sm text-stone-600">
              Are you sure you want to remove <strong>{deletingDish.name}</strong> from your menu?
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeletingDish(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button
                onClick={() => handleDeleteDish(deletingDish.id)}
                className="flex-1 rounded-xl bg-red-600 text-white py-2 text-sm font-semibold min-h-[44px]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectOrderId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Reject Order</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="Enter reason for rejecting this order..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-3">
              <button onClick={() => setRejectOrderId(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button
                onClick={() => handleOrderAction(rejectOrderId, "rejected", rejectReason)}
                disabled={!rejectReason.trim()}
                className="flex-1 rounded-xl bg-red-600 text-white py-2 text-sm font-semibold disabled:opacity-50 min-h-[44px]"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
