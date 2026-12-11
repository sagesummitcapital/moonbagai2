import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { Eyebrow } from "./ui";

export function PageShell({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="relative min-h-screen overflow-x-hidden">
      <Navbar />
      <section className="pb-24 pt-32 md:pt-40">
        <div className="mx-auto max-w-3xl px-5">
          {eyebrow && <Eyebrow className="mb-4">{eyebrow}</Eyebrow>}
          <h1 className="text-[36px] font-bold leading-[1.08] tracking-[-0.035em] md:text-[52px]">{title}</h1>
          {lead && <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-white/60">{lead}</p>}
          <div className="mt-12">{children}</div>
        </div>
      </section>
      <Footer />
    </main>
  );
}

/** Prose-style content for policy pages, matched to the brand. */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-7 text-[15.5px] leading-[1.75] text-white/70 [&_h2]:mt-10 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-white [&_h3]:mt-6 [&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-white/90 [&_p]:m-0 [&_a]:text-white [&_a]:underline [&_a]:decoration-white/30 [&_a]:underline-offset-2 hover:[&_a]:decoration-white [&_strong]:font-semibold [&_strong]:text-white/90 [&_ul]:list-none [&_ul]:space-y-2 [&_ul]:pl-0 [&_li]:relative [&_li]:pl-5 [&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-[11px] [&_li]:before:h-1 [&_li]:before:w-1 [&_li]:before:rounded-full [&_li]:before:bg-white/40">
      {children}
    </div>
  );
}
