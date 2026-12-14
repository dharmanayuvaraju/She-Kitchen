"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { ListSkeleton } from "@/components/Skeleton";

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

interface VerificationChef {
  id: string;
  kitchen_name: string;
  fssai_number: string;
  area: string;
  pincode: string;
  status: string;
  docs: { id: string; doc_type: string; signed_url: string }[];
}

interface UserProfile {
  id: string;
  full_name: string;
  email?: string;
  phone?: string;
  email_verified?: boolean;
  phone_verified?: boolean;
  role: string;
  area: string;
  is_disabled: boolean;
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

export default function AdminPortalPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<"dashboard" | "verifications" | "users" | "orders" | "reviews">("dashboard");
  const [loading, setLoading] = useState(true);

  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [verifications, setVerifications] = useState<VerificationChef[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [rejectChefId, setRejectChefId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadAll = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      router.replace("/auth?next=/admin");
      return;
    }
    try {
      const [dash, ver, usr, ord, rev] = await Promise.all([
        apiFetch<AdminDashboard>("/api/admin/dashboard"),
        apiFetch<{ chefs: VerificationChef[] }>("/api/admin/verifications"),
        apiFetch<{ users: UserProfile[] }>("/api/admin/users"),
        apiFetch<{ orders: AdminOrder[] }>("/api/admin/orders"),
        apiFetch<{ reviews: AdminReview[] }>("/api/admin/reviews"),
      ]);
      setDashboard(dash);
      setVerifications(ver.chefs);
      setUsers(usr.users);
      setOrders(ord.orders);
      setReviews(rev.reviews);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load admin data.", "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const decideChef = async (chefId: string, status: "approved" | "rejected", reason = "") => {
    if (status === "rejected" && !reason.trim()) {
      setRejectChefId(chefId);
      setRejectReason("");
      return;
    }
    try {
      await apiFetch(`/api/admin/verifications/${chefId}`, {
        method: "PATCH",
        body: JSON.stringify({ status, rejection_reason: reason.trim() }),
      });
      setRejectChefId(null);
      setRejectReason("");
      showToast(`Chef ${status}.`, "success");
      loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    }
  };

  const toggleUserDisabled = async (u: UserProfile) => {
    try {
      await apiFetch(`/api/admin/users/${u.id}/disable`, {
        method: "PATCH",
        body: JSON.stringify({ is_disabled: !u.is_disabled }),
      });
      showToast(`User ${!u.is_disabled ? "disabled" : "enabled"}.`, "success");
      loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    }
  };

  const forceReverify = async (u: UserProfile) => {
    try {
      await apiFetch(`/api/admin/users/${u.id}/force-reverify`, {
        method: "POST",
      });
      showToast("Re-verification forced for user.", "info");
      loadAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Action failed.", "error");
    }
  };

  const toggleReviewHidden = async (r: AdminReview) => {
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

  if (loading) return <ListSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">Admin Portal</h1>

      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {(["dashboard", "verifications", "users", "orders", "reviews"] as const).map((t) => (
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

      {tab === "dashboard" && dashboard && (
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

          <div className="bg-white rounded-2xl border p-5 space-y-2">
            <h2 className="font-bold">Recommender Evaluation (20% Held-Out Split)</h2>
            <p className="text-sm text-stone-700">{dashboard.recommender_eval.eval_summary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border p-5 space-y-2">
              <h2 className="font-bold">Top 5 Chefs</h2>
              {dashboard.top_chefs.map((c) => (
                <div key={c.chef_id} className="flex justify-between text-sm">
                  <span>{c.kitchen_name}</span>
                  <span className="font-semibold">{c.orders} orders</span>
                </div>
              ))}
            </div>
            <div className="bg-white rounded-2xl border p-5 space-y-2">
              <h2 className="font-bold">Top 5 Dishes</h2>
              {dashboard.top_dishes.map((d) => (
                <div key={d.dish_id} className="flex justify-between text-sm">
                  <span>{d.name}</span>
                  <span className="font-semibold">{d.qty} sold</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "verifications" && (
        <div className="space-y-3">
          {verifications.map((c) => (
            <div key={c.id} className="bg-white rounded-2xl border p-4 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-bold">{c.kitchen_name}</p>
                  <p className="text-xs text-stone-500">FSSAI: {c.fssai_number} • {c.area} ({c.pincode})</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-stone-100 capitalize">{c.status}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {c.docs.map((doc) => (
                  <a
                    key={doc.id}
                    href={doc.signed_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl border text-xs font-medium text-brand-700 hover:bg-brand-50 min-h-[44px] flex items-center"
                  >
                    View {doc.doc_type.toUpperCase()}
                  </a>
                ))}
              </div>
              {c.status === "pending" && (
                <div className="flex gap-2">
                  <button
                    onClick={() => decideChef(c.id, "approved")}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[44px]"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => decideChef(c.id, "rejected")}
                    className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold min-h-[44px]"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{u.full_name || "Unnamed"} ({u.role})</p>
                <p className="text-xs text-stone-600">
                  {u.email || "No email"} ({u.email_verified ? "Verified" : "Unverified"}) •{" "}
                  {u.phone || "No phone"} ({u.phone_verified ? "Verified" : "Unverified"})
                </p>
                <p className="text-xs text-stone-500">{u.area}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => forceReverify(u)}
                  className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold min-h-[44px]"
                >
                  Force Re-verify
                </button>
                <button
                  onClick={() => toggleUserDisabled(u)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[44px] ${
                    u.is_disabled ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                  }`}
                >
                  {u.is_disabled ? "Enable" : "Disable"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "orders" && (
        <div className="space-y-2">
          {orders.map((o) => (
            <div key={o.id} className="bg-white rounded-2xl border p-4 flex justify-between items-center text-sm">
              <div>
                <p className="font-semibold">{o.chefs?.kitchen_name} → {o.profiles?.full_name}</p>
                <p className="text-xs text-stone-500">{o.delivery_area}</p>
              </div>
              <div className="text-right">
                <span className="capitalize font-semibold">{o.status}</span>
                <p className="font-bold">₹{o.total_amount}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "reviews" && (
        <div className="space-y-2">
          {reviews.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border p-4 flex justify-between items-center gap-4">
              <div>
                <p className="font-semibold text-sm">{r.dishes?.name} ({r.chefs?.kitchen_name}) — ★ {r.stars}/5</p>
                <p className="text-xs text-stone-600">{r.review}</p>
              </div>
              <button
                onClick={() => toggleReviewHidden(r)}
                className="px-3 py-2 rounded-xl border text-xs font-semibold min-h-[44px]"
              >
                {r.is_hidden ? "Restore" : "Hide"}
              </button>
            </div>
          ))}
        </div>
      )}

      {rejectChefId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Reject Chef Verification</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="Enter rejection reason..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-3">
              <button onClick={() => setRejectChefId(null)} className="flex-1 rounded-xl border py-2 text-sm min-h-[44px]">
                Cancel
              </button>
              <button
                onClick={() => decideChef(rejectChefId, "rejected", rejectReason)}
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
