import { cn } from "@/lib/utils";
import { countryCode, flagEmoji } from "@/lib/artist-origin";

/** A big flag for a country name, or its rank when we can't tell the country. */
export function CountryFlag({
  name,
  rank,
  className,
}: {
  name: string;
  rank?: number;
  className?: string;
}) {
  const code = countryCode(name);
  if (!code)
    return rank == null ? null : (
      <span className={cn("w-8 text-center text-xs font-bold text-muted-foreground", className)}>
        {String(rank).padStart(2, "0")}
      </span>
    );
  return (
    <span
      aria-hidden="true"
      title={name}
      className={cn("w-8 text-center text-[28px] leading-none", className)}
    >
      {flagEmoji(code)}
    </span>
  );
}
