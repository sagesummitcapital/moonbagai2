"use client";
import { useEffect, useState } from "react";

const text = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone });

/** A time in the reader's own time zone, always with the zone named. The server renders UTC; the browser swaps it. */
export function LocalTime({ at }: { at: string }) {
  const [t, setT] = useState(() => text(at, "UTC"));
  useEffect(() => setT(text(at)), [at]);
  return <time dateTime={at} suppressHydrationWarning>{t}</time>;
}
