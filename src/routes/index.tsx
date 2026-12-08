import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Wordmark } from "@/components/logo";
import { useEffect } from "react";
import { ArrowRight, BarChart3, Download, ListMusic, Sparkles, Ticket, Users } from "lucide-react";
import heroImg from "@/assets/hero-concert.jpg";
import {
  genreBreakdown,
  getStats,
  rankBy,
  recentConcerts,
  showsByMonth,
  showsByYear,
} from "@/lib/mock-data";
import { formatDuration } from "@/lib/utils";
import { ctaClass } from "@/components/cta";
import { SITE_URL } from "@/lib/site";
import { Barcode, Perforation, TicketField } from "@/components/ticket";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Concertly: Track every show you attend" },
      {
        name: "description",
        content:
          "The stats.fm for live music. Log every gig and watch your touring history come alive in stats, charts, and shareable year-in-review cards.",
      },
      { property: "og:title", content: "Concertly: Track every show you attend" },
      {
        property: "og:description",
        content:
          "The stats.fm for live music. Log every gig and watch your touring history come alive in stats and shareable year-in-review cards.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
  }),
  component: Landing,
});

function Landing() {
  const nav = useNavigate();

  // Safety net for sign-in links that return to "/" with tokens in the URL hash
  // (e.g. older email confirmation links): finish signing in, then go to the app.
  useEffect(() => {
    if (!/access_token=|refresh_token=/.test(window.location.hash)) return;
    import("@/integrations/supabase/client").then(({ supabase }) =>
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) nav({ to: "/diary", replace: true });
      }),
    );
  }, [nav]);

  const stats = getStats();
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-5 sm:px-6">
          <Link to="/" aria-label="Concertly home" className="inline-flex">
            <Wordmark className="[&>span:last-child]:max-[359px]:hidden" />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/auth"
              className={ctaClass({ variant: "surface", size: "sm" }, "sm:h-9 sm:px-4 sm:text-sm")}
            >
              Log in
            </Link>
            <Link
              to="/auth"
              search={{ mode: "sign-up" }}
              className={ctaClass({ size: "sm" }, "sm:h-9 sm:px-4 sm:text-sm")}
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <img
          src={heroImg}
          alt="Concert crowd silhouetted against stage lights"
          width={1920}
          height={1080}
          className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30 grayscale"
        />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_20%,color-mix(in_oklab,var(--brand)_22%,transparent),transparent_70%)]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background/60 via-background/40 to-background" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(80%_50%_at_50%_0%,transparent_0%,var(--background)_85%)]" />

        <div className="mx-auto max-w-[1180px] px-6 pb-28 pt-32 md:pb-40 md:pt-44">
          <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="animate-reveal">
              <div className="ticket-label mb-6 inline-flex items-center gap-2 rounded-md border-2 border-dashed border-brand/50 px-3 py-1.5 text-brand">
                Admit one · Open beta · Free forever
              </div>
              <h1 className="font-display text-5xl font-semibold leading-[0.98] tracking-tight md:text-6xl lg:text-7xl">
                Track every show.
                <br />
                <span className="gradient-text">Discover your live music story.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl">
                The stats.fm for concert junkies. Log every gig, festival, and underground set, then
                watch your personal touring history come alive in stats, charts, and shareable
                year‑in‑review cards.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-4">
                <Link to="/auth" className={ctaClass({ size: "lg" }, "group")}>
                  Start logging for free
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <a href="#features" className={ctaClass({ variant: "surface", size: "lg" })}>
                  See what it does
                </a>
              </div>
            </div>
            <HeroTickets />
          </div>

          {/* Floating stat strip - sample data, labelled as such */}
          <p className="mt-20 mb-3 text-xs font-medium text-muted-foreground">
            Example: what a few years of concert-going looks like on Concertly
          </p>
          <div
            className="ticket-notched grid grid-cols-2 overflow-hidden rounded-2xl bg-card md:grid-cols-4"
            style={{ "--notch-at": "50%" } as React.CSSProperties}
          >
            {[
              { k: "Shows tracked", v: stats.total.toString() },
              { k: "Unique artists", v: stats.uniqueArtists.toString() },
              { k: "Cities", v: stats.uniqueCities.toString() },
              { k: "Hours live", v: formatDuration(stats.hoursLive) },
            ].map((s, i) => (
              <div
                key={s.k}
                className={`p-6 animate-count md:px-8 ${i > 0 ? "md:border-l-2 md:border-dashed md:border-foreground/15" : ""} ${i % 2 === 1 ? "border-l-2 border-dashed border-foreground/15" : ""} ${i >= 2 ? "border-t-2 border-dashed border-foreground/15 md:border-t-0" : ""}`}
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <p className="ticket-label text-muted-foreground">{s.k}</p>
                <p className="mt-2 font-display text-4xl font-semibold md:text-5xl">{s.v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-[1180px] scroll-mt-8 px-6 py-24">
        <h2 className="font-display text-4xl font-semibold tracking-tight md:text-5xl">
          A diary for the <span className="text-brand">front row</span>.
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Every gig you've ever been to, finally in one place, with the receipts to prove it.
        </p>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Ticket,
              title: "Log it in seconds",
              body: "Search artist, pick a date, done. We pull setlists, openers and tour name automatically.",
            },
            {
              icon: BarChart3,
              title: "Stats that hit",
              body: "Top artists, top venues, attendance heatmaps, genre breakdowns and travel stats.",
            },
            {
              icon: Sparkles,
              title: "Your Concertly Wrapped",
              body: "A beautiful, shareable year‑in‑review card of your concerts. Made for stories.",
            },
            {
              icon: ListMusic,
              title: "Setlists to playlists",
              body: "Turn the setlist of any show you logged into a Spotify playlist and relive the night.",
            },
            {
              icon: Users,
              title: "Friends",
              body: "Add friends, browse their shows, and discover the gigs you went to together.",
            },
            {
              icon: Download,
              title: "Yours, forever",
              body: "Import your history from a CSV and export everything at any time. Your memories, your data.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="ticket-torn stub-past relative rounded-r-2xl py-6 pl-8 pr-6"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-brand-foreground">
                  <f.icon className="h-5 w-5" />
                </div>
                <span className="ticket-label text-muted-foreground">Admit one</span>
              </div>
              <h3 className="font-display text-xl font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Product preview built from the sample data */}
      <section className="mx-auto max-w-[1180px] px-6 pb-24">
        <h2 className="font-display text-4xl font-semibold tracking-tight md:text-5xl">
          A look inside.
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          This is what your dashboard looks like once a few years of shows are logged. Sample data
          shown.
        </p>
        <AppPreview />
      </section>

      {/* CTA: the ticket itself */}
      <section className="mx-auto max-w-[1180px] px-6 pb-32">
        <div
          className="ticket-notched md-stub-right ticket-stock flex flex-col overflow-hidden rounded-3xl md:flex-row"
          style={
            {
              "--notch-at": "calc(100% - 6.5rem)",
              "--stub-at": "calc(100% - 15rem)",
            } as React.CSSProperties
          }
        >
          <div className="min-w-0 flex-1 p-10 md:p-14">
            <p className="ticket-label">Admit one · Tonight · Doors open now</p>
            <h2 className="mt-4 font-display text-4xl font-bold tracking-tight md:text-6xl">
              Start your live music archive tonight.
            </h2>
            <p className="mt-4 max-w-xl text-lg opacity-80">
              Create a free account, log the shows you remember, and watch your stats build up from
              the very first one.
            </p>
            <Link to="/auth" className={ctaClass({ variant: "inverse", size: "lg" }, "mt-8")}>
              Create your account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <Perforation className="mx-6 md:hidden" />
          <Perforation vertical className="my-6 hidden md:block" />
          <div className="flex items-center gap-5 px-10 py-6 md:w-60 md:flex-none md:flex-col md:justify-center md:px-8">
            <div>
              <p className="ticket-label">Price</p>
              <p className="font-display text-4xl font-bold">Free</p>
            </div>
            <Barcode className="h-12 flex-1 md:h-24 md:w-full md:flex-none" />
            <p className="ticket-label">№ 0001</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-6 px-6 py-10 md:flex-row md:items-center">
          <div>
            <Wordmark />
            <p className="mt-1 text-xs text-muted-foreground">
              Made for the front row · © {new Date().getFullYear()}
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-muted-foreground">
            <Link to="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-foreground">
              Terms
            </Link>
            <Link to="/trust" className="hover:text-foreground">
              Trust
            </Link>
            <Link to="/concert-stats" className="hover:text-foreground">
              Concert stats
            </Link>
            <Link to="/blog/best-concert-trackers" className="hover:text-foreground">
              Best concert trackers
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function AppPreview() {
  const busiestYear = [...showsByYear()].sort((a, b) => b.count - a.count)[0];
  const months = showsByMonth(Number(busiestYear.year));
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  const artists = rankBy("artist", 5);
  const genres = genreBreakdown().slice(0, 4);
  const recent = recentConcerts(3);

  return (
    <div className="mt-12 overflow-hidden rounded-3xl border border-hairline bg-card shadow-2xl glow-brand">
      {/* Fake window chrome */}
      <div className="flex items-center gap-2 border-b border-hairline px-5 py-3">
        <span className="h-3 w-3 rounded-full bg-surface-3" />
        <span className="h-3 w-3 rounded-full bg-surface-3" />
        <span className="h-3 w-3 rounded-full bg-surface-3" />
        <span className="ml-4 text-xs text-muted-foreground">Dashboard</span>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-3 md:p-6">
        <div className="rounded-2xl border border-hairline bg-surface p-5 md:col-span-2">
          <p className="eyebrow text-muted-foreground">Shows per month · {busiestYear.year}</p>
          <div className="mt-6 flex h-40 items-end gap-1.5 md:gap-2">
            {months.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                <div
                  className="w-full rounded-md bg-gradient-to-t from-pink to-brand"
                  style={{
                    height: `${Math.max(4, (m.count / maxMonth) * 128)}px`,
                    opacity: m.count ? 1 : 0.25,
                  }}
                />
                <span className="text-[11px] text-muted-foreground">{m.label.slice(0, 1)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface p-5">
          <p className="eyebrow text-muted-foreground">Top artists</p>
          <ol className="mt-4 space-y-3">
            {artists.map((a, i) => (
              <li key={a.name} className="flex items-center gap-3 text-sm">
                <span className="w-4 font-display font-semibold text-muted-foreground">
                  {i + 1}
                </span>
                <span className="flex-1 truncate font-semibold">{a.name}</span>
                <span className="text-xs text-muted-foreground">{a.count}×</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface p-5">
          <p className="eyebrow text-muted-foreground">Top genres</p>
          <div className="mt-4 space-y-3">
            {genres.map((g, i) => (
              <div key={g.name} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span>{g.name}</span>
                  <span className="text-muted-foreground">{g.pct}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${g.pct}%`, backgroundColor: `var(--chart-${(i % 5) + 1})` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-hairline bg-surface p-5 md:col-span-2">
          <p className="eyebrow text-muted-foreground">Recent memories</p>
          <ul className="mt-4 space-y-2">
            {recent.map((c) => (
              <li
                key={c.id}
                className="ticket-torn stub-past flex items-center justify-between gap-4 rounded-r-xl py-3 pl-5 pr-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-display font-semibold">{c.artist}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {c.venue} · {c.city}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {new Date(c.date).toLocaleDateString("en", {
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// The hero's picture: two sample tickets, one torn (been there), one whole
// (coming up). Sample data, like the stat strip.
function HeroTickets() {
  const [last] = [...recentConcerts(5)].sort((a, b) => b.rating - a.rating);
  const date = new Date(last.date)
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    })
    .toUpperCase();
  return (
    <div className="relative mx-auto w-full max-w-md lg:mx-0" aria-hidden="true">
      <div
        className="ticket-notched absolute inset-x-6 -top-8 rotate-[5deg] rounded-2xl bg-pink/90 px-6 py-5 text-brand-foreground"
        style={{ "--notch-at": "70%" } as React.CSSProperties}
      >
        <p className="ticket-label">Coming up · Admit one</p>
        <p className="mt-2 font-display text-2xl font-bold">Your next show</p>
        <p className="h-16" />
      </div>
      <div
        className="ticket-notched ticket-stock relative -rotate-2 overflow-hidden rounded-2xl shadow-[0_40px_80px_-30px_oklch(0_0_0/80%)]"
        style={{ "--notch-at": "calc(100% - 4.75rem)" } as React.CSSProperties}
      >
        <div className="px-6 pb-5 pt-6">
          <div className="flex justify-between">
            <span className="ticket-label">Admit one</span>
            <span className="ticket-label">№ 0142</span>
          </div>
          <p className="mt-5 font-mono text-xs tracking-[0.1em]">{date}</p>
          <p className="mt-1 font-display text-5xl font-bold uppercase leading-[0.9] tracking-tight">
            {last.artist}
          </p>
          <p className="mt-2 text-sm font-medium">
            {last.venue} · {last.city}
          </p>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t-2 border-current/80 pt-3">
            <TicketField label="Rating">
              <span className="font-display text-2xl font-bold">{last.rating.toFixed(1)}</span>
            </TicketField>
            <TicketField label="Songs">
              <span className="font-display text-2xl font-bold">{last.songsSeen ?? 21}</span>
            </TicketField>
            <TicketField label="Genre">
              <span className="block truncate font-display text-xl font-bold">{last.genre}</span>
            </TicketField>
          </div>
        </div>
        <Perforation className="mx-5" />
        <div className="flex items-center gap-4 px-6 py-4">
          <Barcode className="h-10 flex-1" />
          <span className="font-mono text-[11px] font-bold">concertly.app</span>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">Sample ticket</p>
    </div>
  );
}
