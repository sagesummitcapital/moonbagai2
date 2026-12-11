// Member API keys for outside agents (Grok, Claude, ChatGPT, scripts). Server only.
//
// A key looks like mbk_<43 random chars>. Only its SHA-256 hash is stored; the member sees the key once.
// Keys work only while the member is on Pro (or is a desk owner), are rate limited, and reach only the
// read-only member tools in lib/agent/data.ts. They never open /api/moonbag/* (the owner's desk API).

import { createHash, randomBytes } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { tierOf, type MemberRow, type MemberTier } from "@/lib/member/member";
import { ownerEmails } from "@/lib/auth/owner";
import { API_LIMITS } from "./config";
import { takeQuota } from "./usage";

export const MAX_KEYS = 5;

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export function newKey() {
  const key = `mbk_${randomBytes(32).toString("base64url")}`;
  return { key, hash: hash(key), prefix: key.slice(0, 10) };
}

export function bearer(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : "";
}

export type KeyAuth =
  | { ok: true; memberId: string; tier: MemberTier; since: string }
  | { ok: false; status: 401 | 403 | 429; error: string };

/** Resolve a member key, check the plan and take one call from the rate limit. */
export async function authKey(key: string, channel: "api" | "mcp"): Promise<KeyAuth> {
  if (!/^mbk_[A-Za-z0-9_-]{43}$/.test(key)) return { ok: false, status: 401, error: "Missing or invalid Moonbag key." };
  const db = supabaseAdmin();
  const k = await db.from("member_api_keys").select("id,member_id").eq("key_hash", hash(key)).is("revoked_at", null).maybeSingle();
  if (k.error || !k.data) return { ok: false, status: 401, error: "Missing or invalid Moonbag key." };
  const m = await db.from("members").select("plan,free_until,email,created_at").eq("clerk_user_id", k.data.member_id).single();
  if (m.error) return { ok: false, status: 401, error: "Missing or invalid Moonbag key." };
  const row = m.data as Pick<MemberRow, "plan" | "free_until" | "email" | "created_at">;
  const isOwner = Boolean(row.email) && ownerEmails().includes(String(row.email).toLowerCase());
  const tier = tierOf(row, isOwner);
  if (tier !== "pro") return { ok: false, status: 403, error: "Agent connections are part of Moonbag Pro: https://www.moonbag.ai/app/account#pro" };
  const q = await takeQuota(k.data.member_id, channel, API_LIMITS[0], API_LIMITS[1]);
  if (q == null) return { ok: false, status: 429, error: "Rate limit reached (60 a minute, 2,000 a day). Try again shortly." };
  await db.from("member_api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.data.id);
  return { ok: true, memberId: k.data.member_id, tier, since: row.created_at };
}
