import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Calendar, ListMusic, MapPin, Music, Star, Ticket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  useAddConcert,
  useConcertDetail,
  useConcerts,
  useDeleteConcert,
  useUpdateConcert,
  type OpenerSetlist,
} from "@/lib/concerts";
import {
  lookupArtistImageFn,
  getSpotifyArtist,
  lookupCoPerformers,
  lookupSetlist,
  type ArtistSuggestion,
  type CoPerformer,
} from "@/lib/setlistfm.functions";
import { AlertTriangle, Crown, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";
import { ctaClass } from "@/components/cta";
import { PageTitle } from "@/components/page-title";
import { nameKey, samePlace } from "@/lib/music-match";
import { useArtistSearch } from "@/hooks/use-artist-search";

type Search = { id?: string };

export const Route = createFileRoute("/_authenticated/add")({
  head: () => ({
    meta: [
      { title: "Log a show · Concertly" },
      {
        name: "description",
        content:
          "Log a concert on Concertly in seconds: artist, date and venue, with setlists and artwork pulled in automatically.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Search => ({
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: AddShow,
});

function AddShow() {
  const nav = useNavigate();
  const { id } = Route.useSearch();
  const { data: concerts } = useConcerts();
  // The full row (with setlists): the shared list query leaves them out.
  const { data: existingRow, isLoading: existingLoading } = useConcertDetail(id);
  const existing = existingRow ?? undefined;
  const isEdit = Boolean(id);
  // While editing, we might be waiting on the row to load on a hard refresh /
  // deep link. Show a loading state so the user doesn't see a blank form (and
  // can't accidentally overwrite the record with empty values).
  const editLoading = isEdit && !existing && existingLoading;
  const editNotFound = isEdit && !existing && !existingLoading;

  const add = useAddConcert();
  const update = useUpdateConcert();
  const del = useDeleteConcert();
  const fetchSetlist = useServerFn(lookupSetlist);
  const fetchCoPerformers = useServerFn(lookupCoPerformers);
  const fetchArtistImage = useServerFn(lookupArtistImageFn);
  const fetchArtistSuggestions = useArtistSearch();
  const fetchArtistDetails = useServerFn(getSpotifyArtist);
  // The Spotify artist the user confirmed (picked from the list, or the only
  // exact match for what they typed). Image and genre come from it right away.
  const [confirmedArtist, setConfirmedArtist] = useState<ArtistSuggestion | null>(null);
  const [artistLoading, setArtistLoading] = useState(false);

  const [rating, setRating] = useState(8);
  const [openers, setOpeners] = useState<string[] | null>(null);
  const [songsSeen, setSongsSeen] = useState<number | null>(null);
  const [setlist, setSetlist] = useState<string[] | null>(null);
  const [artistImageUrl, setArtistImageUrl] = useState<string | null>(null);
  const [openerSetlists, setOpenerSetlists] = useState<OpenerSetlist[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [coPerformers, setCoPerformers] = useState<CoPerformer[] | null>(null);
  const [selectedCo, setSelectedCo] = useState<Set<string>>(new Set());
  const [headliner, setHeadliner] = useState<string>("");
  const [loggingCo, setLoggingCo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // setlist.fm listed the show somewhere other than what the user typed.
  const [venueConflict, setVenueConflict] = useState<{
    venue: string;
    city: string | null;
    country: string | null;
  } | null>(null);
  const [picker, setPicker] = useState<{
    title: string;
    description: string;
    options: ArtistSuggestion[];
    resolve: (a: ArtistSuggestion | null) => void;
  } | null>(null);
  const [status, setStatus] = useState<"attended" | "upcoming" | "wishlist">("attended");
  const [form, setForm] = useState({
    artist: "",
    tour: "",
    date: new Date().toISOString().slice(0, 10),
    venue: "",
    city: "",
    country: "",
    genre: "",
    notes: "",
    ticketPrice: "",
  });
  // Track whether the user has typed anything so we don't clobber their input
  // when `existing` arrives late from the query.
  const [dirty, setDirty] = useState(false);
  const hydratedIdRef = useRef<string | null>(null);

  // When the edit row arrives (async), hydrate the form once - unless the user
  // has already started typing.
  useEffect(() => {
    if (!existing) return;
    if (hydratedIdRef.current === existing.id) return;
    if (dirty) return;
    hydratedIdRef.current = existing.id;
    setRating(existing.rating);
    setOpeners(existing.openers);
    setSongsSeen(existing.songsSeen);
    setSetlist(existing.setlist ?? null);
    setArtistImageUrl(existing.artistImageUrl);
    setOpenerSetlists(existing.openerSetlists ?? null);
    setHeadliner(existing.artist);
    setStatus(existing.status ?? "attended");
    setForm({
      artist: existing.artist,
      tour: existing.tour ?? "",
      date: existing.date,
      venue: existing.venue,
      city: existing.city,
      country: existing.country ?? "",
      genre: existing.genre ?? "",
      notes: existing.notes ?? "",
      ticketPrice: existing.ticketPrice != null ? String(existing.ticketPrice) : "",
    });
  }, [existing, dirty]);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setDirty(true);
    setForm((f) => ({ ...f, [k]: v }));
  }

  function pickArtist(
    title: string,
    description: string,
    options: ArtistSuggestion[],
  ): Promise<ArtistSuggestion | null> {
    return new Promise((resolve) => {
      setPicker({ title, description, options, resolve });
    });
  }

  // Fill the artist's image and genre as soon as the artist is confirmed.
  // A search hit usually carries both; otherwise fetch the full artist.
  async function confirmArtist(a: ArtistSuggestion) {
    setDirty(true);
    setConfirmedArtist(a);
    setForm((f) => ({ ...f, artist: a.name, genre: a.genre ?? "" }));
    setArtistImageUrl(a.image);
    if ((a.image && a.genre) || !a.id) return;
    setArtistLoading(true);
    try {
      const full = await fetchArtistDetails({ data: { id: a.id } });
      setArtistImageUrl((img) => img ?? full.image);
      setForm((f) => (f.artist === a.name && !f.genre ? { ...f, genre: full.genre ?? "" } : f));
    } catch {
      // Image and genre are optional.
    } finally {
      setArtistLoading(false);
    }
  }

  // Typing a new name drops the previous confirmation and its image.
  function onArtistTyped(v: string) {
    set("artist", v);
    const current = confirmedArtist?.name ?? existing?.artist;
    if (current && v.trim() !== current) {
      setConfirmedArtist(null);
      setArtistImageUrl(null);
    }
  }

  // Leaving the field with a typed name: confirm it when exactly one Spotify
  // artist has that exact name. Otherwise "Fetch setlist" asks which one.
  async function onArtistBlur() {
    const name = form.artist.trim();
    if (!name || confirmedArtist?.name === name) return;
    // Editing a show without renaming the artist keeps what's saved.
    if (existing && name === existing.artist) return;
    try {
      const suggestions = await fetchArtistSuggestions(name);
      const exact = suggestions.filter((s) => s.name.toLowerCase() === name.toLowerCase());
      if (exact.length === 1) await confirmArtist(exact[0]);
    } catch {
      // Non-fatal: the user can still fetch the setlist, which asks.
    }
  }

  async function onAutoFill() {
    if (!form.artist.trim() || !form.date) {
      toast.error("Add an artist and date first");
      return;
    }
    setLooking(true);
    try {
      const name = form.artist.trim();
      const alreadyConfirmed = confirmedArtist?.name === name ? confirmedArtist : null;
      const suggestions = alreadyConfirmed
        ? []
        : await fetchArtistSuggestions(name).catch(() => [] as ArtistSuggestion[]);

      // Artist disambiguation: ask the user to pick when there isn't a single
      // clean match in Spotify. Done before the setlist lookup so the server
      // can use that exact artist for the image + genre in the same request.
      const lc = name.toLowerCase();
      const exact = suggestions.filter((s) => s.name.toLowerCase() === lc);
      let chosenArtist: ArtistSuggestion | null = alreadyConfirmed;
      if (alreadyConfirmed) {
        // Picked already; no need to ask again.
      } else if (exact.length === 1) {
        chosenArtist = exact[0];
      } else if (exact.length > 1) {
        chosenArtist = await pickArtist(
          "Multiple artists share this name",
          "Pick the one you saw. We use it for the image and genre.",
          exact,
        );
      } else if (suggestions.length > 0) {
        chosenArtist = await pickArtist(
          "Artist not found exactly",
          "Pick the closest match, or cancel to keep the name as-is.",
          suggestions.slice(0, 6),
        );
      }
      if (chosenArtist && !alreadyConfirmed) void confirmArtist(chosenArtist);

      const r = await fetchSetlist({
        data: {
          artist: name,
          date: form.date,
          city: form.city.trim() || undefined,
          spotifyArtistId: chosenArtist?.id ?? undefined,
        },
      });

      if (!r.found) {
        // Concert isn't on setlist.fm - the response still carries the picked
        // artist's image + genre so the entry isn't bare.
        const image = r.artistImageUrl;
        const genre = r.genre;
        setForm((f) => ({
          ...f,
          artist: chosenArtist?.name ?? f.artist,
          genre: f.genre || genre || "",
        }));
        setArtistImageUrl((img) => img ?? image);
        toast.message("No setlist found", {
          description:
            image || genre
              ? "The artist's image and genre are still filled in."
              : "Try the exact artist spelling, or fill the details manually.",
        });
        return;
      }

      const artistImage = r.artistImageUrl;
      const artistGenre = r.genre;

      // Never silently replace a venue/city the user typed: if setlist.fm
      // disagrees, keep theirs and ask (the banner above the venue fields).
      const typedVenue = form.venue.trim();
      const typedCity = form.city.trim();
      const conflict =
        !!r.venue &&
        ((!!typedVenue && !samePlace(typedVenue, r.venue)) ||
          (!!typedCity && !!r.city && !samePlace(typedCity, r.city)));
      setVenueConflict(conflict ? { venue: r.venue!, city: r.city, country: r.country } : null);
      setForm((f) => ({
        ...f,
        artist: chosenArtist?.name ?? r.artist ?? f.artist,
        tour: r.tour ?? "",
        venue: conflict ? f.venue : (r.venue ?? f.venue),
        city: conflict ? f.city : (r.city ?? f.city),
        country: conflict ? f.country : (r.country ?? f.country),
        genre: f.genre || artistGenre || "",
      }));
      setOpeners(r.openers.length ? r.openers : null);
      setSongsSeen(r.songsSeen);
      setSetlist(r.songs.length ? r.songs : null);
      setArtistImageUrl((img) => img ?? artistImage);
      setOpenerSetlists(r.openerSetlists.length ? r.openerSetlists : null);
      if (conflict) {
        toast.warning("Venue doesn't match setlist.fm", {
          description: `setlist.fm lists this show at ${[r.venue, r.city].filter(Boolean).join(", ")}. Check the venue below.`,
        });
      } else {
        toast.success("Pulled from setlist.fm", {
          description:
            [
              r.tour,
              r.openers.length ? `${r.openers.length} opener(s)` : null,
              r.openerSetlists.length ? `${r.openerSetlists.length} opener setlists` : null,
              r.songs.length ? `${r.songs.length} songs` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Details filled in.",
        });
      }

      // Look for other artists at the same venue/date
      const venue = r.venue ?? form.venue;
      if (venue) {
        try {
          const exclude = [r.artist ?? form.artist, ...r.openers];
          const co = await fetchCoPerformers({
            data: { date: form.date, venue, excludeArtists: exclude },
          });
          if (co.length > 0) {
            setCoPerformers(co);
            setSelectedCo(new Set(co.map((c) => c.artist)));
            setHeadliner(r.artist ?? form.artist);
          } else {
            setCoPerformers(null);
            setSelectedCo(new Set());
          }
        } catch {
          // non-fatal
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLooking(false);
    }
  }

  type SavePayload = Parameters<typeof add.mutateAsync>[0];
  const [duplicateWarn, setDuplicateWarn] = useState<{
    payload: SavePayload;
    reason: string;
  } | null>(null);

  function findDuplicate(p: { date: string; venue: string; artist: string }): string | null {
    if (!concerts || isEdit) return null;
    const a = p.artist.toLowerCase();
    const sameDateVenue = concerts.find(
      (c) => c.date === p.date && samePlace(c.venue ?? "", p.venue),
    );
    if (sameDateVenue)
      return `You already logged a show at ${sameDateVenue.venue} on ${p.date} (${sameDateVenue.artist}).`;
    const sameDateArtist = concerts.find(
      (c) => c.date === p.date && (c.artist ?? "").toLowerCase() === a,
    );
    if (sameDateArtist)
      return `You already logged ${sameDateArtist.artist} on ${p.date} at ${sameDateArtist.venue}.`;
    return null;
  }

  async function saveConcert(payload: SavePayload) {
    try {
      if (isEdit && existing) {
        await update.mutateAsync({ id: existing.id, ...payload });
        toast.success("Show updated");
      } else {
        await add.mutateAsync(payload);
        toast.success("Show logged! 🎉", { description: "Your archive just got bigger." });
      }
      nav({ to: "/shows" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the show");
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload: SavePayload = {
      artist: form.artist.trim(),
      tour: form.tour.trim() || null,
      openers,
      date: form.date,
      venue: form.venue.trim(),
      city: form.city.trim(),
      country: form.country.trim() || null,
      rating,
      genre: form.genre.trim() || null,
      notes: form.notes.trim() || null,
      ticketPrice: form.ticketPrice ? Number(form.ticketPrice) : null,
      songsSeen,
      setlist,
      artistImageUrl,
      openerSetlists,
      status,
    };
    const dupReason = findDuplicate({
      date: payload.date,
      venue: payload.venue,
      artist: payload.artist,
    });
    if (dupReason) {
      setDuplicateWarn({ payload, reason: dupReason });
      return;
    }
    await saveConcert(payload);
  }

  async function performDelete() {
    if (!existing) return;
    setConfirmDelete(false);
    try {
      await del.mutateAsync(existing.id);
      toast.success("Show deleted");
      nav({ to: "/shows" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete");
    }
  }

  async function onLogSelectedCoPerformers() {
    if (!coPerformers || selectedCo.size === 0) return;
    const targets = coPerformers.filter((c) => selectedCo.has(c.artist));
    setLoggingCo(true);
    let ok = 0;
    try {
      // Reuse images already saved on the user's other shows; only look up
      // the rest, in parallel.
      const known = new Map<string, string>();
      for (const k of concerts ?? []) {
        if (k.artistImageUrl) known.set(nameKey(k.artist), k.artistImageUrl);
      }
      const images = await Promise.all(
        targets.map(async (c) => {
          const saved = known.get(nameKey(c.artist));
          if (saved) return [c.artist, saved] as const;
          try {
            const { url } = await fetchArtistImage({ data: { artist: c.artist } });
            return [c.artist, url] as const;
          } catch {
            return [c.artist, null] as const;
          }
        }),
      );
      const imageMap = new Map(images);

      const headlinerName = headliner.trim();
      const allArtistsInGroup = [form.artist.trim(), ...targets.map((t) => t.artist)];

      for (const c of targets) {
        const isHeadliner =
          headlinerName.length > 0 && c.artist.toLowerCase() === headlinerName.toLowerCase();
        const supportNote = isHeadliner ? null : `Support act for ${headlinerName}`;
        const openersForRow = isHeadliner
          ? allArtistsInGroup.filter((a) => a && a.toLowerCase() !== c.artist.toLowerCase())
          : null;
        await add.mutateAsync({
          artist: c.artist,
          tour: c.tour,
          openers: openersForRow && openersForRow.length ? openersForRow : null,
          date: form.date,
          venue: c.venue || form.venue,
          city: c.city ?? form.city,
          country: c.country ?? (form.country || null),
          rating,
          genre: form.genre.trim() || null,
          notes: supportNote,
          ticketPrice: null,
          songsSeen: c.songs.length || null,
          setlist: c.songs.length ? c.songs : null,
          artistImageUrl: imageMap.get(c.artist) ?? null,
          openerSetlists: null,
        });
        ok += 1;
      }

      // If user picked a co-performer as the headliner, the main form's artist
      // is actually a support act - reflect that in the main form before submit.
      if (headlinerName && headlinerName.toLowerCase() !== form.artist.trim().toLowerCase()) {
        setForm((f) => ({
          ...f,
          notes: f.notes?.trim() ? f.notes : `Support act for ${headlinerName}`,
        }));
        setOpeners(null);
      }

      toast.success(`Logged ${ok} additional ${ok === 1 ? "show" : "shows"}`);
      setCoPerformers(null);
      setSelectedCo(new Set());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't log all performers");
    } finally {
      setLoggingCo(false);
    }
  }

  const pending = add.isPending || update.isPending;

  if (editLoading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10 md:py-14">
        <div className="animate-pulse space-y-6">
          <div className="h-12 w-64 rounded-xl bg-surface-2" />
          <div className="space-y-4 rounded-3xl border border-hairline bg-card p-6 md:p-8">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-surface-2" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (editNotFound) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-extrabold">Show not found</h1>
        <p className="mt-3 text-muted-foreground">
          This show either doesn't exist or belongs to someone else.
        </p>
        <button
          type="button"
          onClick={() => nav({ to: "/shows" })}
          className={ctaClass({}, "mt-6")}
        >
          Back to your shows
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10 md:py-14">
      <PageTitle
        className="mb-8"
        eyebrow={isEdit ? "Edit entry" : "New entry"}
        title={<>{isEdit ? "Edit" : "Log a"} show.</>}
        description={
          isEdit
            ? "Update the details of this gig."
            : "Capture the basics. It stays in your archive forever."
        }
      />

      <form
        onSubmit={onSubmit}
        className="space-y-6 rounded-3xl border border-hairline bg-card p-6 md:p-8"
      >
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Status
          </label>
          <div className="inline-flex rounded-full border border-hairline bg-surface p-1 text-xs font-semibold">
            {(["attended", "upcoming", "wishlist"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setDirty(true);
                  setStatus(s);
                }}
                className={cn(
                  "rounded-full px-4 py-1.5 capitalize transition-colors",
                  status === s
                    ? "bg-brand text-brand-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s === "attended" ? "Attended" : s === "upcoming" ? "Upcoming" : "Wishlist"}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {status === "attended"
              ? "A show you've been to. Counts in stats."
              : status === "upcoming"
                ? "A show you've got tickets for. It moves to your attended shows the day after it happens."
                : "A show you'd like to see. Not counted in stats."}
          </p>
        </div>

        <Field icon={Music} label="Artist / Headliner">
          <ArtistAutocomplete
            value={form.artist}
            onChange={onArtistTyped}
            onPick={(a) => void confirmArtist(a)}
            onBlur={() => void onArtistBlur()}
            inputClassName={inputCls}
          />
          {(confirmedArtist || artistImageUrl) && form.artist.trim() && (
            <div className="mt-3 flex items-center gap-3 rounded-2xl border border-hairline bg-surface p-3">
              {artistImageUrl ? (
                <img
                  src={artistImageUrl}
                  alt=""
                  className="h-12 w-12 flex-shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="h-12 w-12 flex-shrink-0 animate-pulse rounded-full bg-surface-2" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{form.artist}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {form.genre || (artistLoading ? "Looking up genre…" : "No genre on Spotify")}
                </p>
              </div>
            </div>
          )}
        </Field>

        <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
          <Field icon={Calendar} label="Date">
            <input
              required
              type="date"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
              className={inputCls}
            />
          </Field>
          <button
            type="button"
            onClick={onAutoFill}
            disabled={looking}
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-xl border border-brand/40 bg-brand/10 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand/20 disabled:opacity-60"
          >
            <ListMusic className="h-4 w-4" />
            {looking ? "Searching setlist.fm…" : "Fetch setlist"}
          </button>
        </div>

        <Field icon={Ticket} label="Tour (optional)">
          <input
            value={form.tour}
            onChange={(e) => set("tour", e.target.value)}
            className={inputCls}
            placeholder="e.g. Ten Days Tour"
          />
        </Field>

        {(openers?.length || songsSeen || setlist?.length || openerSetlists?.length) && (
          <div className="rounded-2xl border border-hairline bg-surface p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
              From setlist.fm
            </p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {openers?.map((o) => (
                <span key={o} className="rounded-full border border-hairline px-3 py-1 text-xs">
                  opener · {o}
                </span>
              ))}
              {songsSeen ? (
                <span className="rounded-full border border-hairline px-3 py-1 text-xs">
                  {songsSeen} songs played
                </span>
              ) : null}
            </div>
            {setlist?.length ? (
              <ol className="mt-4 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {setlist.map((s, i) => (
                  <li key={`${s}-${i}`} className="flex items-center gap-2 text-xs">
                    <span className="w-6 font-mono text-muted-foreground">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate">{s}</span>
                  </li>
                ))}
              </ol>
            ) : null}
            {openerSetlists?.length ? (
              <div className="mt-5 space-y-3">
                {openerSetlists.map((o) => (
                  <details
                    key={`${o.artist}-${o.songs.length}`}
                    className="rounded-xl border border-hairline bg-card/40 p-3"
                  >
                    <summary className="cursor-pointer text-xs font-semibold">
                      {o.artist} · {o.songs.length} songs
                    </summary>
                    <ol className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                      {o.songs.map((s, i) => (
                        <li
                          key={`${o.artist}-${i}`}
                          className="flex gap-2 text-xs text-muted-foreground"
                        >
                          <span className="w-5 font-mono">{String(i + 1).padStart(2, "0")}</span>
                          <span className="truncate">{s}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {coPerformers && coPerformers.length > 0 && (
          <div className="rounded-2xl border border-brand/40 bg-brand/5 p-4">
            <div className="mb-3 flex items-start gap-3">
              <Users className="mt-0.5 h-5 w-5 text-brand" />
              <div className="flex-1">
                <p className="text-sm font-bold">
                  {coPerformers.length} other {coPerformers.length === 1 ? "artist" : "artists"}{" "}
                  performed at {form.venue} on this date
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Log them as separate shows. Pick which artist headlined and the rest will be
                  marked as support.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoPerformers(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Dismiss
              </button>
            </div>
            <div className="space-y-2">
              {/* Main form artist row - always present, always "logged" via main submit */}
              <div className="flex items-center gap-3 rounded-xl border border-hairline bg-card/60 p-3">
                <span
                  className="inline-flex h-4 w-4 items-center justify-center text-muted-foreground"
                  title="Logged via main form"
                >
                  ✓
                </span>
                <div className="flex-1">
                  <p className="text-sm font-semibold">{form.artist || "(main entry)"}</p>
                  <p className="text-xs text-muted-foreground">From the form above</p>
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                  <input
                    type="radio"
                    name="co-headliner"
                    checked={headliner.toLowerCase() === form.artist.trim().toLowerCase()}
                    onChange={() => setHeadliner(form.artist.trim())}
                    className="h-3.5 w-3.5 accent-brand"
                  />
                  <Crown className="h-3.5 w-3.5" /> Headliner
                </label>
              </div>
              {coPerformers.map((c) => {
                const checked = selectedCo.has(c.artist);
                const isHeadliner = headliner.toLowerCase() === c.artist.toLowerCase();
                return (
                  <div
                    key={`${c.artist}-${c.venue}`}
                    className={`flex items-center gap-3 rounded-xl border bg-card/60 p-3 ${isHeadliner ? "border-brand/60" : "border-hairline"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedCo((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(c.artist);
                          else next.delete(c.artist);
                          return next;
                        });
                      }}
                      className="h-4 w-4 accent-brand"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{c.artist}</p>
                      <p className="text-xs text-muted-foreground">
                        {[c.tour, c.songs.length ? `${c.songs.length} songs` : null]
                          .filter(Boolean)
                          .join(" · ") || "Setlist available"}
                      </p>
                    </div>
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">
                      <input
                        type="radio"
                        name="co-headliner"
                        checked={isHeadliner}
                        onChange={() => setHeadliner(c.artist)}
                        disabled={!checked}
                        className="h-3.5 w-3.5 accent-brand"
                      />
                      <Crown className="h-3.5 w-3.5" /> Headliner
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={onLogSelectedCoPerformers}
                disabled={loggingCo || selectedCo.size === 0}
                className={ctaClass({ size: "sm" })}
              >
                {loggingCo ? "Logging…" : `Log ${selectedCo.size} selected`}
              </button>
            </div>
          </div>
        )}

        {venueConflict && (
          <div className="rounded-2xl border border-pink/40 bg-pink/5 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-pink" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">setlist.fm has this show at a different venue</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  You entered{" "}
                  <span className="font-semibold text-foreground">
                    {[form.venue.trim(), form.city.trim()].filter(Boolean).join(", ")}
                  </span>
                  . setlist.fm lists{" "}
                  <span className="font-semibold text-foreground">
                    {[venueConflict.venue, venueConflict.city, venueConflict.country]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  . If you really were somewhere else, the setlist may be from another show.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        venue: venueConflict.venue,
                        city: venueConflict.city ?? f.city,
                        country: venueConflict.country ?? f.country,
                      }));
                      setVenueConflict(null);
                    }}
                    className={ctaClass({ size: "sm" })}
                  >
                    Use setlist.fm's venue
                  </button>
                  <button
                    type="button"
                    onClick={() => setVenueConflict(null)}
                    className="rounded-full border border-hairline px-4 py-2 text-xs font-semibold hover:bg-surface-2"
                  >
                    Keep mine
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <Field icon={MapPin} label="Venue">
            <input
              required
              value={form.venue}
              onChange={(e) => set("venue", e.target.value)}
              className={inputCls}
              placeholder="e.g. Alexandra Palace"
            />
          </Field>
          <Field icon={MapPin} label="City">
            <input
              required
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
              className={inputCls}
              placeholder="e.g. London"
            />
          </Field>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Field icon={MapPin} label="Country (optional)">
            <input
              value={form.country}
              onChange={(e) => set("country", e.target.value)}
              className={inputCls}
              placeholder="e.g. UK"
            />
          </Field>
          <Field icon={Music} label="Genre (optional)">
            <input
              value={form.genre}
              onChange={(e) => set("genre", e.target.value)}
              className={inputCls}
              placeholder="e.g. Electronic"
            />
          </Field>
        </div>

        <Field icon={Ticket} label="Ticket price (optional)">
          <input
            type="number"
            min={0}
            step="0.01"
            value={form.ticketPrice}
            onChange={(e) => set("ticketPrice", e.target.value)}
            className={inputCls}
            placeholder="0.00"
          />
        </Field>

        <div>
          <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <Star className="h-3.5 w-3.5" /> Rating
          </label>
          <div className="rounded-2xl border border-hairline bg-surface p-5">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-5xl font-extrabold text-brand">
                {rating.toFixed(1)}
              </span>
              <span className="text-xs text-muted-foreground">/ 10</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.1}
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="mt-3 w-full accent-brand"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Notes
          </label>
          <textarea
            rows={4}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            className={inputCls + " resize-none"}
            placeholder="Best moment? Crowd energy? Setlist surprises?"
          />
        </div>

        <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
          <div>
            {isEdit && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={del.isPending}
                className="inline-flex items-center gap-2 rounded-full border border-hairline px-4 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" /> {del.isPending ? "Deleting…" : "Delete"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => nav({ to: "/shows" })}
              className="rounded-full px-5 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button type="submit" disabled={pending} className={ctaClass({ size: "lg" })}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Add to archive"}
            </button>
          </div>
        </div>
      </form>
      {picker && (
        <ArtistPickerModal
          title={picker.title}
          description={picker.description}
          options={picker.options}
          onPick={(a) => {
            picker.resolve(a);
            setPicker(null);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        title={existing ? `Delete "${existing.artist}"?` : "Delete show?"}
        description="This removes the show from your archive. It cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onConfirm={performDelete}
        onOpenChange={setConfirmDelete}
      />
      <ConfirmDialog
        open={!!duplicateWarn}
        title="Looks like a duplicate"
        description={(duplicateWarn?.reason ?? "") + " Add this show anyway?"}
        confirmLabel="Add anyway"
        loading={add.isPending}
        onConfirm={async () => {
          const p = duplicateWarn?.payload;
          setDuplicateWarn(null);
          if (p) await saveConcert(p);
        }}
        onOpenChange={(o) => {
          if (!o) setDuplicateWarn(null);
        }}
      />
    </main>
  );
}

const inputCls =
  "w-full rounded-xl border border-hairline bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-brand";

function Field({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </label>
      {children}
    </div>
  );
}

function ArtistAutocomplete({
  value,
  onChange,
  onPick,
  onBlur,
  inputClassName,
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (a: ArtistSuggestion) => void;
  onBlur: () => void;
  inputClassName: string;
}) {
  const search = useArtistSearch();
  const [suggestions, setSuggestions] = useState<ArtistSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      const seq = ++seqRef.current;
      try {
        const res = await search(q);
        if (seq === seqRef.current) {
          setSuggestions(res);
          setHighlight(-1);
        }
      } catch {
        // ignore
      }
    }, 350);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [value, search]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  function pick(a: ArtistSuggestion) {
    onPick(a);
    setOpen(false);
    setSuggestions([]);
  }

  const showList = open && suggestions.length > 0;

  return (
    <div ref={wrapRef} className="relative">
      <input
        required
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, suggestions.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter" && highlight >= 0) {
            e.preventDefault();
            pick(suggestions[highlight]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={inputClassName}
        placeholder="e.g. Fred again.."
        autoComplete="off"
      />
      {showList && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-hairline bg-card shadow-xl">
          {suggestions.map((s, i) => (
            <li key={`${s.name}-${s.id ?? i}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                onMouseEnter={() => setHighlight(i)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${
                  i === highlight ? "bg-surface-2" : "hover:bg-surface"
                }`}
              >
                {s.image ? (
                  <img
                    src={s.image}
                    alt=""
                    className="h-7 w-7 flex-shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-7 w-7 flex-shrink-0 rounded-full bg-surface-2" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.name}</span>
                  {s.genre && (
                    <span className="block truncate text-xs text-muted-foreground">{s.genre}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ArtistPickerModal({
  title,
  description,
  options,
  onPick,
}: {
  title: string;
  description: string;
  options: ArtistSuggestion[];
  onPick: (a: ArtistSuggestion | null) => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => onPick(null)}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-hairline bg-card p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-lg font-bold">{title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        <ul className="mt-4 max-h-80 space-y-1 overflow-auto">
          {options.map((a) => (
            <li key={`${a.id ?? a.name}`}>
              <button
                type="button"
                onClick={() => onPick(a)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface"
              >
                {a.image ? (
                  <img
                    src={a.image}
                    alt=""
                    className="h-10 w-10 flex-shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-10 w-10 flex-shrink-0 rounded-full bg-surface-2" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{a.name}</p>
                  {typeof a.nbFan === "number" && a.nbFan > 0 && (
                    <p className="text-xs text-muted-foreground">{a.nbFan.toLocaleString()} fans</p>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => onPick(null)}
            className="rounded-full px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
