"use client";

import { useEffect } from "react";

/**
 * First-touch sign-up source (growth metrics, journal #1621). On a visitor's first page view it stores where they came
 * from (utm tags, the referring site, the landing page) in a first-party cookie for 90 days. getMember() copies it onto
 * the members row when the account is created. No third parties, no personal data.
 *
 * Tag links so the dashboard can tell the accounts apart, e.g.
 *   https://moonbag.ai/?utm_source=x&utm_campaign=moonbagai
 *   https://moonbag.ai/?utm_source=x&utm_campaign=sagesummitcap
 */
export const SOURCE_COOKIE = "mb_src";

export default function SourceCapture() {
  useEffect(() => {
    try {
      if (document.cookie.split("; ").some((c) => c.startsWith(`${SOURCE_COOKIE}=`))) return;
      const q = new URLSearchParams(window.location.search);
      let ref = "";
      if (document.referrer) {
        const u = new URL(document.referrer);
        if (u.host !== window.location.host) ref = `${u.host}${u.pathname}`.slice(0, 200);
      }
      const v = {
        s: (q.get("utm_source") ?? "").slice(0, 80),
        m: (q.get("utm_medium") ?? "").slice(0, 80),
        c: (q.get("utm_campaign") ?? "").slice(0, 80),
        r: ref,
        l: window.location.pathname.slice(0, 120),
      };
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify(v))}; Max-Age=${90 * 86400}; Path=/; SameSite=Lax${secure}`;
    } catch {
      /* never block the page */
    }
  }, []);
  return null;
}
