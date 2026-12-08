import { Link, createFileRoute, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";
import { CHANGELOG, markChangesSeen } from "@/lib/changelog";
import { SITE_URL } from "@/lib/site";

export const Route = createFileRoute("/changelog")({
  head: () => ({
    meta: [
      { title: "What's new · Concertly" },
      { name: "description", content: "New features and fixes in Concertly, newest first." },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/changelog` }],
  }),
  component: ChangelogPage,
});

// Each release is a torn ticket stub, its date on the stub.
function ChangelogPage() {
  useEffect(() => markChangesSeen(), []);
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const backClass =
    "mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground";

  return (
    <main className="mx-auto max-w-3xl px-6 py-12 md:py-16">
      {/* Back to wherever they opened it from; straight in from a link, home. */}
      {canGoBack ? (
        <button type="button" onClick={() => router.history.back()} className={backClass}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
      ) : (
        <Link to="/" className={backClass}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Concertly
        </Link>
      )}
      <p className="ticket-label text-brand">What's new</p>
      <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
        Changes to Concertly
      </h1>
      <p className="mt-4 text-muted-foreground">New features and fixes, newest first.</p>

      <ol className="mt-10 space-y-4">
        {CHANGELOG.map((r) => {
          const d = new Date(`${r.date}T00:00:00Z`);
          return (
            <li
              key={`${r.date}-${r.title}`}
              className="ticket-torn stub-past flex flex-col rounded-r-2xl sm:flex-row"
            >
              <time
                dateTime={r.date}
                className="flex flex-none items-baseline gap-2 border-b-2 border-dashed border-foreground/15 py-3 pl-6 pr-5 sm:w-28 sm:flex-col sm:items-center sm:justify-center sm:gap-0.5 sm:border-b-0 sm:border-r-2 sm:pl-5"
              >
                <span className="ticket-label text-muted-foreground">
                  {d.toLocaleString("en", { month: "short", timeZone: "UTC" })}
                </span>
                <span className="font-display text-2xl font-bold leading-none">
                  {d.getUTCDate()}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {d.getUTCFullYear()}
                </span>
              </time>
              <div className="min-w-0 flex-1 px-6 py-5">
                <h2 className="font-display text-xl font-semibold">{r.title}</h2>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
                  {r.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
