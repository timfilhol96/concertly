// A big number with a label, topped with a colour stripe (Stats, Festivals).
const TILE_ACCENTS = [
  "var(--grad-sunset)",
  "var(--grad-aurora)",
  "var(--grad-neon)",
  "var(--grad-citrus)",
];

export function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  // A stable accent per label, so a tile keeps its colour across years.
  const accent =
    TILE_ACCENTS[[...label].reduce((h, ch) => h + ch.charCodeAt(0), 0) % TILE_ACCENTS.length];
  return (
    <div className="relative min-w-0 overflow-hidden rounded-xl border border-hairline p-5">
      <span
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: accent }}
        aria-hidden="true"
      />
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p
        className="stat-value mt-2 bg-clip-text font-display text-3xl font-semibold leading-tight text-transparent"
        style={{ backgroundImage: accent }}
      >
        {value}
      </p>
      {sub && <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
