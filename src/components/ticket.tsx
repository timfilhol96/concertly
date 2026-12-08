import { cn } from "@/lib/utils";

// Building blocks for Concertly's ticket look: the logo, the Wrapped card and
// the show page all read as concert tickets. Notches, torn edges and the
// barcode live in styles.css (.ticket-notched, .ticket-torn, .barcode).

/** A dashed tear line. Horizontal by default; `vertical` for a side stub. */
export function Perforation({
  vertical = false,
  className,
}: {
  vertical?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "border-dashed border-current opacity-60",
        vertical ? "self-stretch border-l-2" : "border-t-2",
        className,
      )}
    />
  );
}

/** A small mono label over a value, like the fields printed on a ticket. */
export function TicketField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="ticket-label opacity-75">{label}</p>
      <div className="mt-1 min-w-0">{children}</div>
    </div>
  );
}

export function Barcode({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("barcode", className)} />;
}

/** A serial number from an id, so every ticket gets a stable "№ 0042". */
export function ticketSerial(id: string, digits = 4): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return String(h % 10 ** digits).padStart(digits, "0");
}

/**
 * A blank ticket for empty states: "Your first show goes here".
 */
export function EmptyTicket({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "ticket-notched mx-auto flex max-w-xl flex-col overflow-hidden rounded-2xl border-2 border-dashed border-brand/50 bg-brand/5 sm:flex-row",
        className,
      )}
      style={{ "--notch-at": "50%" } as React.CSSProperties}
    >
      <div className="min-w-0 flex-1 px-7 py-8 text-center sm:text-left">
        <p className="ticket-label text-brand">Admit one · Date to be announced</p>
        <p className="mt-2 font-display text-2xl font-semibold">{title}</p>
        {body && <div className="mt-1.5 text-sm text-muted-foreground">{body}</div>}
        {action && <div className="mt-5">{action}</div>}
      </div>
      <div className="hidden w-28 flex-none flex-col items-center justify-center gap-3 border-l-2 border-dashed border-brand/40 px-4 text-brand/70 sm:flex">
        <span className="ticket-label">№ 0001</span>
        <Barcode className="h-20 w-10" />
      </div>
    </div>
  );
}
