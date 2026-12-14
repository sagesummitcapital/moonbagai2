// Member pages settle in one card after another on every tab change (design pass 2026-12-14).
// A template remounts on navigation, so the CSS entrance in globals.css (.mb-page) replays per page.
// Pure CSS: server pages stay server pages, and reduced motion turns it off.
export default function MemberTemplate({ children }: { children: React.ReactNode }) {
  return <div className="mb-page">{children}</div>;
}
