// Member push webhooks. Server only.
//
// A Pro member saves one https URL (their Grok, n8n, Zapier, Discord relay or own server). Every 5 minutes the
// database job member_webhook_tick() posts each new live setup to it (see supabase/migrations/*_member_agent.sql).
// Each post is signed: X-Moonbag-Signature = "sha256=" + HMAC-SHA256(secret, timestamp + "." + body), with
// X-Moonbag-Timestamp, and also carries Authorization: Bearer <secret> for receivers that only check a token.
// URLs must be public https hosts: no IP literals, no private, loopback or link-local addresses (SSRF guard).

import { createHmac, randomBytes } from "crypto";
import { lookup } from "dns/promises";
import { isIP } from "net";

export const newSecret = () => `mbw_${randomBytes(24).toString("base64url")}`;

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** Returns the cleaned URL, or throws a message the member can read. */
export async function checkUrl(raw: string): Promise<string> {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error("That isn't a valid URL."); }
  if (u.protocol !== "https:") throw new Error("Use an https:// URL.");
  if (u.port && u.port !== "443") throw new Error("Use the standard https port.");
  if (u.username || u.password) throw new Error("Put tokens in the URL path or query, not before the host.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) {
    throw new Error("Use a public host name, not an IP address or local host.");
  }
  if (/(^|\.)moonbag\.ai$/i.test(host) || /(^|\.)supabase\.co$/i.test(host)) throw new Error("That host isn't allowed.");
  let addrs: { address: string }[];
  try { addrs = await lookup(host, { all: true }); } catch { throw new Error("That host name doesn't resolve."); }
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error("That host points to a private address.");
  if (u.toString().length > 500) throw new Error("That URL is too long.");
  return u.toString();
}

export function sign(secret: string, ts: string, body: string) {
  return "sha256=" + createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
}

/** Sends one sample alert, signed the same way as the real ones. Returns the HTTP status, or an error message. */
export async function sendTest(url: string, secret: string): Promise<{ ok: boolean; status?: number; error?: string }> {
  const safe = await checkUrl(url);
  const ts = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    event: "test",
    sent_at: new Date().toISOString(),
    setup: { id: "TEST", symbol: "BTC", direction: "long", grade: "A", strategy: "Test alert", entry: 100000, stop: 98000, tp1: 104000, tp2: null, status: "working" },
    note: "Test alert from Moonbag. Real alerts have the same shape. Not financial advice.",
  });
  try {
    const r = await fetch(safe, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}`, "X-Moonbag-Timestamp": ts, "X-Moonbag-Signature": sign(secret, ts, body) },
      body,
    });
    return { ok: r.status >= 200 && r.status < 300, status: r.status };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "No reply within 5 seconds." : "Couldn't reach that URL." };
  }
}
