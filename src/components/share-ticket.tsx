import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ctaClass } from "@/components/cta";
import { Barcode, Perforation, TicketField, ticketSerial } from "@/components/ticket";
import { copyText } from "@/lib/clipboard";
import type { Concert } from "@/lib/concerts";

// One show as a ticket the size of a phone story, to screenshot and post.
export function ShowTicketCard({ concert: c, visit }: { concert: Concert; visit: string | null }) {
  const d = new Date(`${c.date}T00:00:00`);
  const songs = c.setlist?.length || c.songsSeen || null;
  const attended = (c.status ?? "attended") === "attended";
  return (
    <div
      className="flex aspect-[9/16] w-full flex-col justify-center rounded-2xl p-5"
      style={{
        background:
          "radial-gradient(120% 80% at 50% 0%, oklch(0.32 0.11 305), oklch(0.165 0.04 305) 65%)",
      }}
    >
      <div
        className="ticket-notched ticket-stock overflow-hidden rounded-2xl"
        style={{ "--notch-at": "calc(100% - 5.25rem)" } as React.CSSProperties}
      >
        <div className="px-5 pb-4 pt-5">
          <div className="flex justify-between">
            <span className="ticket-label">Admit one</span>
            <span className="ticket-label">№ {ticketSerial(c.id)}</span>
          </div>
          {c.artistImageUrl && (
            <img
              src={c.artistImageUrl}
              alt=""
              className="mt-4 aspect-[16/10] w-full rounded-xl object-cover ring-2 ring-current/80"
            />
          )}
          <p className="mt-4 font-mono text-[11px] tracking-[0.1em]">
            {d
              .toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })
              .replace(/,/g, "")
              .toUpperCase()}
          </p>
          <p className="mt-1 break-words font-display text-4xl font-bold uppercase leading-[0.92] tracking-tight">
            {c.artist}
          </p>
          <p className="mt-2 text-sm font-medium">
            {[c.venue, c.city].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 border-t-2 border-current/80 pt-3">
            <TicketField label="Rating">
              <span className="font-display text-xl font-bold">
                {attended && c.rating ? c.rating.toFixed(1) : "–"}
              </span>
            </TicketField>
            <TicketField label="Songs">
              <span className="font-display text-xl font-bold">{songs ?? "–"}</span>
            </TicketField>
            <TicketField label="Visit">
              <span className="font-display text-xl font-bold">{visit ?? "–"}</span>
            </TicketField>
          </div>
        </div>
        <Perforation className="mx-4" />
        <div className="flex items-center gap-4 px-5 py-4">
          <Barcode className="h-11 flex-1" />
          <span className="font-mono text-[11px] font-bold">concertly.app</span>
        </div>
      </div>
    </div>
  );
}

export function ShareTicketButton({ concert, visit }: { concert: Concert; visit: string | null }) {
  const [open, setOpen] = useState(false);
  const caption = `${concert.artist} at ${[concert.venue, concert.city].filter(Boolean).join(", ")}${
    concert.rating ? `, ${concert.rating.toFixed(1)}/10` : ""
  }. Logged on Concertly.`;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className={ctaClass({ variant: "surface" })}>
        <Share2 className="h-4 w-4" aria-hidden="true" /> Share ticket
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] max-w-sm overflow-y-auto rounded-2xl p-5">
        <DialogTitle className="font-display text-lg">Your ticket</DialogTitle>
        <DialogDescription>Take a screenshot to post it, or copy a caption.</DialogDescription>
        <ShowTicketCard concert={concert} visit={visit} />
        <button
          type="button"
          className={ctaClass({}, "w-full")}
          onClick={async () => {
            if (await copyText(caption)) toast.success("Caption copied");
            else toast.error("Couldn't copy");
          }}
        >
          Copy caption
        </button>
      </DialogContent>
    </Dialog>
  );
}
