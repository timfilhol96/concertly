import { cn } from "@/lib/utils";

// Concertly's mark: the "C" from the favicon, drawn in the current accent so it
// follows the theme. Pairs with the wordmark in the header and footer.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-7", className)}>
      <rect width="64" height="64" rx="16" fill="var(--brand)" />
      <path
        d="M42.6 21.4 A15 15 0 1 0 42.6 42.6"
        fill="none"
        stroke="var(--brand-foreground)"
        strokeWidth="9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight text-foreground">Concertly</span>
    </span>
  );
}
