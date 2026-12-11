/**
 * Global background, rendered once at the root. Brand kit: black first, the gradient only as an accent,
 * so this is a single faint glow at the top of the page and nothing that moves.
 */
export function BackgroundFX() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 -z-50 h-[70vh] bg-[radial-gradient(60%_55%_at_50%_0%,rgba(62,243,162,0.09),rgba(54,209,220,0.03)_45%,transparent_75%)]"
    />
  );
}
