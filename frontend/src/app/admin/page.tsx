"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { RefreshCw, X, ShieldAlert, Search, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { BackButton } from "@/components/BackButton";
import { getKitchenCover } from "@/lib/foodImages";
import { validateFile, fileToBase64 } from "@/lib/validateFile";

type AdminTab = "dashboard" | "kitchens" | "users" | "orders" | "reviews" | "add" | "activity";

interface AdminDashboard {
  total_orders: number;
  total_revenue: number;
  pending_verifications: number;
  orders_per_day: { date: string; count: number }[];
  top_chefs: { chef_id: string; kitchen_name: string; orders: number }[];
  top_dishes: { dish_id: string; name: string; qty: number }[];
  recommender_eval: {
    cf_precision_at_5: number;
    baseline_precision_at_5: number;
    beats_baseline: boolean;
    eval_summary: string;
  };
}

interface ChefRow {
  id: string;
  profile_id: string;
  kitchen_name: string;
  fssai_number: string;
  area: string;
  pincode: string;
  status: string;
  cover_url?: string;
  cuisines?: string[];
  rating_avg?: number;
  rating_count?: number;
  rejection_reason?: string;
  suspended_reason?: string;
  profiles?: { full_name?: string; phone?: string; email?: string; is_disabled?: boolean };
  docs: { id: string; doc_type: string; signed_url: string }[];
}

interface KitchenDetail {
  chef: ChefRow;
  dishes: { id: string; name: string; category: string; is_veg: boolean; price: number; stock_count: number; is_available: boolean; sold_out: boolean }[];
  orders_count: number;
  audit_history: AuditLogRow[];
}

interface UserProfile {
  id: string;
  full_name: string;
  email?: string;
  phone?: string;
  email_verified?: boolean;
  phone_verified?: boolean;
  role: string;
  is_super_admin?: boolean;
  area: string;
  is_disabled: boolean;
  disabled_reason?: string;
  disabled_at?: string;
}

interface AdminOrder {
  id: string;
  status: string;
  total_amount: number;
  delivery_area: string;
  chefs?: { kitchen_name: string };
  profiles?: { full_name: string };
}

interface AdminReview {
  id: string;
  stars: number;
  review: string;
  is_hidden: boolean;
  dishes?: { name: string };
  chefs?: { kitchen_name: string };
}

interface AuditLogRow {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  created_at: string;
  profiles?: { full_name?: string; email?: string };
}

interface ConfirmActionState {
  title: string;
  description: string;
  requireReason: boolean;
  requireEmailMatch?: string;
  confirmLabel: string;
  tone: "danger" | "primary";
  onConfirm: (reason: string) => Promise<void>;
}

const CUISINE_OPTIONS = ["South Indian", "Kerala", "North Indian", "Mughlai", "Biryani", "Gujarati", "Bengali", "Snacks", "Sweets", "Thali"];

function formatIST(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminPortalPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>("dashboard");
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [recomputing, setRecomputing] = useState(false);
  const [kitchens, setKitchens] = useState<ChefRow[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);

  // Filters
  const [kitchenStatusFilter, setKitchenStatusFilter] = useState("all");
  const [kitchenSearch, setKitchenSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userSearch, setUserSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [activityActionFilter, setActivityActionFilter] = useState("");
  const [activityAdminFilter, setActivityAdminFilter] = useState("");

  // Drawer & Confirm modal
  const [drawerChefId, setDrawerChefId] = useState<string | null>(null);
  const [drawerData, setDrawerData] = useState<KitchenDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmActionState | null>(null);
  const [modalReason, setModalReason] = useState("");
  const [modalEmailConfirm, setModalEmailConfirm] = useState("");
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Add tab: Chef form
  const [chefName, setChefName] = useState("");
  const [chefEmail, setChefEmail] = useState("");
  const [chefPhone, setChefPhone] = useState("");
  const [kitchenName, setKitchenName] = useState("");
  const [chefArea, setChefArea] = useState("Indiranagar");
  const [chefPincode, setChefPincode] = useState("560038");
  const [chefCuisines, setChefCuisines] = useState<string[]>(["Home-Cooked"]);
  const [chefStatus, setChefStatus] = useState<"approved" | "pending">("approved");
  const [chefCoverFile, setChefCoverFile] = useState<File | null>(null);
  const [chefCoverPreview, setChefCoverPreview] = useState("");
  const [chefFormError, setChefFormError] = useState("");
  const [addingChef, setAddingChef] = useState(false);

  // Add tab: Dish form
  const [dishKitchenSearch, setDishKitchenSearch] = useState("");
  const [dishKitchenId, setDishKitchenId] = useState("");
  const [dishName, setDishName] = useState("");
  const [dishDesc, setDishDesc] = useState("");
  const [dishPrice, setDishPrice] = useState("");
  const [dishCategory, setDishCategory] = useState("Meals");
  const [dishIsVeg, setDishIsVeg] = useState(true);
  const [dishStock, setDishStock] = useState("15");
  const [dishPhotoFile, setDishPhotoFile] = useState<File | null>(null);
  const [dishPhotoPreview, setDishPhotoPreview] = useState("");
  const [dishFormError, setDishFormError] = useState("");
  const [addingDish, setAddingDish] = useState(false);

  // Add tab: Admin form
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [addingAdmin, setAddingAdmin] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.replace("/auth?next=/admin");
      return;
    }
    try {
      const me = await apiFetch<{ id: string; role: string; is_super_admin: boolean }>("/api/admin/me");
      if (me.role !== "admin") {
        setIsAdmin(false);
        return;
      }
      setIsAdmin(true);
      setIsSuperAdmin(Boolean(me.is_super_admin));

      const [dash, ver, usr, ord, rev, act] = await Promise.all([
        apiFetch<AdminDashboard>("/api/admin/dashboard"),
        apiFetch<{ chefs: ChefRow[] }>("/api/admin/verifications"),
        apiFetch<{ users: UserProfile[] }>("/api/admin/users"),
        apiFetch<{ orders: AdminOrder[] }>("/api/admin/orders"),
        apiFetch<{ reviews: AdminReview[] }>("/api/admin/reviews"),
        apiFetch<{ logs: AuditLogRow[] }>("/api/admin/activity"),
      ]);
      setDashboard(dash);
      setKitchens(ver.chefs);
      setUsers(usr.users);
      setOrders(ord.orders);
      setReviews(rev.reviews);
      setLogs(act.logs);
      if (!dishKitchenId && ver.chefs.length > 0) {
        setDishKitchenId(ver.chefs[0].id);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load admin data.";
      if (msg.toLowerCase().includes("permission")) {
        setIsAdmin(false);
      } else {
        setLoadError(msg);
        showToast(msg, "error");
      }
    } finally {
      setLoading(false);
    }
  }, [router, showToast, dishKitchenId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openKitchenDrawer = async (chefId: string) => {
    setDrawerChefId(chefId);
    setDrawerLoading(true);
    setDrawerData(null);
    try {
      const res = await apiFetch<KitchenDetail>(`/api/admin/kitchens/${chefId}`);
      setDrawerData(res);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load kitchen details.", "error");
    } finally {
      setDrawerLoading(false);
    }
  };

  const openConfirm = (cfg: ConfirmActionState) => {
    setModalReason("");
    setModalEmailConfirm("");
    setConfirmModal(cfg);
  };

  const submitConfirmModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmModal) return;
    if (confirmModal.requireReason && !modalReason.trim()) {
      showToast("Please enter a reason.", "error");
      return;
    }
    if (
      confirmModal.requireEmailMatch &&
      modalEmailConfirm.trim().toLowerCase() !== confirmModal.requireEmailMatch.toLowerCase()
    ) {
      showToast("Email confirmation does not match.", "error");
      return;
    }
    setModalSubmitting(true);
    try {
      await confirmModal.onConfirm(modalReason.trim());
      setConfirmModal(null);
      await loadAll();
      if (drawerChefId) openKitchenDrawer(drawerChefId);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleRecompute = async () => {
    setRecomputing(true);
    try {
      const res = await apiFetch<AdminDashboard["recommender_eval"]>("/api/admin/recommender/recompute", {
        method: "POST",
      });
      setDashboard((prev) => (prev ? { ...prev, recommender_eval: res } : prev));
      showToast("Recommendations recomputed!", "success");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Recompute failed.", "error");
    } finally {
      setRecomputing(false);
    }
  };

  const toggleReviewVisibility = async (r: AdminReview) => {
    try {
      await apiFetch(`/api/admin/reviews/${r.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: !r.is_hidden }),
      });
      showToast(`Review ${!r.is_hidden ? "hidden" : "restored"}.`, "success");
      loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    }
  };

  const handleAddChef = async (e: React.FormEvent) => {
    e.preventDefault();
    setChefFormError("");
    if (chefName.trim().length < 2) return setChefFormError("Enter chef full name.");
    if (!chefEmail.includes("@")) return setChefFormError("Enter a valid email address.");
    if (!/^[6-9]\d{9}$/.test(chefPhone.trim())) return setChefFormError("Enter a valid 10-digit Indian phone number.");
    if (kitchenName.trim().length < 2) return setChefFormError("Enter a kitchen name.");
    if (!/^[1-9]\d{5}$/.test(chefPincode.trim())) return setChefFormError("Enter a valid 6-digit pincode.");
    if (!chefCoverFile) return setChefFormError("Please upload a kitchen cover photo.");
    const fileErr = validateFile(chefCoverFile, false);
    if (fileErr) return setChefFormError(fileErr);

    setAddingChef(true);
    try {
      const coverB64 = await fileToBase64(chefCoverFile);
      await apiFetch("/api/admin/chefs", {
        method: "POST",
        body: JSON.stringify({
          full_name: chefName.trim(),
          email: chefEmail.trim(),
          phone: chefPhone.trim(),
          kitchen_name: kitchenName.trim(),
          area: chefArea.trim(),
          pincode: chefPincode.trim(),
          cuisines: chefCuisines,
          status: chefStatus,
          cover_base64: coverB64,
          cover_content_type: chefCoverFile.type,
        }),
      });
      showToast("Kitchen created successfully!", "success");
      setChefName("");
      setChefEmail("");
      setChefPhone("");
      setKitchenName("");
      setChefCoverFile(null);
      setChefCoverPreview("");
      await loadAll();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create kitchen.";
      setChefFormError(msg);
      showToast(msg, "error");
    } finally {
      setAddingChef(false);
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setDishFormError("");
    if (!dishKitchenId) return setDishFormError("Select a kitchen.");
    if (dishName.trim().length < 2) return setDishFormError("Enter a dish name.");
    const price = Number(dishPrice);
    if (!price || price <= 0) return setDishFormError("Enter a valid price.");
    if (dishPhotoFile) {
      const err = validateFile(dishPhotoFile, false);
      if (err) return setDishFormError(err);
    }

    setAddingDish(true);
    try {
      const photoB64 = dishPhotoFile ? await fileToBase64(dishPhotoFile) : "";
      await apiFetch(`/api/admin/chefs/${dishKitchenId}/dishes`, {
        method: "POST",
        body: JSON.stringify({
          name: dishName.trim(),
          description: dishDesc.trim(),
          price,
          is_veg: dishIsVeg,
          category: dishCategory.trim() || "Meals",
          stock_count: Number(dishStock) || 0,
          photo_base64: photoB64,
          photo_content_type: dishPhotoFile?.type || "",
        }),
      });
      showToast("Dish added to kitchen!", "success");
      setDishName("");
      setDishDesc("");
      setDishPrice("");
      setDishPhotoFile(null);
      setDishPhotoPreview("");
      await loadAll();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not add dish.";
      setDishFormError(msg);
      showToast(msg, "error");
    } finally {
      setAddingDish(false);
    }
  };

  if (loading && isAdmin === null) return <ListSkeleton rows={5} />;

  if (isAdmin === false) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-4 my-8">
        <ShieldAlert className="w-10 h-10 text-chilli mx-auto" />
        <h1 className="font-serif text-2xl font-bold text-cocoa">Admins only</h1>
        <p className="text-sm text-stone-600">You need an admin account to access this portal.</p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-chilli text-white font-semibold text-sm min-h-[44px]"
        >
          Back to home
        </Link>
      </div>
    );
  }

  const filteredKitchens = kitchens.filter((k) => {
    if (kitchenStatusFilter !== "all" && k.status !== kitchenStatusFilter) return false;
    if (kitchenSearch.trim()) {
      const q = kitchenSearch.toLowerCase();
      const hay = `${k.kitchen_name} ${k.profiles?.full_name || ""} ${k.profiles?.email || ""} ${k.area}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredUsers = users.filter((u) => {
    if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      const hay = `${u.full_name} ${u.email || ""} ${u.phone || ""} ${u.area || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredOrders = orders.filter((o) => !orderStatusFilter || o.status === orderStatusFilter);

  const filteredLogs = logs.filter((l) => {
    if (activityActionFilter && l.action !== activityActionFilter) return false;
    if (activityAdminFilter && l.admin_id !== activityAdminFilter) return false;
    return true;
  });

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action)));
  const uniqueAdmins = Array.from(
    new Map(logs.filter((l) => l.admin_id).map((l) => [l.admin_id, l.profiles?.full_name || l.profiles?.email || l.admin_id])).entries()
  );

  const tabs: { id: AdminTab; label: string }[] = [
    { id: "dashboard", label: "Dashboard" },
    { id: "kitchens", label: "Kitchens" },
    { id: "users", label: "Users" },
    { id: "orders", label: "Orders" },
    { id: "reviews", label: "Reviews" },
    { id: "add", label: "Add" },
    { id: "activity", label: "Activity" },
  ];

  const renderErrorState = () => (
    <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center space-y-3">
      <p className="text-sm font-semibold text-chilli">{loadError}</p>
      <button
        type="button"
        onClick={loadAll}
        className="px-4 py-2 rounded-xl bg-chilli text-white text-sm font-semibold min-h-[44px]"
      >
        Retry
      </button>
    </div>
  );

  return (
    <div className="space-y-6 pb-10">
      <div className="md:hidden sticky top-0 z-30 -mx-4 px-4 py-2 bg-cream/95 backdrop-blur border-b border-stone-200 flex items-center justify-between">
        <BackButton fallback="/" label="Back" />
        <span className="font-serif font-bold text-cocoa">Admin Portal</span>
        <span className="w-11" />
      </div>

      <div className="hidden md:flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BackButton fallback="/" label="Home" />
          <h1 className="font-serif text-2xl font-bold text-cocoa">Admin Portal</h1>
          {isSuperAdmin && (
            <span className="px-2.5 py-1 rounded-full bg-turmeric/20 text-cocoa text-xs font-bold">
              Super Admin
            </span>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex gap-2 overflow-x-auto pb-2 no-scrollbar border-b border-stone-200"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px] ${
              tab === t.id ? "bg-chilli text-white" : "bg-white border border-stone-200 text-stone-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loadError ? (
        renderErrorState()
      ) : loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          {tab === "dashboard" && (
            dashboard ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl border p-4">
                    <p className="text-xs text-stone-500">Total Orders</p>
                    <p className="text-2xl font-bold mt-1">{dashboard.total_orders}</p>
                  </div>
                  <div className="bg-white rounded-2xl border p-4">
                    <p className="text-xs text-stone-500">Total Revenue</p>
                    <p className="text-2xl font-bold mt-1">₹{dashboard.total_revenue}</p>
                  </div>
                  <div className="bg-white rounded-2xl border p-4">
                    <p className="text-xs text-stone-500">Pending Verifications</p>
                    <p className="text-2xl font-bold mt-1">{dashboard.pending_verifications}</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-bold">Recommender Evaluation (20% Held-Out Split)</h2>
                    <p className="text-sm text-stone-700">{dashboard.recommender_eval.eval_summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRecompute}
                    disabled={recomputing}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cocoa text-white text-xs font-semibold min-h-[44px] disabled:opacity-60 shrink-0"
                  >
                    <RefreshCw className={`w-4 h-4 ${recomputing ? "animate-spin" : ""}`} />
                    {recomputing ? "Recomputing..." : "Recompute recommendations"}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white rounded-2xl border p-5 space-y-2">
                    <h2 className="font-bold">Top 5 Chefs</h2>
                    {dashboard.top_chefs.length === 0 ? (
                      <p className="text-sm text-stone-500">No orders yet.</p>
                    ) : (
                      dashboard.top_chefs.map((c) => (
                        <div key={c.chef_id} className="flex justify-between text-sm">
                          <span>{c.kitchen_name}</span>
                          <span className="font-semibold">{c.orders} orders</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="bg-white rounded-2xl border p-5 space-y-2">
                    <h2 className="font-bold">Top 5 Dishes</h2>
                    {dashboard.top_dishes.length === 0 ? (
                      <p className="text-sm text-stone-500">No dishes sold yet.</p>
                    ) : (
                      dashboard.top_dishes.map((d) => (
                        <div key={d.dish_id} className="flex justify-between text-sm">
                          <span>{d.name}</span>
                          <span className="font-semibold">{d.qty} sold</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                No dashboard metrics available yet.
              </div>
            )
          )}

          {tab === "kitchens" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <label htmlFor="kitchen-search" className="sr-only">Search kitchens</label>
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="kitchen-search"
                    type="text"
                    value={kitchenSearch}
                    onChange={(e) => setKitchenSearch(e.target.value)}
                    placeholder="Search kitchen, chef name, or email..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 bg-white text-sm min-h-[44px]"
                  />
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {["all", "pending", "approved", "rejected", "suspended"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setKitchenStatusFilter(st)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize min-h-[44px] ${
                        kitchenStatusFilter === st
                          ? "bg-cocoa text-white"
                          : "bg-white border border-stone-200 text-stone-700"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredKitchens.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                  No kitchens match your filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredKitchens.map((c) => (
                    <div
                      key={c.id}
                      className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => openKitchenDrawer(c.id)}
                        className="flex items-center gap-3 text-left flex-1 min-h-[44px]"
                      >
                        <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-stone-100 shrink-0">
                          <Image
                            src={c.cover_url || getKitchenCover(c.id, c.cuisines)}
                            alt={c.kitchen_name}
                            fill
                            className="object-cover"
                            sizes="64px"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-bold text-cocoa truncate">{c.kitchen_name}</p>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                                c.status === "approved"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : c.status === "suspended" || c.status === "rejected"
                                  ? "bg-red-50 text-red-700"
                                  : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <p className="text-xs text-stone-500 truncate">
                            {c.profiles?.full_name || "Chef"} • {c.profiles?.email || "—"} • {c.area} ({c.pincode})
                          </p>
                          <p className="text-xs text-stone-500">FSSAI: {c.fssai_number}</p>
                        </div>
                      </button>

                      <div className="flex flex-wrap gap-2">
                        {c.status === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openConfirm({
                                  title: `Approve ${c.kitchen_name}?`,
                                  description: "This kitchen will become visible to customers.",
                                  requireReason: false,
                                  confirmLabel: "Approve Kitchen",
                                  tone: "primary",
                                  onConfirm: async () => {
                                    await apiFetch(`/api/admin/verifications/${c.id}`, {
                                      method: "PATCH",
                                      body: JSON.stringify({ status: "approved" }),
                                    });
                                    showToast("Kitchen approved.", "success");
                                  },
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[44px]"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openConfirm({
                                  title: `Reject ${c.kitchen_name}`,
                                  description: "Provide a clear reason so the chef can fix and resubmit.",
                                  requireReason: true,
                                  confirmLabel: "Reject Kitchen",
                                  tone: "danger",
                                  onConfirm: async (reason) => {
                                    await apiFetch(`/api/admin/verifications/${c.id}`, {
                                      method: "PATCH",
                                      body: JSON.stringify({ status: "rejected", rejection_reason: reason }),
                                    });
                                    showToast("Kitchen rejected.", "info");
                                  },
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold min-h-[44px]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {c.status === "approved" && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openConfirm({
                                  title: `Suspend ${c.kitchen_name}`,
                                  description: "Revokes the chef's sign-in access and hides their kitchen immediately.",
                                  requireReason: true,
                                  confirmLabel: "Suspend Kitchen",
                                  tone: "danger",
                                  onConfirm: async (reason) => {
                                    await apiFetch(`/api/admin/chefs/${c.id}/suspend`, {
                                      method: "POST",
                                      body: JSON.stringify({ reason }),
                                    });
                                    showToast("Kitchen suspended.", "info");
                                  },
                                })
                              }
                              className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold min-h-[44px]"
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openConfirm({
                                  title: `Move ${c.kitchen_name} to Rejected`,
                                  description: "Removes kitchen from customer browse until resubmitted.",
                                  requireReason: true,
                                  confirmLabel: "Move to Rejected",
                                  tone: "danger",
                                  onConfirm: async (reason) => {
                                    await apiFetch(`/api/admin/verifications/${c.id}`, {
                                      method: "PATCH",
                                      body: JSON.stringify({ status: "rejected", rejection_reason: reason }),
                                    });
                                    showToast("Kitchen moved to rejected.", "info");
                                  },
                                })
                              }
                              className="px-3.5 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                            >
                              Move to Rejected
                            </button>
                          </>
                        )}
                        {c.status === "suspended" && (
                          <button
                            type="button"
                            onClick={() =>
                              openConfirm({
                                title: `Reactivate ${c.kitchen_name}`,
                                description: "Restores sign-in access and marks the kitchen approved.",
                                requireReason: false,
                                confirmLabel: "Reactivate",
                                tone: "primary",
                                onConfirm: async (reason) => {
                                  await apiFetch(`/api/admin/chefs/${c.id}/reactivate`, {
                                    method: "POST",
                                    body: JSON.stringify({ reason: reason || "Reactivated by admin" }),
                                  });
                                  showToast("Kitchen reactivated.", "success");
                                },
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[44px]"
                          >
                            Reactivate
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "users" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <label htmlFor="user-search" className="sr-only">Search users</label>
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="user-search"
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, or phone..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 bg-white text-sm min-h-[44px]"
                  />
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {["all", "customer", "chef", "admin"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setUserRoleFilter(r)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize min-h-[44px] ${
                        userRoleFilter === r ? "bg-cocoa text-white" : "bg-white border border-stone-200 text-stone-700"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                  No users found.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredUsers.map((u) => (
                    <div
                      key={u.id}
                      className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm">{u.full_name || "Unnamed"}</p>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 capitalize">
                            {u.role}
                          </span>
                          {u.is_super_admin && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-turmeric/20 text-cocoa">
                              Super Admin
                            </span>
                          )}
                          {u.is_disabled && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
                              Disabled {u.disabled_at ? `• ${formatIST(u.disabled_at)}` : ""}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {u.email || "No email"} • {u.phone || "No phone"} • {u.area || "No area"}
                        </p>
                        {u.is_disabled && u.disabled_reason && (
                          <p className="text-xs text-red-700">Reason: {u.disabled_reason}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openConfirm({
                              title: `${u.is_disabled ? "Enable" : "Disable"} ${u.full_name || u.email}`,
                              description: u.is_disabled
                                ? "Restores user sign-in access."
                                : "Bans this user from signing in or refreshing sessions.",
                              requireReason: true,
                              confirmLabel: u.is_disabled ? "Enable User" : "Disable User",
                              tone: u.is_disabled ? "primary" : "danger",
                              onConfirm: async (reason) => {
                                await apiFetch(`/api/admin/users/${u.id}/disable`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ is_disabled: !u.is_disabled, reason }),
                                });
                                showToast(`User ${u.is_disabled ? "enabled" : "disabled"}.`, "info");
                              },
                            })
                          }
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                        >
                          {u.is_disabled ? "Enable" : "Disable"}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            openConfirm({
                              title: `Force re-verify ${u.full_name || u.email}`,
                              description: "Clears email & phone verification flags.",
                              requireReason: true,
                              confirmLabel: "Force Re-verify",
                              tone: "primary",
                              onConfirm: async (reason) => {
                                await apiFetch(`/api/admin/users/${u.id}/force-reverify`, {
                                  method: "POST",
                                  body: JSON.stringify({ reason }),
                                });
                                showToast("Re-verification triggered.", "success");
                              },
                            })
                          }
                          className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                        >
                          Force Re-verify
                        </button>

                        {isSuperAdmin && !u.is_super_admin && u.role !== "chef" && (
                          <button
                            type="button"
                            onClick={() =>
                              openConfirm({
                                title: u.role === "admin" ? "Remove Admin Role" : "Promote to Admin",
                                description: `Change role for ${u.email || u.full_name}.`,
                                requireReason: true,
                                confirmLabel: u.role === "admin" ? "Remove Admin" : "Make Admin",
                                tone: u.role === "admin" ? "danger" : "primary",
                                onConfirm: async (reason) => {
                                  await apiFetch(`/api/admin/users/${u.id}/role`, {
                                    method: "PATCH",
                                    body: JSON.stringify({
                                      role: u.role === "admin" ? "customer" : "admin",
                                      reason,
                                    }),
                                  });
                                  showToast("User role updated.", "success");
                                },
                              })
                            }
                            className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                          >
                            {u.role === "admin" ? "Remove admin" : "Make admin"}
                          </button>
                        )}

                        {isSuperAdmin && !u.is_super_admin && u.email && (
                          <button
                            type="button"
                            onClick={() =>
                              openConfirm({
                                title: `Delete ${u.email}?`,
                                description: "Permanently deletes this user from Supabase Auth.",
                                requireReason: false,
                                requireEmailMatch: u.email,
                                confirmLabel: "Delete User",
                                tone: "danger",
                                onConfirm: async () => {
                                  await apiFetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
                                  showToast("User deleted.", "info");
                                },
                              })
                            }
                            className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold min-h-[44px]"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "orders" && (
            <div className="space-y-4">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {["", "placed", "accepted", "preparing", "out_for_delivery", "delivered", "cancelled", "rejected"].map((st) => (
                  <button
                    key={st || "all"}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize min-h-[44px] ${
                      orderStatusFilter === st ? "bg-cocoa text-white" : "bg-white border border-stone-200 text-stone-700"
                    }`}
                  >
                    {st ? st.replaceAll("_", " ") : "All"}
                  </button>
                ))}
              </div>
              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                  No orders found.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredOrders.map((o) => (
                    <div key={o.id} className="bg-white rounded-2xl border p-4 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-sm">
                          #{o.id.slice(0, 8)} • {o.chefs?.kitchen_name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {o.profiles?.full_name} • {o.delivery_area}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-sm">₹{o.total_amount}</p>
                        <p className="text-xs capitalize text-stone-500">{o.status.replaceAll("_", " ")}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "reviews" && (
            reviews.length === 0 ? (
              <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                No reviews yet.
              </div>
            ) : (
              <div className="space-y-2">
                {reviews.map((r) => (
                  <div key={r.id} className="bg-white rounded-2xl border p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-sm">
                        {r.dishes?.name} ({r.chefs?.kitchen_name}) • {r.stars}★
                      </p>
                      <p className="text-xs text-stone-600">{r.review}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleReviewVisibility(r)}
                      className="px-3 py-2 rounded-xl border text-xs font-semibold min-h-[44px] shrink-0"
                    >
                      {r.is_hidden ? "Restore" : "Hide"}
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === "add" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Add Chef / Kitchen */}
              <form onSubmit={handleAddChef} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
                <h2 className="font-serif text-lg font-bold text-cocoa">Add Chef / Kitchen</h2>
                {chefFormError && <p className="text-xs text-chilli font-medium">{chefFormError}</p>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="add-chef-name" className="block text-xs font-semibold mb-1">Chef Name</label>
                    <input
                      id="add-chef-name"
                      type="text"
                      required
                      value={chefName}
                      onChange={(e) => setChefName(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-chef-email" className="block text-xs font-semibold mb-1">Email</label>
                    <input
                      id="add-chef-email"
                      type="email"
                      required
                      value={chefEmail}
                      onChange={(e) => setChefEmail(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-chef-phone" className="block text-xs font-semibold mb-1">Phone (10 digits)</label>
                    <input
                      id="add-chef-phone"
                      type="tel"
                      required
                      value={chefPhone}
                      onChange={(e) => setChefPhone(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-kitchen-name" className="block text-xs font-semibold mb-1">Kitchen Name</label>
                    <input
                      id="add-kitchen-name"
                      type="text"
                      required
                      value={kitchenName}
                      onChange={(e) => setKitchenName(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-chef-area" className="block text-xs font-semibold mb-1">Area</label>
                    <input
                      id="add-chef-area"
                      type="text"
                      required
                      value={chefArea}
                      onChange={(e) => setChefArea(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="add-chef-pincode" className="block text-xs font-semibold mb-1">Pincode</label>
                    <input
                      id="add-chef-pincode"
                      type="text"
                      required
                      value={chefPincode}
                      onChange={(e) => setChefPincode(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold mb-1.5">Cuisines</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CUISINE_OPTIONS.map((c) => {
                      const active = chefCuisines.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setChefCuisines((prev) =>
                              active ? prev.filter((x) => x !== c) : [...prev, c]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-medium min-h-[36px] ${
                            active ? "bg-cocoa text-white" : "bg-stone-100 text-stone-700"
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label htmlFor="add-chef-status" className="text-xs font-semibold">Initial Status:</label>
                  <select
                    id="add-chef-status"
                    value={chefStatus}
                    onChange={(e) => setChefStatus(e.target.value as "approved" | "pending")}
                    className="rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="add-chef-cover" className="block text-xs font-semibold mb-1">
                    Cover Photo (JPEG/PNG/WebP, max 5 MB)
                  </label>
                  <input
                    id="add-chef-cover"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const err = validateFile(f, false);
                      if (err) {
                        setChefFormError(err);
                        return;
                      }
                      setChefCoverFile(f);
                      setChefCoverPreview(URL.createObjectURL(f));
                    }}
                    className="text-xs"
                  />
                  {chefCoverPreview && (
                    <div className="relative w-full h-36 rounded-xl overflow-hidden mt-2 border">
                      <Image src={chefCoverPreview} alt="Cover preview" fill className="object-cover" />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={addingChef}
                  className="w-full rounded-xl bg-chilli text-white font-semibold py-2.5 min-h-[44px] disabled:opacity-60"
                >
                  {addingChef ? "Creating Kitchen..." : "Create Chef & Kitchen"}
                </button>
              </form>

              <div className="space-y-6">
                {/* Add Dish to any Kitchen */}
                <form onSubmit={handleAddDish} className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
                  <h2 className="font-serif text-lg font-bold text-cocoa">Add Dish to Any Kitchen</h2>
                  {dishFormError && <p className="text-xs text-chilli font-medium">{dishFormError}</p>}

                  <div>
                    <label htmlFor="dish-kitchen-filter" className="block text-xs font-semibold mb-1">Search Kitchen</label>
                    <input
                      id="dish-kitchen-filter"
                      type="text"
                      value={dishKitchenSearch}
                      onChange={(e) => setDishKitchenSearch(e.target.value)}
                      placeholder="Filter kitchens..."
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm mb-2 min-h-[44px]"
                    />
                    <label htmlFor="dish-kitchen-select" className="sr-only">Select Kitchen</label>
                    <select
                      id="dish-kitchen-select"
                      value={dishKitchenId}
                      onChange={(e) => setDishKitchenId(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    >
                      {kitchens
                        .filter((k) => k.kitchen_name.toLowerCase().includes(dishKitchenSearch.toLowerCase()))
                        .map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.kitchen_name} ({k.area})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="add-dish-name" className="block text-xs font-semibold mb-1">Dish Name</label>
                      <input
                        id="add-dish-name"
                        type="text"
                        required
                        value={dishName}
                        onChange={(e) => setDishName(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-dish-price" className="block text-xs font-semibold mb-1">Price (₹)</label>
                      <input
                        id="add-dish-price"
                        type="number"
                        required
                        min={1}
                        value={dishPrice}
                        onChange={(e) => setDishPrice(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-dish-category" className="block text-xs font-semibold mb-1">Category</label>
                      <input
                        id="add-dish-category"
                        type="text"
                        required
                        value={dishCategory}
                        onChange={(e) => setDishCategory(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="add-dish-stock" className="block text-xs font-semibold mb-1">Stock</label>
                      <input
                        id="add-dish-stock"
                        type="number"
                        min={0}
                        value={dishStock}
                        onChange={(e) => setDishStock(e.target.value)}
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="add-dish-desc" className="block text-xs font-semibold mb-1">Description</label>
                    <input
                      id="add-dish-desc"
                      type="text"
                      value={dishDesc}
                      onChange={(e) => setDishDesc(e.target.value)}
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      id="add-dish-veg"
                      type="checkbox"
                      checked={dishIsVeg}
                      onChange={(e) => setDishIsVeg(e.target.checked)}
                    />
                    <label htmlFor="add-dish-veg" className="text-sm font-medium">Vegetarian dish</label>
                  </div>

                  <div>
                    <label htmlFor="add-dish-photo" className="block text-xs font-semibold mb-1">
                      Dish Photo (optional, JPEG/PNG/WebP, max 5 MB)
                    </label>
                    <input
                      id="add-dish-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const err = validateFile(f, false);
                        if (err) {
                          setDishFormError(err);
                          return;
                        }
                        setDishPhotoFile(f);
                        setDishPhotoPreview(URL.createObjectURL(f));
                      }}
                      className="text-xs"
                    />
                    {dishPhotoPreview && (
                      <div className="relative w-24 h-24 rounded-xl overflow-hidden mt-2 border">
                        <Image src={dishPhotoPreview} alt="Dish preview" fill className="object-cover" />
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={addingDish}
                    className="w-full rounded-xl bg-cocoa text-white font-semibold py-2.5 min-h-[44px] disabled:opacity-60"
                  >
                    {addingDish ? "Adding Dish..." : "Add Dish"}
                  </button>
                </form>

                {/* Add Admin (Super-admin only) */}
                {isSuperAdmin && (
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
                    <h2 className="font-serif text-lg font-bold text-cocoa">Add Admin (Super Admin Only)</h2>
                    <div>
                      <label htmlFor="promote-admin-email" className="block text-xs font-semibold mb-1">
                        Existing User Email
                      </label>
                      <input
                        id="promote-admin-email"
                        type="email"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="user@example.com"
                        className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={addingAdmin || !newAdminEmail.includes("@")}
                      onClick={() =>
                        openConfirm({
                          title: `Promote ${newAdminEmail}?`,
                          description: "This user will gain full admin portal access.",
                          requireReason: true,
                          confirmLabel: "Promote to Admin",
                          tone: "primary",
                          onConfirm: async (reason) => {
                            setAddingAdmin(true);
                            try {
                              await apiFetch("/api/admin/admins", {
                                method: "POST",
                                body: JSON.stringify({ email: newAdminEmail.trim(), reason }),
                              });
                              showToast("Admin added!", "success");
                              setNewAdminEmail("");
                            } finally {
                              setAddingAdmin(false);
                            }
                          },
                        })
                      }
                      className="w-full rounded-xl bg-turmeric text-cocoa font-bold py-2.5 min-h-[44px] disabled:opacity-50"
                    >
                      Promote to Admin
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div>
                  <label htmlFor="act-action-filter" className="sr-only">Filter by action</label>
                  <select
                    id="act-action-filter"
                    value={activityActionFilter}
                    onChange={(e) => setActivityActionFilter(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm min-h-[44px]"
                  >
                    <option value="">All Actions</option>
                    {uniqueActions.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="act-admin-filter" className="sr-only">Filter by admin</label>
                  <select
                    id="act-admin-filter"
                    value={activityAdminFilter}
                    onChange={(e) => setActivityAdminFilter(e.target.value)}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm min-h-[44px]"
                  >
                    <option value="">All Admins</option>
                    {uniqueAdmins.map(([aid, label]) => (
                      <option key={aid} value={aid}>{label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="bg-white rounded-2xl border p-8 text-center text-sm text-stone-500">
                  No admin activity logged yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredLogs.map((l) => (
                    <div key={l.id} className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-cocoa">
                          <span className="capitalize">{l.action.replaceAll("_", " ")}</span>{" "}
                          <span className="text-stone-500 font-normal">({l.target_type}: {l.target_id.slice(0, 8)})</span>
                        </p>
                        <p className="text-xs text-stone-600">
                          By {l.profiles?.full_name || l.profiles?.email || "Admin"}
                          {l.reason ? ` • Reason: ${l.reason}` : ""}
                        </p>
                      </div>
                      <span className="text-xs text-stone-500 shrink-0">{formatIST(l.created_at)} IST</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Kitchen Detail Drawer */}
      {drawerChefId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-serif text-xl font-bold text-cocoa">Kitchen Details</h2>
              <button
                type="button"
                aria-label="Close kitchen drawer"
                onClick={() => setDrawerChefId(null)}
                className="w-11 h-11 rounded-xl hover:bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {drawerLoading || !drawerData ? (
              <ListSkeleton rows={4} />
            ) : (
              <div className="space-y-5">
                <div>
                  <p className="font-bold text-lg">{drawerData.chef.kitchen_name}</p>
                  <p className="text-xs text-stone-500">
                    {drawerData.chef.profiles?.full_name} • {drawerData.chef.profiles?.email} • {drawerData.chef.area} ({drawerData.chef.pincode})
                  </p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-stone-700">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-turmeric text-turmeric" />
                      {Number(drawerData.chef.rating_avg || 0).toFixed(1)} ({drawerData.chef.rating_count || 0})
                    </span>
                    <span>{drawerData.orders_count} total orders</span>
                    <span className="capitalize font-semibold">{drawerData.chef.status}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-stone-500 mb-2">Verification Documents</h3>
                  {drawerData.chef.docs.length === 0 ? (
                    <p className="text-xs text-stone-500">No documents uploaded.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {drawerData.chef.docs.map((doc) => (
                        <a
                          key={doc.id}
                          href={doc.signed_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-2 rounded-xl border text-xs font-semibold text-chilli hover:bg-red-50 min-h-[44px] flex items-center"
                        >
                          View {doc.doc_type.toUpperCase()}
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-stone-500 mb-2">
                    Menu Dishes ({drawerData.dishes.length})
                  </h3>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {drawerData.dishes.map((d) => (
                      <div key={d.id} className="flex justify-between text-xs border-b border-stone-100 py-1.5">
                        <span>{d.name} ({d.category})</span>
                        <span className="font-semibold">₹{d.price} • Stock {d.stock_count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase text-stone-500 mb-2">Audit History</h3>
                  {drawerData.audit_history.length === 0 ? (
                    <p className="text-xs text-stone-500">No audit entries yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {drawerData.audit_history.map((a) => (
                        <div key={a.id} className="text-xs bg-stone-50 rounded-xl p-2.5">
                          <p className="font-semibold capitalize">{a.action.replaceAll("_", " ")}</p>
                          {a.reason && <p className="text-stone-600">{a.reason}</p>}
                          <p className="text-stone-400 mt-0.5">{formatIST(a.created_at)} IST</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirm Action Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={submitConfirmModal} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-cocoa">{confirmModal.title}</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setConfirmModal(null)}
                className="w-11 h-11 rounded-xl hover:bg-stone-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-600">{confirmModal.description}</p>

            {confirmModal.requireReason && (
              <div>
                <label htmlFor="admin-action-reason" className="block text-xs font-semibold mb-1">
                  Reason (required)
                </label>
                <textarea
                  id="admin-action-reason"
                  rows={3}
                  required
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                  placeholder="Enter reason..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            {confirmModal.requireEmailMatch && (
              <div>
                <label htmlFor="admin-email-confirm" className="block text-xs font-semibold mb-1">
                  Type <span className="font-mono">{confirmModal.requireEmailMatch}</span> to confirm
                </label>
                <input
                  id="admin-email-confirm"
                  type="text"
                  required
                  value={modalEmailConfirm}
                  onChange={(e) => setModalEmailConfirm(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-stone-300 text-sm font-semibold min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={modalSubmitting}
                className={`flex-1 py-2.5 rounded-xl text-white text-sm font-semibold min-h-[44px] disabled:opacity-60 ${
                  confirmModal.tone === "danger" ? "bg-red-600" : "bg-chilli"
                }`}
              >
                {modalSubmitting ? "Working..." : confirmModal.confirmLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
