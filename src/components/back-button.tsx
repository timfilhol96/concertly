import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "← Back" to the page this one was opened from (the account menu, a footer
 * link…). Opened directly from a link, it goes home instead.
 */
export function BackButton({ className }: { className?: string }) {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const cls = cn(
    "mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground",
    className,
  );
  return canGoBack ? (
    <button type="button" onClick={() => router.history.back()} className={cls}>
      <ArrowLeft className="h-3.5 w-3.5" /> Back
    </button>
  ) : (
    <Link to="/" className={cls}>
      <ArrowLeft className="h-3.5 w-3.5" /> Back to Concertly
    </Link>
  );
}
