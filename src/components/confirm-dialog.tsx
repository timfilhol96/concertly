import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TicketFrame } from "@/components/ticket";
import { ctaClass } from "@/components/cta";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

// Reusable confirmation dialog to replace native window.confirm(), laid out
// as a ticket like the rest of Concertly: a printed band, a tear line, then
// the question. Deletes get a red band. With `requireText`, the confirm button
// waits until that word is typed, and the dialog stays open while the parent
// works (it closes it when done).
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  requireText,
  onConfirm,
  onOpenChange,
}: {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  requireText?: string;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const blocked = !!requireText && typed.trim().toLowerCase() !== requireText.toLowerCase();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md gap-0 border-0 bg-transparent p-0 shadow-none sm:rounded-2xl">
        <TicketFrame
          label={destructive ? "Heads up · No refunds" : "Please confirm"}
          tone={destructive ? "danger" : "brand"}
        >
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="font-display text-xl font-semibold leading-tight">
              {title}
            </AlertDialogTitle>
            {description && (
              <AlertDialogDescription className="text-sm text-muted-foreground">
                {description}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          {requireText && (
            <label className="mt-5 block text-sm">
              <span className="text-muted-foreground">
                Type <strong className="font-semibold text-foreground">{requireText}</strong> to
                confirm
              </span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={loading}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className="mt-2 h-10 w-full rounded-lg border border-hairline bg-surface-2 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          )}
          <AlertDialogFooter className="mt-6 gap-2 sm:space-x-0">
            <AlertDialogCancel
              disabled={loading}
              className={ctaClass({ variant: "surface" }, "mt-0 rounded-full")}
            >
              {cancelLabel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                if (requireText) e.preventDefault();
                onConfirm();
              }}
              disabled={loading || blocked}
              className={cn(
                ctaClass({}, "rounded-full"),
                destructive && "bg-destructive text-destructive-foreground hover:bg-destructive/90",
              )}
            >
              {loading ? "Working…" : confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </TicketFrame>
      </AlertDialogContent>
    </AlertDialog>
  );
}
