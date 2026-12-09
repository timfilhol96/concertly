import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import { countryName, countryOptions, flagEmoji, useSetArtistOrigin } from "@/lib/artist-origin";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { TicketFrame } from "@/components/ticket";
import { ctaClass } from "@/components/cta";
import { cn } from "@/lib/utils";

const AUTO = "__auto";

/**
 * A native country <select> (the phone's own picker on mobile) that saves the
 * country this person gives an artist. "Automatic" clears their choice.
 */
export function CountrySelect({
  artist,
  value,
  isOverride,
  onDone,
  className,
  autoFocus,
}: {
  artist: string;
  value: string | null;
  isOverride?: boolean;
  onDone?: () => void;
  className?: string;
  autoFocus?: boolean;
}) {
  const setOrigin = useSetArtistOrigin();
  const options = useMemo(() => countryOptions(), []);
  return (
    <select
      aria-label={`Where ${artist} is from`}
      autoFocus={autoFocus}
      value={value ?? ""}
      disabled={setOrigin.isPending}
      onBlur={() => onDone?.()}
      onChange={(e) => {
        const v = e.target.value;
        if (!v) return;
        const code = v === AUTO ? null : v;
        setOrigin.mutate(
          { artist, code },
          {
            onSuccess: () =>
              toast.success(
                code
                  ? `${artist}: ${flagEmoji(code)} ${countryName(code)}`
                  : `${artist}: back to automatic`,
              ),
            onError: () => toast.error("Couldn't save the country"),
          },
        );
        onDone?.();
      }}
      className={cn(
        "h-9 max-w-full rounded-lg border border-hairline bg-surface px-2 font-sans text-sm text-foreground",
        className,
      )}
    >
      <option value="" disabled>
        Pick a country…
      </option>
      {isOverride && <option value={AUTO}>Automatic (clear my choice)</option>}
      {options.map((o) => (
        <option key={o.code} value={o.code}>
          {flagEmoji(o.code)} {o.name}
        </option>
      ))}
    </select>
  );
}

/** "🇦🇺 Australia ✎", or "Add country" when unknown; tap to pick. */
export function ArtistCountry({
  artist,
  code,
  isOverride,
}: {
  artist: string;
  code: string | null;
  isOverride: boolean;
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <CountrySelect
        artist={artist}
        value={code}
        isOverride={isOverride}
        autoFocus
        onDone={() => setEditing(false)}
      />
    );
  }
  if (!code) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="font-semibold underline decoration-dotted decoration-2 underline-offset-4 hover:opacity-70"
      >
        Add country
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title={`${countryName(code)}${isOverride ? " (set by you)" : ""}. Tap to change.`}
      className="group inline-flex items-center gap-1.5 text-left"
    >
      <span aria-hidden="true">{flagEmoji(code)}</span>
      <span>{countryName(code, true)}</span>
      <Pencil
        aria-hidden="true"
        className="h-3.5 w-3.5 opacity-40 transition-opacity group-hover:opacity-80"
      />
    </button>
  );
}

/** Lists the artists without a country so they can be filled in, one select each. */
export function MissingCountriesDialog({
  open,
  onOpenChange,
  artists,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  artists: string[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* The ticket band takes the top edge: no corner ✕, a Done button instead. */}
      <DialogContent className="max-w-md gap-0 border-0 bg-transparent p-0 shadow-none sm:rounded-2xl [&>button:last-child]:hidden">
        <TicketFrame label="Where are they from?" meta={`${artists.length} to go`}>
          <DialogTitle className="font-display text-xl font-semibold leading-tight">
            Artists without a country
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            We couldn't tell for sure where these come from. Pick a country and it shows as a flag
            everywhere. Only you see your picks; a wrong flag can be changed on the show's page.
          </DialogDescription>
          {artists.length === 0 ? (
            <p className="mt-5 font-hand text-2xl">All done, every artist has a flag.</p>
          ) : (
            <ul className="mt-4 max-h-[55vh] divide-y divide-hairline overflow-y-auto pr-1">
              {artists.map((a) => (
                <li key={a} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate font-medium">{a}</span>
                  <CountrySelect artist={a} value={null} className="w-40 flex-none" />
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex justify-end">
            <DialogClose className={ctaClass({ size: "md" })}>Done</DialogClose>
          </div>
        </TicketFrame>
      </DialogContent>
    </Dialog>
  );
}
