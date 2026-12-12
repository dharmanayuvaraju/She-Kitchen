"""
Item-based Collaborative Filtering Recommender with Cosine Similarity.
Precomputes similarity matrix and evaluation metrics in a background job
and serves recommendations from in-memory cache.
"""
from __future__ import annotations
import logging
import random
from dataclasses import dataclass, field
from datetime import datetime, timezone
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from app.db import get_supabase_admin

logger = logging.getLogger(__name__)


@dataclass
class RecommenderCache:
    dish_ids: list[str] = field(default_factory=list)
    dish_index: dict[str, int] = field(default_factory=dict)
    item_sim_matrix: np.ndarray | None = None
    user_ratings: dict[str, dict[str, float]] = field(default_factory=dict)
    popular_overall: list[str] = field(default_factory=list)
    popular_by_area: dict[str, list[str]] = field(default_factory=dict)
    cf_precision_at_5: float = 0.0
    baseline_precision_at_5: float = 0.0
    beats_baseline: bool = False
    eval_summary: str = "Not yet evaluated."
    last_computed_at: str | None = None


_cache = RecommenderCache()


def get_recommender_cache() -> RecommenderCache:
    return _cache


def _precision_at_k(recommended: list[str], relevant: set[str], k: int = 5) -> float:
    if not relevant:
        return 0.0
    top_k = recommended[:k]
    hits = sum(1 for item in top_k if item in relevant)
    return hits / k


def _compute_popular_lists(ratings: list[dict], dishes_by_id: dict[str, dict]) -> tuple[list[str], dict[str, list[str]]]:
    counts: dict[str, int] = {}
    area_counts: dict[str, dict[str, int]] = {}
    for r in ratings:
        did = r["dish_id"]
        if did not in dishes_by_id:
            continue
        counts[did] = counts.get(did, 0) + 1
        area = dishes_by_id[did].get("chef_area", "")
        if area:
            area_counts.setdefault(area, {})
            area_counts[area][did] = area_counts[area].get(did, 0) + 1

    popular_overall = [d for d, _ in sorted(counts.items(), key=lambda x: x[1], reverse=True)]
    popular_by_area = {
        area: [d for d, _ in sorted(dc.items(), key=lambda x: x[1], reverse=True)]
        for area, dc in area_counts.items()
    }
    return popular_overall, popular_by_area


def _score_cf_for_user(
    user_hist: dict[str, float],
    dish_ids: list[str],
    dish_index: dict[str, int],
    sim_matrix: np.ndarray,
) -> list[str]:
    scores = np.zeros(len(dish_ids), dtype=np.float64)
    for rated_dish, stars in user_hist.items():
        idx = dish_index.get(rated_dish)
        if idx is None:
            continue
        scores += sim_matrix[idx] * stars

    # Exclude already rated dishes
    ranked_indices = np.argsort(scores)[::-1]
    recs = []
    for idx in ranked_indices:
        did = dish_ids[idx]
        if did not in user_hist and scores[idx] > 0:
            recs.append(did)
    return recs


def recompute_recommender() -> None:
    global _cache
    sb = get_supabase_admin()

    # Fetch available dishes from approved chefs
    dishes_res = (
        sb.table("dishes")
        .select("id, chef_id, is_available, chefs!inner(status, area)")
        .eq("is_available", True)
        .eq("chefs.status", "approved")
        .execute()
    )
    dishes_by_id: dict[str, dict] = {}
    for d in dishes_res.data or []:
        dishes_by_id[d["id"]] = {
            "id": d["id"],
            "chef_area": (d.get("chefs") or {}).get("area", ""),
        }

    ratings_res = (
        sb.table("ratings")
        .select("customer_id, dish_id, stars")
        .eq("is_hidden", False)
        .execute()
    )
    all_ratings = ratings_res.data or []

    if not dishes_by_id or not all_ratings:
        logger.info("Recommender: insufficient data to compute similarity matrix.")
        return

    # Build full matrix
    dish_ids = list(dishes_by_id.keys())
    dish_index = {did: i for i, did in enumerate(dish_ids)}

    user_ratings: dict[str, dict[str, float]] = {}
    for r in all_ratings:
        if r["dish_id"] in dish_index:
            user_ratings.setdefault(r["customer_id"], {})[r["dish_id"]] = float(r["stars"])

    # 80/20 held-out split per user (for users with >= 2 ratings)
    rng = random.Random(42)
    train_ratings: list[dict] = []
    test_by_user: dict[str, set[str]] = {}
    train_by_user: dict[str, dict[str, float]] = {}

    for r in all_ratings:
        if r["dish_id"] not in dish_index:
            continue
        uid = r["customer_id"]
        if len(user_ratings.get(uid, {})) >= 2 and rng.random() < 0.2:
            if r["stars"] >= 4:
                test_by_user.setdefault(uid, set()).add(r["dish_id"])
            else:
                train_ratings.append(r)
                train_by_user.setdefault(uid, {})[r["dish_id"]] = float(r["stars"])
        else:
            train_ratings.append(r)
            train_by_user.setdefault(uid, {})[r["dish_id"]] = float(r["stars"])

    # Evaluate on 20% held-out split
    train_users = list(train_by_user.keys())
    train_u_idx = {u: i for i, u in enumerate(train_users)}
    eval_mat = np.zeros((len(train_users), len(dish_ids)), dtype=np.float64)
    for uid, dmap in train_by_user.items():
        for did, stars in dmap.items():
            eval_mat[train_u_idx[uid], dish_index[did]] = stars

    eval_sim = cosine_similarity(eval_mat.T) if len(train_users) > 0 else np.zeros((len(dish_ids), len(dish_ids)))
    np.fill_diagonal(eval_sim, 0.0)

    train_pop_overall, _ = _compute_popular_lists(train_ratings, dishes_by_id)

    cf_scores: list[float] = []
    base_scores: list[float] = []
    for uid, relevant in test_by_user.items():
        u_hist = train_by_user.get(uid, {})
        cf_recs = _score_cf_for_user(u_hist, dish_ids, dish_index, eval_sim)
        if len(cf_recs) < 5:
            for d in train_pop_overall:
                if d not in u_hist and d not in cf_recs:
                    cf_recs.append(d)
                if len(cf_recs) >= 5:
                    break
        base_recs = [d for d in train_pop_overall if d not in u_hist][:5]
        cf_scores.append(_precision_at_k(cf_recs, relevant, k=5))
        base_scores.append(_precision_at_k(base_recs, relevant, k=5))

    cf_p5 = round(float(np.mean(cf_scores)), 4) if cf_scores else 0.0
    base_p5 = round(float(np.mean(base_scores)), 4) if base_scores else 0.0
    beats = cf_p5 > base_p5

    if beats:
        summary = f"Item-based CF (Precision@5={cf_p5:.4f}) outperforms popularity baseline (Precision@5={base_p5:.4f})."
    else:
        summary = (
            f"Item-based CF (Precision@5={cf_p5:.4f}) does not beat the popularity baseline "
            f"(Precision@5={base_p5:.4f}) on the current sparse 20% held-out split."
        )

    # Full production similarity matrix
    full_users = list(user_ratings.keys())
    full_u_idx = {u: i for i, u in enumerate(full_users)}
    full_mat = np.zeros((len(full_users), len(dish_ids)), dtype=np.float64)
    for uid, dmap in user_ratings.items():
        for did, stars in dmap.items():
            full_mat[full_u_idx[uid], dish_index[did]] = stars

    full_sim = cosine_similarity(full_mat.T) if len(full_users) > 0 else np.zeros((len(dish_ids), len(dish_ids)))
    np.fill_diagonal(full_sim, 0.0)

    pop_overall, pop_by_area = _compute_popular_lists(all_ratings, dishes_by_id)

    _cache = RecommenderCache(
        dish_ids=dish_ids,
        dish_index=dish_index,
        item_sim_matrix=full_sim,
        user_ratings=user_ratings,
        popular_overall=pop_overall,
        popular_by_area=pop_by_area,
        cf_precision_at_5=cf_p5,
        baseline_precision_at_5=base_p5,
        beats_baseline=beats,
        eval_summary=summary,
        last_computed_at=datetime.now(timezone.utc).isoformat(),
    )
    logger.info("Recommender cache updated: %s", summary)


def recommend_for_user(user_id: str, area: str = "", limit: int = 8) -> dict:
    cache = _cache
    user_hist = cache.user_ratings.get(user_id, {})
    recs: list[str] = []
    strategy = "popular_overall"

    if user_hist and cache.item_sim_matrix is not None and cache.dish_ids:
        recs = _score_cf_for_user(user_hist, cache.dish_ids, cache.dish_index, cache.item_sim_matrix)
        if recs:
            strategy = "collaborative_filtering"

    # Cold start / backfill: area popular first, then overall popular
    if len(recs) < limit:
        area_pop = cache.popular_by_area.get(area, [])
        if not recs and area_pop:
            strategy = "popular_in_area"
        for d in area_pop:
            if d not in recs and d not in user_hist:
                recs.append(d)
            if len(recs) >= limit:
                break

    if len(recs) < limit:
        for d in cache.popular_overall:
            if d not in recs and d not in user_hist:
                recs.append(d)
            if len(recs) >= limit:
                break

    return {
        "dish_ids": recs[:limit],
        "strategy": strategy,
        "metrics": {
            "cf_precision_at_5": cache.cf_precision_at_5,
            "baseline_precision_at_5": cache.baseline_precision_at_5,
            "beats_baseline": cache.beats_baseline,
            "eval_summary": cache.eval_summary,
            "last_computed_at": cache.last_computed_at,
        },
    }
