import { cn } from "@/lib/utils";

// Concertly's mark: a ticket stub with a sound wave punched through it, in the
// current accent so it follows the theme. Pairs with the wordmark in the
// header and footer. public/favicon.svg is the same drawing in fixed colours.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-7", className)}>
      <rect width="64" height="64" rx="16" fill="var(--brand)" />
      <path
        d="M10 18 H54 V27 A5 5 0 0 0 54 37 V46 H10 V37 A5 5 0 0 0 10 27 Z"
        fill="var(--brand-foreground)"
      />
      <g fill="var(--brand)">
        <rect x="20" y="29" width="3" height="6" rx="1.5" />
        <rect x="26" y="25" width="3" height="14" rx="1.5" />
        <rect x="32" y="22" width="3" height="20" rx="1.5" />
        <rect x="38" y="26" width="3" height="12" rx="1.5" />
        <rect x="44" y="29" width="3" height="6" rx="1.5" />
      </g>
    </svg>
  );
}
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight text-foreground">
        Concertly
      </span>
    </span>
  );
}
