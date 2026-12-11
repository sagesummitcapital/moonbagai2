import { useId } from "react";

// Brand kit: the flower-of-life mark, drawn as a vector so it stays crisp and sits on any dark surface,
// next to the moonbag.ai wordmark (cut from the kit's master logo, transparent PNG). Never plain text.

const CENTERS = [[0, 0], ...[-90, -30, 30, 90, 150, 210].map((d) => [Math.cos((d * Math.PI) / 180) * 10, Math.sin((d * Math.PI) / 180) * 10])];

export function Mark({ size = 28, className = "", stroke = 0.9 }: { size?: number; className?: string; stroke?: number }) {
  const id = `mb-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="-21 -21 42 42" fill="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="-19" y1="-8" x2="19" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3EF3A2" />
          <stop offset="1" stopColor="#36D1DC" />
        </linearGradient>
      </defs>
      {CENTERS.map(([cx, cy], i) => (
        <circle key={i} cx={cx.toFixed(3)} cy={cy.toFixed(3)} r="10" stroke={`url(#${id})`} strokeWidth={stroke} />
      ))}
    </svg>
  );
}

/** Wordmark is 897×149 (≈6.02:1). `height` sets the wordmark's height in px. */
export function Wordmark({ height = 20, className = "" }: { height?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logos/wordmark.png" alt="moonbag.ai" width={Math.round(height * 6.02)} height={height} className={`select-none ${className}`} draggable={false} />
  );
}

export function Logo({
  variant = "full",
  size = "md",
  className = "",
}: {
  variant?: "full" | "icon";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const s = { sm: { mark: 24, word: 17 }, md: { mark: 30, word: 21 }, lg: { mark: 44, word: 31 } }[size];
  if (variant === "icon") return <Mark size={s.mark} className={className} />;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Mark size={s.mark} />
      {/* The wordmark's box includes the "g" descender; nudge down so the x-height centers on the mark. */}
      <Wordmark height={s.word} className="translate-y-[2px]" />
    </span>
  );
}
