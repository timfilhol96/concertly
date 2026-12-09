import { venueLabel } from "@/lib/concerts";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import type { Concert } from "@/lib/concerts";
import { memoriesFor } from "@/lib/badges";
import { RatingBadge } from "@/components/rating-badge";
import { cn, plural } from "@/lib/utils";

// "On this day": shows from today's date in earlier years, or from the week
// around it when nothing lines up exactly. Printed as a ticket stock strip
// with a stub per show, newest first.
export function Memories({ concerts, className }: { concerts: Concert[]; className?: string }) {
  const memories = useMemo(() => memoriesFor(concerts), [concerts]);
  if (!memories) return null;
  const today = new Date();
  const shows = memories.shows.slice(0, 6);

  return (
    <section
      aria-label={memories.kind === "day" ? "On this day" : "This week, years ago"}
      className={cn("ticket-notched ticket-stock overflow-hidden rounded-2xl", className)}
      style={{ "--notch-at": "44px", "--notch": "9px" } as React.CSSProperties}
    >
      <div className="flex h-11 items-center justify-between gap-3 border-b-2 border-dashed border-current/30 px-5">
        <p className="ticket-label font-bold">
          {memories.kind === "day" ? "On this day" : "This week, years ago"}
        </p>
        <p className="ticket-label opacity-75">
          {today.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
        </p>
      </div>
      <ul
        className={cn(
          "grid",
          shows.length >= 2 && "sm:grid-cols-2",
          shows.length >= 3 && "lg:grid-cols-3",
        )}
      >
        {shows.map((c) => {
          const d = new Date(`${c.date}T00:00:00`);
          const years = today.getFullYear() - d.getFullYear();
          const when =
            memories.kind === "day"
              ? `${plural(years, "year")} ago today`
              : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${plural(years, "year")} ago`;
          return (
            <li key={c.id} className="outline outline-1 outline-black/10">
              <Link
                to="/show/$id"
                params={{ id: c.id }}
                className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-black/5"
              >
                {c.artistImageUrl ? (
                  <img
                    src={c.artistImageUrl}
                    alt=""
                    loading="lazy"
                    className="h-14 w-14 flex-none rounded-lg object-cover shadow-md"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid h-14 w-14 flex-none place-items-center rounded-lg bg-black/10 font-display text-lg font-semibold"
                  >
                    {c.artist.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-hand text-lg leading-tight">{when}</span>
                  <span className="truncate font-display text-base font-semibold">{c.artist}</span>
                  <span className="truncate text-xs opacity-75">
                    {[venueLabel(c), c.city].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {c.rating > 0 && <RatingBadge rating={c.rating} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
