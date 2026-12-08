import { cn } from "@/lib/utils";
import { ratingColor, ratingGradient, ratingScaleGradient } from "@/lib/rating-color";

// A rating as a coloured chip: the colour follows the score (see rating-color).
export function RatingBadge({
  rating,
  size = "md",
  className,
}: {
  rating: number | null | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  if (!rating) {
    return <span className={cn("font-mono text-sm text-muted-foreground", className)}>–</span>;
  }
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full font-display font-semibold tabular-nums text-[oklch(0.17_0.01_290)] shadow-[0_6px_16px_-8px_var(--rating-glow)]",
        size === "sm" && "h-6 min-w-[2.6rem] px-2 text-xs",
        size === "md" && "h-7 min-w-[3rem] px-2.5 text-sm",
        size === "lg" && "h-10 min-w-[4.25rem] px-3.5 text-xl",
        className,
      )}
      style={
        {
          background: ratingGradient(rating),
          "--rating-glow": ratingColor(rating),
        } as React.CSSProperties
      }
      title={`${rating.toFixed(1)} / 10`}
    >
      {rating.toFixed(1)}
    </span>
  );
}

// A thin meter: the full heat scale, revealed up to the score.
export function RatingMeter({ rating, className }: { rating: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, ((rating - 4) / 6) * 100));
  return (
    <span
      className={cn("relative block h-1.5 overflow-hidden rounded-full bg-surface-2", className)}
      aria-hidden="true"
    >
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: ratingScaleGradient(),
          clipPath: `inset(0 ${100 - pct}% 0 0 round 999px)`,
        }}
      />
    </span>
  );
}
