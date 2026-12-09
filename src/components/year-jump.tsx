import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// A sticky year switcher under the nav, for long diaries: tap a year to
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

  function jump(y: string) {
    setActive(y);
    document.getElementById(yearAnchor(y))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Same switcher as Stats: the latest years get a tab, earlier ones go in
  // an "Older" menu, so it stays the same width however many years there are.
  const RECENT = 3;
  const recent = years.slice(0, RECENT);
  const older = years.slice(RECENT);
  const olderActive = older.includes(active);

  return (
    <nav
      aria-label="Jump to a year"
      className="sticky top-16 z-30 -mx-4 mb-8 border-b border-hairline bg-background/90 px-4 py-2.5 backdrop-blur-md md:-mx-6 md:px-6"
    >
      <div
        ref={stripRef}
        className="inline-flex rounded-lg border border-hairline bg-background p-0.5 text-[13px] font-semibold"
      >
        {recent.map((y) => (
          <button
            key={y}
            type="button"
            data-year={y}
            onClick={() => jump(y)}
            aria-current={y === active ? "true" : undefined}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 transition-colors",
              y === active
                ? "bg-brand text-brand-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {y}
          </button>
        ))}
        {older.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-current={olderActive ? "true" : undefined}
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                olderActive
                  ? "bg-brand text-brand-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {olderActive ? active : "Older"}
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-72 w-32 overflow-y-auto">
              {older.map((y) => (
                <DropdownMenuItem
                  key={y}
                  onSelect={() => jump(y)}
                  className={cn("font-semibold", y === active && "text-brand")}
                >
                  {y}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </nav>
  );
}
