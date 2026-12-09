import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// A sticky strip of years under the nav, for long diaries: tap a year to
// jump to it; the year being read is highlighted as you scroll. Each year's
// section needs id={yearAnchor(year)}.

export const yearAnchor = (year: string) => `year-${year}`;

export function YearJump({ years }: { years: string[] }) {
  const [active, setActive] = useState(years[0]);
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = years
      .map((y) => document.getElementById(yearAnchor(y)))
      .filter((el): el is HTMLElement => !!el);
    if (sections.length === 0) return;
    // The year whose section crosses the band just under the sticky strip.
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting);
        if (hit.length) setActive(hit[0].target.id.replace("year-", ""));
      },
      { rootMargin: "-130px 0px -60% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [years]);

  // Keep the highlighted chip in view in the strip itself.
  useEffect(() => {
    const chip = stripRef.current?.querySelector<HTMLElement>(`[data-year="${active}"]`);
    chip?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  function jump(y: string) {
    setActive(y);
    document.getElementById(yearAnchor(y))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <nav
      aria-label="Jump to a year"
      className="sticky top-16 z-30 -mx-4 mb-8 border-b border-hairline bg-background/90 px-4 py-2.5 backdrop-blur-md md:-mx-6 md:px-6"
    >
      <div ref={stripRef} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {years.map((y) => (
          <button
            key={y}
            type="button"
            data-year={y}
            onClick={() => jump(y)}
            aria-current={y === active ? "true" : undefined}
            className={cn(
              "h-8 flex-none rounded-full px-3.5 font-mono text-xs tracking-wider transition-colors",
              y === active
                ? "bg-brand font-bold text-brand-foreground"
                : "border border-hairline text-muted-foreground hover:bg-surface-2 hover:text-foreground",
            )}
          >
            {y}
          </button>
        ))}
      </div>
    </nav>
  );
}
