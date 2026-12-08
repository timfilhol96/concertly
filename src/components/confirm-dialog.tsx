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

// Reusable confirmation dialog to replace native window.confirm(), laid out
// as a ticket like the rest of Concertly: a printed band, a tear line, then
// the question. Deletes get a red band.
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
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
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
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
          <AlertDialogFooter className="mt-6 gap-2 sm:space-x-0">
            <AlertDialogCancel
              disabled={loading}
              className={ctaClass({ variant: "surface" }, "mt-0 rounded-full")}
            >
              {cancelLabel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={onConfirm}
              disabled={loading}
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
