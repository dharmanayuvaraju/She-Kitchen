"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";
import { getKitchenCover } from "@/lib/foodImages";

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
  avatar_url?: string;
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

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DOC_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_BYTES = 5 * 1024 * 1024;

function validateFile(file: File, allowedTypes: string[], label: string): string | null {
  if (file.size > MAX_BYTES) return `${label} must be under 5 MB.`;
  if (!allowedTypes.includes(file.type)) {
    return `${label} must be ${allowedTypes.includes("application/pdf") ? "JPEG, PNG, WebP, or PDF" : "JPEG, PNG, or WebP"}.`;
  }
  return null;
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
  const [nonChefRole, setNonChefRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"kanban" | "menu" | "inventory" | "reviews" | "cover">("kanban");

  // Modals
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [editPhoto, setEditPhoto] = useState<File | null>(null);
  const [deletingDish, setDeletingDish] = useState<Dish | null>(null);

  // Registration / Resubmission
  const [kitchenName, setKitchenName] = useState("");
  const [bio, setBio] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [area, setArea] = useState("Indiranagar");
  const [pincode, setPincode] = useState("560038");
  const [fssaiFile, setFssaiFile] = useState<File | null>(null);
  const [idFile, setIdFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [regError, setRegError] = useState<string>("");
  const [coverUploadFailed, setCoverUploadFailed] = useState<string>("");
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
      const { data: prof } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", sessionData.session.user.id)
        .single();
      if (prof?.role && prof.role !== "chef") {
        setNonChefRole(prof.role);
        setLoading(false);
        return;
      }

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
    setRegError("");
    if (!coverFile && !chef?.cover_url) {
      setRegError("Please upload a kitchen cover photo.");
      return;
    }
    if (coverFile) {
      const err = validateFile(coverFile, IMAGE_TYPES, "Cover photo");
      if (err) {
        setRegError(err);
        return;
      }
    }
    if (fssaiFile) {
      const err = validateFile(fssaiFile, DOC_TYPES, "FSSAI document");
      if (err) {
        setRegError(err);
        return;
      }
    }
    if (idFile) {
      const err = validateFile(idFile, DOC_TYPES, "ID proof");
      if (err) {
        setRegError(err);
        return;
      }
    }

    setSavingKitchen(true);
    try {
      // Step 1: Register or update kitchen row first to obtain chef.id
      const res = await apiFetch<{ chef: ChefProfile }>("/api/chef/register", {
        method: "POST",
        body: JSON.stringify({
          kitchen_name: kitchenName.trim(),
          bio: bio.trim(),
          fssai_number: fssaiNumber.trim(),
          area: area.trim(),
          pincode: pincode.trim(),
          cover_url: chef?.cover_url || "",
        }),
      });
      const chefId = res.chef.id;

      // Step 2: Upload cover photo into dish-photos/${chef.id}/ and PATCH /api/chef/kitchen/cover
      if (coverFile) {
        try {
          const ext = coverFile.name.split(".").pop() || "jpg";
          const path = `${chefId}/cover_${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, coverFile);
          if (upErr) throw upErr;
          const coverUrl = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
          await apiFetch("/api/chef/kitchen/cover", {
            method: "PATCH",
            body: JSON.stringify({ cover_url: coverUrl }),
          });
          setCoverUploadFailed("");
        } catch (coverErr: unknown) {
          const msg = coverErr instanceof Error ? coverErr.message : "Cover photo upload failed.";
          setCoverUploadFailed(msg);
          showToast("Kitchen saved, but cover upload failed. You can retry below.", "error");
          await loadChefData();
          return;
        }
      }

      // Step 3: Upload verification docs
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

  const handleChangeCover = async (file: File) => {
    if (!chef) return;
    const err = validateFile(file, IMAGE_TYPES, "Cover photo");
    if (err) {
      showToast(err, "error");
      return;
    }
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${chef.id}/cover_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, file);
      if (upErr) throw upErr;
      const cover_url = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
      await apiFetch("/api/chef/kitchen/cover", {
        method: "PATCH",
        body: JSON.stringify({ cover_url }),
      });
      showToast("Kitchen cover updated!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update cover.", "error");
    }
  };

  const handleChangeAvatar = async (file: File) => {
    if (!chef) return;
    const err = validateFile(file, IMAGE_TYPES, "Profile photo");
    if (err) {
      showToast(err, "error");
      return;
    }
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${chef.id}/avatar_${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("dish-photos").upload(path, file);
      if (upErr) throw upErr;
      const avatar_url = supabase.storage.from("dish-photos").getPublicUrl(path).data.publicUrl;
      await apiFetch("/api/chef/kitchen/avatar", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url }),
      });
      showToast("Chef profile photo updated!", "success");
      loadChefData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update profile photo.", "error");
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
        const err = validateFile(editPhoto, IMAGE_TYPES, "Dish photo");
        if (err) {
          showToast(err, "error");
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
        const err = validateFile(dishPhoto, IMAGE_TYPES, "Dish photo");
        if (err) {
          showToast(err, "error");
          return;
        }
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

  if (nonChefRole) {
    return (
      <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-4">
        <h1 className="font-serif text-xl font-bold text-cocoa">This is a customer account</h1>
        <p className="text-sm text-stone-600">
          Chef features need a chef account. Sign out and register at the Chef Portal, or return home.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/chef/login");
            }}
            className="px-4 py-2 rounded-xl bg-chilli text-white text-sm font-semibold min-h-[44px]"
          >
            Sign Out
          </button>
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="px-4 py-2 rounded-xl border border-stone-300 text-sm font-semibold min-h-[44px]"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  if (!chef || chef.status === "pending" || chef.status === "rejected") {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <BackButton fallback="/" label="Back to Home" />

        {chef?.status === "pending" && (
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-2">
              <h1 className="text-xl font-bold text-amber-900">Verification in Progress</h1>
              <p className="text-sm text-amber-800">
                Your kitchen <strong>{chef.kitchen_name}</strong> is under review. Until approved, it is hidden from customers.
              </p>
            </div>

            {coverUploadFailed && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-3">
                <p className="text-xs text-chilli font-medium">Cover upload failed: {coverUploadFailed}</p>
                {coverFile && (
                  <button
                    type="button"
                    onClick={() => handleChangeCover(coverFile)}
                    className="px-3 py-2 rounded-xl bg-chilli text-white text-xs font-semibold min-h-[44px] shrink-0"
                  >
                    Retry upload
                  </button>
                )}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-warm">
              <div className="relative h-40 w-full bg-stone-100">
                <Image
                  src={chef.cover_url || getKitchenCover(chef.id)}
                  alt={chef.kitchen_name}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 600px"
                />
              </div>
              <div className="p-4 space-y-2">
                <p className="font-bold text-cocoa">{chef.kitchen_name}</p>
                <p className="text-xs text-stone-500">{chef.area} ({chef.pincode})</p>
                {!chef.cover_url && (
                  <p className="text-xs font-semibold text-amber-800">
                    Admins need a cover photo to approve your kitchen.
                  </p>
                )}
                <label className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-turmeric/20 text-cocoa text-xs font-bold cursor-pointer min-h-[44px]">
                  {chef.cover_url ? "Change cover photo" : "Add cover photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleChangeCover(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}
        {chef?.status === "rejected" && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 space-y-2">
            <h1 className="text-xl font-bold text-red-900">Verification Rejected</h1>
            <p className="text-sm text-red-800"><strong>Reason:</strong> {chef.rejection_reason}</p>
          </div>
        )}
        {(!chef || chef.status === "rejected") && (
          <form onSubmit={handleRegisterSubmit} className="bg-white rounded-2xl border p-6 space-y-5 shadow-warm">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold text-stone-500">
                <span className="text-curry">1. Account ✓</span>
                <span className="text-chilli">2. Kitchen &amp; Cover</span>
                <span>3. Documents</span>
              </div>
              <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
                <div className="h-full w-2/3 bg-chilli rounded-full" />
              </div>
            </div>

            <h2 className="font-serif text-xl font-bold text-cocoa">
              {chef ? "Resubmit Kitchen" : "Register Your Home Kitchen"}
            </h2>

            <div>
              <label htmlFor="reg-kitchen-name" className="block text-xs font-medium text-stone-700 mb-1">
                Kitchen Name
              </label>
              <input id="reg-kitchen-name" type="text" value={kitchenName} onChange={(e) => setKitchenName(e.target.value)} placeholder="e.g. Ananya's Homely Tiffins" required className="w-full rounded-xl border px-3 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="reg-bio" className="block text-xs font-medium text-stone-700 mb-1">
                Kitchen Story / Bio
              </label>
              <textarea id="reg-bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell neighbours about your cooking style" rows={2} className="w-full rounded-xl border px-3 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="reg-fssai-num" className="block text-xs font-medium text-stone-700 mb-1">
                FSSAI Registration Number
              </label>
              <input id="reg-fssai-num" type="text" value={fssaiNumber} onChange={(e) => setFssaiNumber(e.target.value)} placeholder="14-digit FSSAI number" required className="w-full rounded-xl border px-3 py-2 text-sm" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-area" className="block text-xs font-medium text-stone-700 mb-1">Area</label>
                <input id="reg-area" type="text" value={area} onChange={(e) => setArea(e.target.value)} required className="w-full rounded-xl border px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="reg-pincode" className="block text-xs font-medium text-stone-700 mb-1">Pincode</label>
                <input id="reg-pincode" type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} required className="w-full rounded-xl border px-3 py-2 text-sm" />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="cover-upload" className="block text-sm font-medium text-stone-700">
                Kitchen Cover Photo (Required)
              </label>
              <p className="text-xs text-stone-500">JPEG, PNG, or WebP under 5 MB.</p>
              {(coverPreview || chef?.cover_url) && (
                <div className="relative w-full aspect-video rounded-xl overflow-hidden border">
                  <Image
                    src={coverPreview || chef?.cover_url || ""}
                    alt="Kitchen cover preview"
                    fill
                    unoptimized
                    className="object-cover"
                    sizes="500px"
                  />
                </div>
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
                Step 3: FSSAI Licence Certificate
              </label>
              <p className="text-xs text-stone-500">PDF, JPEG, PNG, or WebP under 5 MB.</p>
              <input id="fssai-upload" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFssaiFile(e.target.files?.[0] || null)} className="text-sm block w-full" />
            </div>

            <div className="space-y-1">
              <label htmlFor="id-upload" className="block text-sm font-medium text-stone-700">
                Government ID Proof
              </label>
              <p className="text-xs text-stone-500">Aadhaar, PAN, or Passport (PDF or image under 5 MB).</p>
              <input id="id-upload" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setIdFile(e.target.files?.[0] || null)} className="text-sm block w-full" />
            </div>

            {regError && <p className="text-xs text-chilli font-medium">{regError}</p>}

            <button type="submit" disabled={savingKitchen} className="w-full rounded-xl bg-chilli text-white font-semibold py-2.5 min-h-[44px]">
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
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        {tab !== "kanban" ? (
          <button
            type="button"
            onClick={() => setTab("kanban")}
            className="text-sm font-medium text-cocoa min-h-[44px] px-2"
          >
            ← Orders
          </button>
        ) : (
          <BackButton fallback="/" label="Home" />
        )}
        <span className="font-serif font-bold text-sm text-cocoa truncate px-2">{chef.kitchen_name}</span>
        <span className="w-11" />
      </div>

      {coverUploadFailed && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <p className="text-xs text-chilli font-medium">Cover upload failed: {coverUploadFailed}</p>
          {coverFile && (
            <button
              type="button"
              onClick={() => handleChangeCover(coverFile)}
              className="px-3 py-2 rounded-xl bg-chilli text-white text-xs font-semibold min-h-[44px] shrink-0"
            >
              Retry upload
            </button>
          )}
        </div>
      )}

      {!chef.cover_url && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-amber-900">
            Add a cover photo so customers can see your kitchen
          </p>
          <button
            onClick={() => setTab("cover")}
            className="px-3 py-2 rounded-xl bg-chilli text-white text-xs font-semibold min-h-[44px]"
          >
            Add Cover
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-cocoa">{chef.kitchen_name}</h1>
          <p className="text-sm text-stone-500">{chef.area} • Rating {stats.rating_avg} ★ ({stats.rating_count})</p>
        </div>
        <button
          onClick={handleToggleKitchenOpen}
          className={`px-4 py-2 rounded-xl text-sm font-semibold min-h-[44px] ${
            chef.is_open !== false ? "bg-curry text-white" : "bg-stone-200 text-stone-700"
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
          <p className="text-2xl font-bold mt-1 text-chilli">{waitingCount}</p>
        </div>
        <div className="bg-white rounded-2xl border p-4">
          <p className="text-xs text-stone-500">Average Rating</p>
          <p className="text-2xl font-bold mt-1">{stats.rating_avg} ★</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-stone-200 pb-2">
        {(
          [
            ["kanban", "Live Orders"],
            ["menu", "Menu"],
            ["inventory", `Inventory (${lowStockDishes.length} low)`],
            ["reviews", "Reviews"],
            ["cover", "Kitchen Cover"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap min-h-[44px] ${
              tab === id ? "bg-chilli text-white" : "bg-white border border-stone-200 text-stone-700"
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
                            <button onClick={() => handleOrderAction(o.id, "preparing")} className="flex-1 py-2 rounded-lg bg-curry text-white text-xs font-semibold min-h-[44px]">
                              Accept
                            </button>
                            <button onClick={() => handleOrderAction(o.id, "rejected")} className="flex-1 py-2 rounded-lg bg-chilli text-white text-xs font-semibold min-h-[44px]">
                              Reject
                            </button>
                          </>
                        )}
                        {o.status === "accepted" && (
                          <button onClick={() => handleOrderAction(o.id, "preparing")} className="w-full py-2 rounded-lg bg-chilli text-white text-xs font-semibold min-h-[44px]">
                            Mark Preparing
                          </button>
                        )}
                        {o.status === "preparing" && (
                          <button onClick={() => handleOrderAction(o.id, "out_for_delivery")} className="w-full py-2 rounded-lg bg-chilli text-white text-xs font-semibold min-h-[44px]">
                            Out for delivery
                          </button>
                        )}
                        {(o.status === "ready" || o.status === "out_for_delivery") && (
                          <button onClick={() => handleOrderAction(o.id, "delivered")} className="w-full py-2 rounded-lg bg-curry text-white text-xs font-semibold min-h-[44px]">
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
            <label htmlFor="new-cat-name" className="sr-only">New category name</label>
            <input id="new-cat-name" type="text" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="New category (e.g. Thalis)" className="flex-1 rounded-xl border px-3 py-2 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-cocoa text-white text-sm font-semibold min-h-[44px]">
              Add Category
            </button>
          </form>

          <form onSubmit={handleAddDish} className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="font-bold text-lg">Add Dish</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="add-dish-name" className="sr-only">Dish name</label>
                <input id="add-dish-name" type="text" placeholder="Dish name" value={dishName} onChange={(e) => setDishName(e.target.value)} required className="w-full rounded-xl border px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="add-dish-cat" className="sr-only">Category</label>
                <select id="add-dish-cat" value={dishCategoryId} onChange={(e) => setDishCategoryId(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="add-dish-price" className="sr-only">Price</label>
                <input id="add-dish-price" type="number" placeholder="Price (₹)" value={dishPrice} onChange={(e) => setDishPrice(e.target.value)} required className="w-full rounded-xl border px-3 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="add-dish-stock" className="sr-only">Stock count</label>
                <input id="add-dish-stock" type="number" placeholder="Stock count" value={dishStock} onChange={(e) => setDishStock(e.target.value)} required className="w-full rounded-xl border px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label htmlFor="add-dish-desc" className="sr-only">Description</label>
              <textarea id="add-dish-desc" placeholder="Description" value={dishDesc} onChange={(e) => setDishDesc(e.target.value)} rows={2} className="w-full rounded-xl border px-3 py-2 text-sm" />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={dishIsVeg} onChange={(e) => setDishIsVeg(e.target.checked)} /> Pure Veg
              </label>
              <div>
                <label htmlFor="add-dish-photo" className="sr-only">Dish photo</label>
                <input id="add-dish-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setDishPhoto(e.target.files?.[0] || null)} className="text-sm" />
              </div>
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-chilli text-white font-semibold text-sm min-h-[44px]">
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
                      d.is_available ? "bg-emerald-50 text-curry" : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {d.is_available ? "Available" : "Hidden"}
                  </button>
                  <button
                    onClick={() => setDeletingDish(d)}
                    className="px-3 py-2 rounded-xl bg-red-50 text-chilli text-xs font-semibold min-h-[44px]"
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
            <button onClick={handleBulkRestock} className="px-4 py-2 rounded-xl bg-chilli text-white text-sm font-semibold min-h-[44px]">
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
                    aria-label={`Decrease stock for ${d.name}`}
                    onClick={() =>
                      setRestockMap((prev) => ({ ...prev, [d.id]: Math.max(0, (prev[d.id] ?? 0) - 1) }))
                    }
                    className="w-10 h-11 rounded-xl border border-stone-300 font-bold"
                  >
                    -
                  </button>
                  <label htmlFor={`stock-${d.id}`} className="sr-only">Stock count for {d.name}</label>
                  <input
                    id={`stock-${d.id}`}
                    type="number"
                    min={0}
                    value={restockMap[d.id] ?? 0}
                    onChange={(e) => setRestockMap((prev) => ({ ...prev, [d.id]: Number(e.target.value) }))}
                    className="w-20 rounded-xl border px-3 py-2 text-sm text-center"
                  />
                  <button
                    type="button"
                    aria-label={`Increase stock for ${d.name}`}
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
                  <span className="text-turmeric font-bold">★ {r.stars}/5</span>
                </div>
                {r.review && <p className="text-sm text-stone-600 mt-1">{r.review}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "cover" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="font-bold text-lg">Kitchen Cover Photo</h2>
            <div className="relative w-full aspect-video rounded-xl overflow-hidden border">
              <Image
                src={chef.cover_url || getKitchenCover(chef.id)}
                alt={chef.kitchen_name}
                fill
                className="object-cover"
                sizes="450px"
              />
            </div>
            <label htmlFor="change-cover" className="block text-xs font-medium text-stone-600">
              Change Cover (JPEG, PNG, WebP under 5 MB)
            </label>
            <input
              id="change-cover"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleChangeCover(f);
              }}
              className="text-sm block w-full"
            />
          </div>

          <div className="bg-white rounded-2xl border p-5 space-y-4">
            <h2 className="font-bold text-lg">Chef Profile Photo</h2>
            <div className="flex items-center gap-4">
              {chef.avatar_url ? (
                <div className="relative w-20 h-20 rounded-full overflow-hidden border">
                  <Image src={chef.avatar_url} alt="Chef avatar" fill className="object-cover" sizes="80px" />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full bg-turmeric/20 flex items-center justify-center font-serif font-bold text-xl text-cocoa">
                  {chef.kitchen_name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex-1 space-y-1">
                <label htmlFor="change-avatar" className="block text-xs font-medium text-stone-600">
                  Upload Chef Photo (JPEG, PNG, WebP under 5 MB)
                </label>
                <input
                  id="change-avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleChangeAvatar(f);
                  }}
                  className="text-sm block w-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {editingDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditDish} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Dish</h3>
              <button type="button" onClick={() => setEditingDish(null)} className="text-xs font-semibold text-stone-500 min-h-[44px] px-2">
                Close
              </button>
            </div>
            <div>
              <label htmlFor="edit-dish-name" className="block text-xs font-medium text-stone-700 mb-1">Dish Name</label>
              <input
                id="edit-dish-name"
                type="text"
                value={editingDish.name}
                onChange={(e) => setEditingDish({ ...editingDish, name: e.target.value })}
                required
                className="w-full rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-dish-desc" className="block text-xs font-medium text-stone-700 mb-1">Description</label>
              <textarea
                id="edit-dish-desc"
                value={editingDish.description}
                onChange={(e) => setEditingDish({ ...editingDish, description: e.target.value })}
                rows={2}
                className="w-full rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-dish-cat" className="block text-xs font-medium text-stone-700 mb-1">Category</label>
              <select
                id="edit-dish-cat"
                value={editingDish.category_id || ""}
                onChange={(e) => setEditingDish({ ...editingDish, category_id: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm"
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-dish-price" className="block text-xs font-medium text-stone-700 mb-1">Price (₹)</label>
                <input
                  id="edit-dish-price"
                  type="number"
                  value={editingDish.price}
                  onChange={(e) => setEditingDish({ ...editingDish, price: Number(e.target.value) })}
                  required
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-dish-stock" className="block text-xs font-medium text-stone-700 mb-1">Stock</label>
                <input
                  id="edit-dish-stock"
                  type="number"
                  value={editingDish.stock_count}
                  onChange={(e) => setEditingDish({ ...editingDish, stock_count: Number(e.target.value) })}
                  required
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editingDish.is_veg}
                onChange={(e) => setEditingDish({ ...editingDish, is_veg: e.target.checked })}
              />
              Pure Veg
            </label>
            <div>
              <label htmlFor="edit-dish-photo" className="block text-xs font-medium text-stone-700 mb-1">Replace Dish Photo</label>
              <input id="edit-dish-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setEditPhoto(e.target.files?.[0] || null)} className="text-sm" />
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setEditingDish(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-xl bg-chilli text-white py-2 text-sm font-semibold min-h-[44px]">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingDish && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Delete Dish?</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setDeletingDish(null)}
                className="w-11 h-11 rounded-xl hover:bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-600">
              Are you sure you want to remove <strong>{deletingDish.name}</strong> from your menu?
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeletingDish(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button
                onClick={() => handleDeleteDish(deletingDish.id)}
                className="flex-1 rounded-xl bg-chilli text-white py-2 text-sm font-semibold min-h-[44px]"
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
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Reject Order</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setRejectOrderId(null)}
                className="w-11 h-11 rounded-xl hover:bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label htmlFor="reject-order-reason" className="sr-only">Rejection reason</label>
            <textarea
              id="reject-order-reason"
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
                className="flex-1 rounded-xl bg-chilli text-white py-2 text-sm font-semibold disabled:opacity-50 min-h-[44px]"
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
