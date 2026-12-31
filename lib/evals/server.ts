// Data access for the private prop-eval tool. Server only. Tables: evals_* (migration 20261231180000_evals_tool.sql).
// Nothing here writes to the live desk's tables.
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { getMember, type Member } from "@/lib/member/member";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { planState, sizeSetup, type Account, type CardRow, type Proof, type Sized, type State } from "./engine";

export const FAMILY_SEATS = 2;
export const BUCKET = "evals-proof";

export type Gate = { open: boolean; passed: boolean; paid: boolean };
export type Person = { id: number; label: string; member_id: string | null; joined_at: string | null; ack_at: string | null; revoked_at: string | null; created_at: string };
export type AccountRow = Account & { id: number; member_id: string; fee_paid: number; rev: number; created_at: string };
export type CardDb = CardRow & {
  id: number; account_id: number; strategy_key: string; worst_usd: number; good_until: string; created_at: string;
  filled_at: string | null; bracket_ok: boolean | null; fill_shot: string | null; reason: string | null;
};
export type ProofDb = Proof & { id: number; account_id: number; shot: string | null; card_id: number | null; warn: string | null; note: string | null };
export type Payout = { id: number; account_id: number; gross: number; net: number; requested_at: string; received_at: string | null };
type Candidate = {
  signal_id: string; strategy_key: string; coin: string; side: "long" | "short"; entry: number; stop: number; tp: number; valid_until: string;
  price: number; test_n: number | null; test_r: number | null; live_n: number; live_r: number | null; lev: number;
};
/** What the page may show. No strategy name or key: those stay private. */
export type Offer = { ref: string; coin: string; side: "long" | "short"; good_until: string; price: number; record: string; size: Sized };

/** Server side only: signal ids contain the strategy key, so the page and the alerts carry `ref` instead. */
export type Found = Offer & { signal_id: string; strategy_key: string };

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(24).toString("base64url");

const must = <T,>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data as T;
};

export const getGate = cache(async (): Promise<Gate> => must(await supabaseAdmin().rpc("evals_gate"), "evals gate") as Gate);

export type Access = { member: Member; owner: boolean; person: Person | null; allowed: boolean };

/** The owner, or an invited family member once the gate is open. Everyone else gets nothing. */
export const getEvalAccess = cache(async (): Promise<Access | null> => {
  const member = await getMember();
  if (!member) return null;
  if (member.isOwner) return { member, owner: true, person: null, allowed: true };
  const person = must(await supabaseAdmin().from("evals_people").select("*").eq("member_id", member.clerk_user_id).is("revoked_at", null).maybeSingle(), "evals people") as Person | null;
  return { member, owner: false, person, allowed: Boolean(person) && (await getGate()).open };
});

/** The live account, or the last finished one so its result stays visible. */
export async function getAccount(memberId: string): Promise<AccountRow | null> {
  const rows = must(await supabaseAdmin().from("evals_accounts").select("*").eq("member_id", memberId).neq("stage", "closed")
    .order("created_at", { ascending: false }).limit(1), "evals account") as AccountRow[];
  return rows[0] ? num(rows[0], ["start_balance", "split_pct", "size", "fee_paid"]) : null;
}

/** Postgres numerics can arrive as strings. */
function num<T extends object>(row: T, keys: (keyof T)[]): T {
  const o = { ...row };
  for (const k of keys) if (o[k] != null) (o as Record<keyof T, unknown>)[k] = Number(o[k]);
  return o;
}

export async function loadBook(acct: AccountRow, now = Date.now()) {
  const db = supabaseAdmin();
  const [p, c, y] = await Promise.all([
    db.from("evals_proofs").select("*").eq("account_id", acct.id).order("created_at", { ascending: false }).limit(200),
    db.from("evals_cards").select("*").eq("account_id", acct.id).order("created_at", { ascending: false }).limit(500),
    db.from("evals_payouts").select("*").eq("account_id", acct.id).order("requested_at", { ascending: false }),
  ]);
  const proofs = (must(p, "evals proofs") as ProofDb[]).map((r) => num(r, ["balance", "equity"]));
  const cards = (must(c, "evals cards") as CardDb[]).map((r) => num(r, ["entry", "stop", "tp", "qty", "filled_qty", "risk_usd", "worst_usd", "leverage", "pnl"]));
  const payouts = (must(y, "evals payouts") as Payout[]).map((r) => num(r, ["gross", "net"]));
  return { proofs, cards, payouts, state: planState(acct, proofs, cards, now) };
}

async function redDay(): Promise<boolean> {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Phoenix" });
  const r = await supabaseAdmin().from("econ_days").select("red").eq("day", day).maybeSingle();
  return Boolean(r.data?.red);
}

const r2 = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}R`;
function recordLine(c: Candidate): string {
  const test = c.test_n && c.test_r != null ? `Tested: ${r2(Number(c.test_r))} a trade over ${c.test_n} past trades.` : "";
  const live = c.live_n > 0 && c.live_r != null ? `Live so far: ${r2(Number(c.live_r))} over ${c.live_n}.` : "No live trades yet.";
  return `${test} ${live}`.trim();
}

/** Setups this account can take now, sized for it. Skipped, used and same-coin setups are left out. */
export async function getOffers(acct: AccountRow, st: State, cards: CardDb[]): Promise<Found[]> {
  if (st.status !== "OPEN" || st.reason) return [];
  const db = supabaseAdmin();
  const ref = await db.rpc("evals_pause_refresh"); // must run before the candidates: it takes losing strategies out
  if (ref.error) throw new Error(`evals pause: ${ref.error.message}`);
  const [list, red] = await Promise.all([db.rpc("evals_candidates"), redDay()]);
  const seen = new Set(cards.map((c) => c.signal_id));
  const busy = new Set(cards.filter((c) => c.status === "placed" || c.status === "filled").map((c) => c.coin));
  const out: Found[] = [];
  for (const c of must(list, "evals candidates") as Candidate[]) {
    if (seen.has(c.signal_id) || busy.has(c.coin)) continue;
    const size = sizeSetup(acct, st, cards, { signal_id: c.signal_id, coin: c.coin, side: c.side, entry: Number(c.entry), stop: Number(c.stop), lev: Number(c.lev) }, red);
    if (size) out.push({ ref: hashToken(c.signal_id).slice(0, 16), signal_id: c.signal_id, strategy_key: c.strategy_key, coin: c.coin, side: c.side, good_until: c.valid_until, price: Number(c.price), record: recordLine(c), size });
  }
  return out;
}

export type Watch = Record<string, { status: string; cancel: string | null }>;
export async function getWatch(cards: CardDb[], more: string[] = []): Promise<Watch> {
  const ids = [...new Set([...cards.filter((c) => c.status === "placed" || c.status === "filled").map((c) => c.signal_id), ...more])];
  if (!ids.length) return {};
  return must(await supabaseAdmin().rpc("evals_watch", { p_ids: ids }), "evals watch") as Watch;
}

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Stores a screenshot in the private bucket. Returns its path, null when none was sent, or "bad" when it can't be used. */
export async function saveShot(accountId: number, file: FormDataEntryValue | null): Promise<string | null | "bad"> {
  if (!(file instanceof File) || file.size === 0) return null;
  const ext = TYPES[file.type];
  if (!ext || file.size > 1_048_576) return "bad";
  const path = `${accountId}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  const up = await supabaseAdmin().storage.from(BUCKET).upload(path, file, { contentType: file.type });
  return up.error ? "bad" : path;
}
