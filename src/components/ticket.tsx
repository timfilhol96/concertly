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

/**
 * A dialog or card laid out as a ticket: a band printed with a label (and an
 * optional count or code on the right), a tear line with punched notches,
 * then the body. `tone="danger"` prints the band red, for deletes.
 */
export function TicketFrame({
  label,
  meta,
  tone = "brand",
  className,
  bodyClassName,
  children,
}: {
  label: React.ReactNode;
  meta?: React.ReactNode;
  tone?: "brand" | "danger" | "spotify";
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "ticket-notched w-full overflow-hidden rounded-2xl bg-card text-card-foreground",
        className,
      )}
      style={{ "--notch-at": "38px", "--notch": "9px" } as React.CSSProperties}
    >
      <div
        className={cn(
          "flex h-[38px] items-center justify-between gap-3 border-b-2 border-dashed border-card px-5",
          tone === "danger"
            ? "bg-destructive text-destructive-foreground"
            : tone === "spotify"
              ? "bg-spotify text-black"
              : "ticket-stock",
        )}
      >
        <span className="ticket-label truncate">{label}</span>
        {meta != null && <span className="ticket-label flex-none">{meta}</span>}
      </div>
      <div className={cn("p-6", bodyClassName)}>{children}</div>
    </div>
  );
}

/**
 * A voided ticket for dead ends (404, a page that failed, a broken link):
 * an amber stub with a stamp across it, then the way out underneath.
 */
export function VoidTicket({
  stamp,
  label,
  title,
  body,
  actions,
  className,
}: {
  stamp: string;
  label: string;
  title: string;
  body?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("mx-auto flex w-full max-w-md flex-col items-center text-center", className)}
    >
      <div
        className="ticket-notched ticket-stock relative w-full -rotate-2 overflow-hidden rounded-2xl px-8 pb-6 pt-7 text-left shadow-[0_40px_80px_-30px_oklch(0_0_0/80%)]"
        style={{ "--notch-at": "68%" } as React.CSSProperties}
      >
        <p className="ticket-label opacity-75">{label}</p>
        <p className="mt-2 font-display text-3xl font-semibold leading-tight">{title}</p>
        <Perforation className="mt-6" />
        <div className="mt-4 flex items-center justify-between gap-4">
          <Barcode className="h-8 w-32 opacity-70" />
          <span className="font-marker -mb-1 rotate-[-10deg] rounded-md border-[3px] border-destructive px-2.5 py-1 text-xl uppercase leading-none text-destructive opacity-90 mix-blend-multiply">
            {stamp}
          </span>
        </div>
      </div>
      {body && <div className="mt-8 text-sm text-muted-foreground">{body}</div>}
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}
