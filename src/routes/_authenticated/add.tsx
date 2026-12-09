import { createFileRoute, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Calendar,
  Tent,
  ListMusic,
  MapPin,
  Music,
  Plus,
  Search,
  Star,
  Ticket,
  Trash2,
} from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useFriendsAtShow } from "@/lib/friends";
import { toast } from "sonner";
import {
  cleanFestival,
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
  listArtistGigs,
  type ArtistGig,
  type ArtistSuggestion,
  type CoPerformer,
} from "@/lib/setlistfm.functions";
import { AlertTriangle, Crown, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";
import {
  COMMON_CURRENCIES,
  allCurrencies,
  currencyForCountry,
  currencyName,
  mainCurrency,
} from "@/lib/currency";
import { ctaClass } from "@/components/cta";
import { TicketFrame } from "@/components/ticket";
import { PageTitle } from "@/components/page-title";
import { nameKey, samePlace } from "@/lib/music-match";
import { useArtistSearch } from "@/hooks/use-artist-search";
import { ArtistAutocomplete } from "@/components/artist-autocomplete";
import { ratingColor, ratingScaleGradient } from "@/lib/rating-color";
import { addToFestivalDraft, festivalNames, nearbyFestival } from "@/lib/festivals";

type Search = { id?: string; festival?: string; pick?: boolean };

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
    // "Add a set" on a festival page: the new show starts in that festival.
    festival:
      typeof s.festival === "string" && s.festival.trim() ? s.festival.slice(0, 120) : undefined,
    // Opened from Log a festival: after saving, go back there with it ticked.
    pick: s.pick === true || s.pick === "true" ? true : undefined,
  }),
  component: AddShow,
});

function AddShow() {
  const nav = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  // Leaving the form (cancel, back, or after an edit) returns to the page it
  // was opened from, at the same scroll position; opened directly, the diary.
  const leave = () => (canGoBack ? router.history.back() : nav({ to: "/diary", replace: true }));
  const { id, festival: festivalParam, pick } = Route.useSearch();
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
  // At a festival several artists can headline, and nobody is a support act:
  // the artists ticked as headliners (lowercased names).
  const [festHeadliners, setFestHeadliners] = useState<Set<string>>(new Set());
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
  // New shows are logged in three steps: artist, then the gig, then the details.
  const [step, setStep] = useState<"artist" | "gig" | "details">("artist");
  // "Not listed?": the gig wasn't on setlist.fm, so show the full form.
  const [manual, setManual] = useState(false);
  const [form, setForm] = useState({
    artist: "",
    tour: "",
    festival: festivalParam ?? "",
    date: new Date().toISOString().slice(0, 10),
    venue: "",
    city: "",
    country: "",
    genre: "",
    notes: "",
    ticketPrice: "",
    // "" = the currency of the show's country (or your usual one).
    ticketCurrency: "",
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
      festival: existing.festival ?? "",
      date: existing.date,
      venue: existing.venue,
      city: existing.city,
      country: existing.country ?? "",
      genre: existing.genre ?? "",
      notes: existing.notes ?? "",
      ticketPrice: existing.ticketPrice != null ? String(existing.ticketPrice) : "",
      ticketCurrency: existing.ticketCurrency ?? "",
    });
  }, [existing, dirty]);

  // The price's currency: the one picked, else the show's country's, else the
  // one most of your other tickets are in.
  const countryCurrency = currencyForCountry(form.country);
  const priceCurrencyNow =
    form.ticketCurrency || countryCurrency || (concerts?.length ? mainCurrency(concerts) : "USD");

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

  async function onAutoFill(override?: {
    date: string;
    venue: string;
    city: string;
    country: string;
    tour: string;
  }) {
    // A gig picked from the list passes its details directly (the form state
    // isn't updated yet). It also means the artist choice is final: no picker,
    // and no toasts since the summary card shows the result.
    const cur = { ...form, ...override };
    const quiet = !!override;
    if (!cur.artist.trim() || !cur.date) {
      toast.error("Add an artist and date first");
      return;
    }
    setLooking(true);
    try {
      const name = cur.artist.trim();
      const alreadyConfirmed = confirmedArtist?.name === name ? confirmedArtist : null;
      const suggestions =
        alreadyConfirmed || quiet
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
          date: cur.date,
          city: cur.city.trim() || undefined,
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
        if (quiet) return;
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
      const typedVenue = cur.venue.trim();
      const typedCity = cur.city.trim();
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
      if (quiet) {
        // The summary card shows what was found.
      } else if (conflict) {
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
      const venue = r.venue ?? cur.venue;
      if (venue) {
        try {
          const exclude = [r.artist ?? cur.artist, ...r.openers];
          const co = await fetchCoPerformers({
            data: { date: cur.date, venue, excludeArtists: exclude },
          });
          if (co.length > 0) {
            setCoPerformers(co);
            setSelectedCo(new Set(co.map((c) => c.artist)));
            setHeadliner(r.artist ?? cur.artist);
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

  // Step 2: the user picked a night from the artist's setlist.fm history.
  async function onPickGig(g: ArtistGig) {
    const o = {
      date: g.date,
      venue: g.venue ?? "",
      city: g.city ?? "",
      country: g.country ?? "",
      tour: g.tour ?? "",
    };
    setDirty(true);
    setForm((f) => ({ ...f, ...o }));
    setOpeners(null);
    setSongsSeen(null);
    setSetlist(null);
    setOpenerSetlists(null);
    setCoPerformers(null);
    setVenueConflict(null);
    await onAutoFill(o);
    setManual(false);
    setStep("details");
  }

  type SavePayload = Parameters<typeof add.mutateAsync>[0];
  const [duplicateWarn, setDuplicateWarn] = useState<{
    payload: SavePayload;
    reason: string;
  } | null>(null);

  function findDuplicate(p: {
    date: string;
    venue: string;
    artist: string;
    festival: string | null;
  }): string | null {
    if (!concerts || isEdit) return null;
    const a = p.artist.toLowerCase();
    // At a festival, several sets share a day and a venue: only the same
    // artist twice is a duplicate.
    const sameDateVenue = p.festival
      ? undefined
      : concerts.find((c) => c.date === p.date && samePlace(c.venue ?? "", p.venue));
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
        const row = await add.mutateAsync(payload);
        if (pick) {
          addToFestivalDraft(row.id);
          toast.success(`Logged ${row.artist}`);
          leave();
          return;
        }
        toast.success("Added to your diary", {
          description: "Add photos or videos here whenever you like.",
        });
        // Replace the form, so Back from the new ticket skips it.
        nav({ to: "/show/$id", params: { id: row.id }, replace: true });
        return;
      }
      leave();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the show");
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload: SavePayload = {
      artist: form.artist.trim(),
      tour: form.tour.trim() || null,
      festival: cleanFestival(form.festival),
      // Only set at a festival, from the other-artists panel; edits leave
      // it to the festival page.
      headliner:
        !isEdit && cleanFestival(form.festival)
          ? festHeadliners.has(form.artist.trim().toLowerCase())
          : undefined,
      openers,
      date: form.date,
      venue: form.venue.trim(),
      city: form.city.trim(),
      country: form.country.trim() || null,
      rating,
      genre: form.genre.trim() || null,
      notes: form.notes.trim() || null,
      ticketPrice: form.ticketPrice ? Number(form.ticketPrice) : null,
      ticketCurrency: form.ticketPrice ? priceCurrencyNow : null,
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
      festival: payload.festival ?? null,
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
      nav({ to: "/diary", replace: true });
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
      const atFestival = !!cleanFestival(form.festival);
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
          festival: cleanFestival(form.festival),
          headliner: atFestival && festHeadliners.has(c.artist.toLowerCase()),
          openers: atFestival ? null : openersForRow && openersForRow.length ? openersForRow : null,
          date: form.date,
          venue: c.venue || form.venue,
          city: c.city ?? form.city,
          country: c.country ?? (form.country || null),
          rating,
          genre: form.genre.trim() || null,
          notes: atFestival ? null : supportNote,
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
      if (
        !atFestival &&
        headlinerName &&
        headlinerName.toLowerCase() !== form.artist.trim().toLowerCase()
      ) {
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
        <h1 className="font-display text-3xl font-semibold">Show not found</h1>
        <p className="mt-3 text-muted-foreground">
          This show either doesn't exist or belongs to someone else.
        </p>
        <button
          type="button"
          onClick={() => nav({ to: "/diary" })}
          className={ctaClass({}, "mt-6")}
        >
          Back to your shows
        </button>
      </main>
    );
  }

  const dialogs = (
    <>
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
    </>
  );
  const statusBlock = (
    <>
      <div>
        <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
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
    </>
  );
  const artistBlock = (
    <>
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
    </>
  );
  const dateFetchBlock = (
    <>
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
          onClick={() => void onAutoFill()}
          disabled={looking}
          className="inline-flex h-[46px] items-center justify-center gap-2 rounded-xl border border-brand/40 bg-brand/10 px-4 text-sm font-semibold text-brand transition-colors hover:bg-brand/20 disabled:opacity-60"
        >
          <ListMusic className="h-4 w-4" />
          {looking ? "Searching setlist.fm…" : "Fetch setlist"}
        </button>
      </div>
    </>
  );
  const tourBlock = (
    <>
      <Field icon={Ticket} label="Tour (optional)">
        <input
          value={form.tour}
          onChange={(e) => set("tour", e.target.value)}
          className={inputCls}
          placeholder="e.g. Ten Days Tour"
        />
      </Field>
    </>
  );
  const atFestivalNow = !!cleanFestival(form.festival);
  // A festival you already logged at this place within a few days: offer it.
  const festivalHint =
    !form.festival.trim() && concerts
      ? nearbyFestival(concerts, { date: form.date, venue: form.venue, city: form.city }, samePlace)
      : null;
  const festivalBlock = (
    <>
      <Field icon={Tent} label="Festival (optional)">
        <input
          value={form.festival}
          onChange={(e) => set("festival", e.target.value)}
          className={inputCls}
          maxLength={120}
          list="festival-names"
          placeholder="e.g. Primavera Sound"
        />
        <datalist id="festival-names">
          {festivalNames(concerts ?? []).map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        {festivalHint ? (
          <button
            type="button"
            onClick={() => set("festival", festivalHint)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-brand/40 bg-brand/10 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand/20"
          >
            <Plus className="h-3 w-3" /> Part of {festivalHint}?
          </button>
        ) : (
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Sets with the same festival name and year are grouped on your Festivals page.
          </p>
        )}
      </Field>
    </>
  );
  const setlistPanel = (
    <>
      {(openers?.length || songsSeen || setlist?.length || openerSetlists?.length) && (
        <div className="rounded-2xl border border-hairline bg-surface p-4">
          <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            From setlist.fm
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(atFestivalNow ? [] : (openers ?? [])).map((o) => (
              <span key={o} className="rounded-lg border border-hairline px-3 py-1 text-xs">
                opener · {o}
              </span>
            ))}
            {songsSeen ? (
              <span className="rounded-lg border border-hairline px-3 py-1 text-xs">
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
    </>
  );
  function toggleFestHeadliner(name: string) {
    const k = name.toLowerCase();
    setFestHeadliners((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }
  const coPanel = (
    <>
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
                {atFestivalNow
                  ? "Log them too, all under this festival. Tick who headlined, if anyone."
                  : "Log them as separate shows. Pick which artist headlined and the rest will be marked as support."}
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
              {atFestivalNow ? (
                <FestHeadlinerToggle
                  on={festHeadliners.has(form.artist.trim().toLowerCase())}
                  onToggle={() => toggleFestHeadliner(form.artist.trim())}
                />
              ) : (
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
              )}
            </div>
            {coPerformers.map((c) => {
              const checked = selectedCo.has(c.artist);
              const isHeadliner = atFestivalNow
                ? festHeadliners.has(c.artist.toLowerCase())
                : headliner.toLowerCase() === c.artist.toLowerCase();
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
                  {atFestivalNow ? (
                    <FestHeadlinerToggle
                      on={isHeadliner}
                      disabled={!checked}
                      onToggle={() => toggleFestHeadliner(c.artist)}
                    />
                  ) : (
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
                  )}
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
    </>
  );
  const conflictPanel = (
    <>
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
                  className="rounded-lg border border-hairline px-4 py-2 text-xs font-semibold hover:bg-surface-2"
                >
                  Keep mine
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
  const placeBlock = (
    <>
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
    </>
  );
  const priceBlock = (
    <>
      <Field icon={Ticket} label="Ticket price (optional)">
        <div className="flex gap-2">
          <select
            aria-label="Currency"
            value={priceCurrencyNow}
            onChange={(e) => set("ticketCurrency", e.target.value)}
            className={cn(inputCls, "w-[5.5rem] flex-none cursor-pointer px-3 font-mono")}
          >
            {!COMMON_CURRENCIES.includes(priceCurrencyNow) && (
              <option value={priceCurrencyNow}>{priceCurrencyNow}</option>
            )}
            <optgroup label="Common">
              {COMMON_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </optgroup>
            <optgroup label="All currencies">
              {allCurrencies()
                .filter((c) => !COMMON_CURRENCIES.includes(c))
                .map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
            </optgroup>
          </select>
          <input
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            value={form.ticketPrice}
            onChange={(e) => set("ticketPrice", e.target.value)}
            className={cn(inputCls, "min-w-0 flex-1")}
            placeholder="0.00"
            aria-label="Ticket price"
          />
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {currencyName(priceCurrencyNow)}
          {!form.ticketCurrency && countryCurrency
            ? `, the currency of ${form.country.trim()}`
            : ""}
          .
        </p>
      </Field>
    </>
  );
  const ratingBlock = (
    <>
      <div>
        <label className="mb-2 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          <Star className="h-3.5 w-3.5" /> Rating
        </label>
        <div className="rounded-2xl border border-hairline bg-surface p-5">
          <div className="flex items-baseline justify-between">
            <span
              className="font-display text-4xl font-semibold"
              style={{ color: ratingColor(rating) }}
            >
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
            className="rating-range mt-3 w-full"
            style={{ background: ratingScaleGradient(0) }}
          />
        </div>
      </div>
    </>
  );
  const notesBlock = (
    <>
      <div>
        <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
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
    </>
  );

  if (!isEdit) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-10 md:py-14">
        <WizardHeader
          step={step}
          onBack={() =>
            step === "artist" ? leave() : setStep(step === "details" ? "gig" : "artist")
          }
        />
        {step === "artist" && (
          <ArtistStep
            concerts={concerts ?? []}
            initial={form.artist}
            onPick={(a) => {
              void confirmArtist(a);
              setManual(false);
              setStep("gig");
            }}
            onUseTyped={(name) => {
              setDirty(true);
              setConfirmedArtist(null);
              setArtistImageUrl(null);
              setForm((f) => ({ ...f, artist: name, genre: "" }));
              setManual(false);
              setStep("gig");
            }}
          />
        )}
        {step === "gig" && (
          <GigStep
            artist={form.artist}
            image={artistImageUrl}
            genre={form.genre || (artistLoading ? "Looking up genre…" : "")}
            status={status}
            onStatus={(s) => {
              setDirty(true);
              setStatus(s);
            }}
            busy={looking}
            onPick={(g) => void onPickGig(g)}
            onManual={() => {
              setManual(true);
              setStep("details");
            }}
          />
        )}
        {step === "details" && (
          <form onSubmit={onSubmit} className="space-y-8">
            {manual ? (
              <div className="space-y-6">
                <ArtistSummary
                  artist={form.artist}
                  image={artistImageUrl}
                  meta={form.genre || null}
                  onChange={() => setStep("artist")}
                />
                {statusBlock}
                {dateFetchBlock}
                {tourBlock}
                {conflictPanel}
                {placeBlock}
                {setlistPanel}
              </div>
            ) : (
              <GigSummary
                artist={form.artist}
                image={artistImageUrl}
                date={form.date}
                venue={form.venue}
                city={form.city}
                tour={form.tour || null}
                songs={songsSeen}
                openers={atFestivalNow ? null : openers}
                status={status}
                onChange={() => setStep("gig")}
              />
            )}
            {festivalBlock}
            {coPanel}
            {status === "attended" && ratingBlock}
            {notesBlock}
            <FriendsAtGig date={form.date} venue={form.venue} city={form.city} />
            {priceBlock}
            <p className="text-xs text-muted-foreground">
              Photos and videos can be added from the show page once it's saved.
            </p>
            <div className="flex items-center justify-end gap-3 border-t border-hairline pt-6">
              <button
                type="button"
                onClick={() => setStep("gig")}
                className="rounded-lg px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={pending || !form.venue.trim() || !form.city.trim()}
                className={ctaClass({ size: "lg" })}
              >
                {pending ? "Saving…" : "Add to diary"}
              </button>
            </div>
          </form>
        )}
        {dialogs}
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
        {statusBlock}
        {artistBlock}
        {dateFetchBlock}
        {tourBlock}
        {setlistPanel}
        {coPanel}
        {conflictPanel}
        {placeBlock}
        {festivalBlock}
        {priceBlock}
        {ratingBlock}
        {notesBlock}
        <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
          <div>
            {isEdit && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={del.isPending}
                className="inline-flex items-center gap-2 rounded-lg border border-hairline px-4 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" /> {del.isPending ? "Deleting…" : "Delete"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={leave}
              className="rounded-lg px-5 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
            <button type="submit" disabled={pending} className={ctaClass({ size: "lg" })}>
              {pending ? "Saving…" : isEdit ? "Save changes" : "Add to archive"}
            </button>
          </div>
        </div>
      </form>
      {dialogs}
    </main>
  );
}

const inputCls =
  "w-full rounded-xl border border-hairline bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-brand";

/** At a festival: a crown that ticks an artist as one of the headliners. */
function FestHeadlinerToggle({
  on,
  disabled,
  onToggle,
}: {
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={on}
      className={cn(
        "flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition-colors disabled:opacity-40",
        on ? "text-brand" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Crown className="h-3.5 w-3.5" fill={on ? "currentColor" : "none"} /> Headliner
    </button>
  );
}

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
      <label className="mb-2 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </label>
      {children}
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={() => onPick(null)}
    >
      <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <TicketFrame label="Which artist?" meta={`${options.length} found`} bodyClassName="p-5">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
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
                      <p className="text-xs text-muted-foreground">
                        {a.nbFan.toLocaleString()} fans
                      </p>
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
              className="rounded-full px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        </TicketFrame>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Three-step log flow
// ---------------------------------------------------------------------------

type WizardStep = "artist" | "gig" | "details";
type Status = "attended" | "upcoming" | "wishlist";

const STEP_TITLES: Record<WizardStep, string> = {
  artist: "Who did you see?",
  gig: "Which night?",
  details: "Make it yours",
};

function WizardHeader({ step, onBack }: { step: WizardStep; onBack: () => void }) {
  const n = step === "artist" ? 1 : step === "gig" ? 2 : 3;
  return (
    <header className="mb-8">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Step {n} of 3
        </span>
      </div>
      <div className="mt-4 flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn("h-1 flex-1 rounded-full", i <= n ? "bg-brand" : "bg-surface-3")}
          />
        ))}
      </div>
      <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight md:text-4xl">
        {STEP_TITLES[step]}
      </h1>
    </header>
  );
}

function ArtistThumb({
  image,
  name,
  size = 48,
}: {
  image: string | null;
  name: string;
  size?: number;
}) {
  const style = { width: size, height: size };
  return image ? (
    <img src={image} alt="" style={style} className="flex-none rounded-lg object-cover" />
  ) : (
    <span
      aria-hidden="true"
      style={style}
      className="grid flex-none place-items-center rounded-lg bg-surface-3 font-display text-sm font-semibold text-muted-foreground"
    >
      {name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join("") || "?"}
    </span>
  );
}

function ArtistStep({
  concerts,
  initial,
  onPick,
  onUseTyped,
}: {
  concerts: { artist: string }[];
  initial: string;
  onPick: (a: ArtistSuggestion) => void;
  onUseTyped: (name: string) => void;
}) {
  const search = useArtistSearch();
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<ArtistSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const seqRef = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = window.setTimeout(async () => {
      const seq = ++seqRef.current;
      try {
        const res = await search(query);
        if (seq === seqRef.current) setResults(res);
      } catch {
        if (seq === seqRef.current) setResults([]);
      } finally {
        if (seq === seqRef.current) setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [q, search]);

  // How many times the user has already seen each artist.
  const seen = new Map<string, number>();
  for (const c of concerts) seen.set(nameKey(c.artist), (seen.get(nameKey(c.artist)) ?? 0) + 1);

  const typed = q.trim();
  const exact = results.some((r) => r.name.toLowerCase() === typed.toLowerCase());

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) {
              e.preventDefault();
              onPick(results[0]);
            }
          }}
          placeholder="Search an artist"
          aria-label="Artist"
          autoComplete="off"
          className="h-14 w-full rounded-xl border border-hairline bg-surface pl-12 pr-4 text-lg outline-none transition-colors placeholder:text-muted-foreground focus:border-brand"
        />
      </div>

      <ul className="mt-4 divide-y divide-hairline">
        {results.map((a) => {
          const n = seen.get(nameKey(a.name)) ?? 0;
          return (
            <li key={a.id ?? a.name}>
              <button
                type="button"
                onClick={() => onPick(a)}
                className="flex w-full items-center gap-4 rounded-lg px-2 py-3 text-left transition-colors hover:bg-surface-2"
              >
                <ArtistThumb image={a.image} name={a.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-base font-semibold">
                    {a.name}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {[
                      a.genre,
                      typeof a.nbFan === "number" && a.nbFan > 0
                        ? `${compactNumber(a.nbFan)} followers`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Artist"}
                  </span>
                </span>
                {n > 0 && (
                  <span className="flex-none font-mono text-[11px] uppercase tracking-[0.12em] text-brand">
                    Seen {n}×
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {loading && results.length === 0 && (
          <li className="px-2 py-3 text-sm text-muted-foreground">Searching…</li>
        )}
        {typed.length >= 2 && !loading && !exact && (
          <li>
            <button
              type="button"
              onClick={() => onUseTyped(typed)}
              className="flex w-full items-center gap-4 rounded-lg px-2 py-3 text-left text-sm text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
            >
              <span className="grid h-12 w-12 flex-none place-items-center rounded-lg border border-dashed border-hairline">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              Use “{typed}” as typed
            </button>
          </li>
        )}
      </ul>

      <p className="mt-6 text-sm text-muted-foreground">
        Going soon, or just dreaming? You'll choose attended, upcoming or wishlist on the next step.
      </p>
    </div>
  );
}

function compactNumber(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function StatusToggle({ status, onStatus }: { status: Status; onStatus: (s: Status) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Status"
      className="inline-flex rounded-lg border border-hairline p-0.5 text-[13px] font-semibold"
    >
      {(["attended", "upcoming", "wishlist"] as const).map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={status === s}
          onClick={() => onStatus(s)}
          className={cn(
            "rounded-md px-3 py-1.5 capitalize transition-colors",
            status === s
              ? "bg-surface-3 text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

function ArtistSummary({
  artist,
  image,
  meta,
  onChange,
}: {
  artist: string;
  image: string | null;
  meta: string | null;
  onChange?: () => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <ArtistThumb image={image} name={artist} size={56} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xl font-semibold">{artist}</p>
        {meta && <p className="truncate text-[13px] text-muted-foreground">{meta}</p>}
      </div>
      {onChange && (
        <button
          type="button"
          onClick={onChange}
          className="flex-none text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          Change
        </button>
      )}
    </div>
  );
}

function gigParts(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return {
    month: d.toLocaleDateString("en-GB", { month: "short" }).toUpperCase(),
    day: String(d.getDate()).padStart(2, "0"),
    year: String(d.getFullYear()),
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase(),
  };
}

function GigStep({
  artist,
  image,
  genre,
  status,
  onStatus,
  busy,
  onPick,
  onManual,
}: {
  artist: string;
  image: string | null;
  genre: string;
  status: Status;
  onStatus: (s: Status) => void;
  busy: boolean;
  onPick: (g: ArtistGig) => void;
  onManual: () => void;
}) {
  const fetchGigs = useServerFn(listArtistGigs);
  const [year, setYear] = useState("");
  const [cityInput, setCityInput] = useState("");
  const [city, setCity] = useState("");
  const [selected, setSelected] = useState<ArtistGig | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setCity(cityInput.trim()), 400);
    return () => window.clearTimeout(t);
  }, [cityInput]);

  const gigs = useInfiniteQuery({
    queryKey: ["artist-gigs", nameKey(artist), year, city.toLowerCase()],
    queryFn: ({ pageParam }) =>
      fetchGigs({
        data: { artist, page: pageParam, year: year || undefined, city: city || undefined },
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const list = gigs.data?.pages.flatMap((p) => p.gigs) ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 40 }, (_, i) => String(thisYear + 1 - i));

  return (
    <div className="space-y-6">
      <ArtistSummary artist={artist} image={image} meta={genre || null} />

      <div className="flex flex-wrap items-center gap-3">
        <StatusToggle status={status} onStatus={onStatus} />
        <div className="ml-auto flex items-center gap-2">
          <input
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="City"
            aria-label="Filter by city"
            className="h-9 w-32 rounded-lg border border-hairline bg-surface px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-brand"
          />
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            aria-label="Filter by year"
            className="h-9 rounded-lg border border-hairline bg-surface px-2 text-sm outline-none focus:border-brand"
          >
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div role="radiogroup" aria-label="Gigs" className="space-y-2">
        {gigs.isLoading &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[72px] animate-pulse rounded-xl bg-surface-2" />
          ))}
        {gigs.isError && (
          <p className="rounded-xl border border-hairline p-4 text-sm text-muted-foreground">
            Couldn't reach setlist.fm. You can still enter the details yourself.
          </p>
        )}
        {!gigs.isLoading && !gigs.isError && list.length === 0 && (
          <p className="rounded-xl border border-hairline p-4 text-sm text-muted-foreground">
            No gigs on setlist.fm{year ? ` in ${year}` : ""}
            {city ? ` in ${city}` : ""}. Enter the details yourself below.
          </p>
        )}
        {list.map((g) => {
          const p = gigParts(g.date);
          const on = selected?.date === g.date && selected?.venue === g.venue;
          const future = g.date > today;
          return (
            <button
              key={`${g.date}-${g.venue}-${g.city}`}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSelected(g)}
              onDoubleClick={() => onPick(g)}
              className={cn(
                "grid w-full grid-cols-[48px_minmax(0,1fr)] items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors sm:grid-cols-[56px_minmax(0,1fr)_auto]",
                on ? "border-brand bg-surface-2" : "border-hairline hover:bg-surface-2",
              )}
            >
              <span className="text-center leading-none">
                <span className="block font-mono text-[10px] tracking-[0.14em] text-muted-foreground">
                  {p.month}
                </span>
                <span className="mt-1 block font-display text-xl font-semibold">{p.day}</span>
                <span className="mt-1 block font-mono text-[10px] text-muted-foreground">
                  {p.year}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{g.venue ?? "Unknown venue"}</span>
                <span className="block truncate text-[13px] text-muted-foreground">
                  {[g.city, g.country].filter(Boolean).join(", ")}
                  {g.tour ? ` · ${g.tour}` : ""}
                </span>
                <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:hidden">
                  {future ? "Upcoming" : g.songs ? `${g.songs} songs` : "No setlist"}
                </span>
              </span>
              <span className="hidden font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground sm:block">
                {future ? "Upcoming" : g.songs ? `${g.songs} songs` : "No setlist"}
              </span>
            </button>
          );
        })}
        {gigs.hasNextPage && (
          <button
            type="button"
            onClick={() => void gigs.fetchNextPage()}
            disabled={gigs.isFetchingNextPage}
            className="w-full rounded-xl py-3 text-sm font-semibold text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            {gigs.isFetchingNextPage ? "Loading…" : "Older gigs"}
          </button>
        )}
      </div>

      <div className="sticky bottom-20 flex flex-col-reverse items-stretch gap-3 border-t border-hairline bg-background/95 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between md:bottom-0">
        <button
          type="button"
          onClick={onManual}
          className="text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Not listed? Enter the details yourself
        </button>
        <button
          type="button"
          disabled={!selected || busy}
          onClick={() => selected && onPick(selected)}
          className={ctaClass({ size: "lg" }, "w-full sm:w-auto")}
        >
          {busy ? "Getting the setlist…" : "Use this gig"}
        </button>
      </div>
    </div>
  );
}

function GigSummary({
  artist,
  image,
  date,
  venue,
  city,
  tour,
  songs,
  openers,
  status,
  onChange,
}: {
  artist: string;
  image: string | null;
  date: string;
  venue: string;
  city: string;
  tour: string | null;
  songs: number | null;
  openers: string[] | null;
  status: Status;
  onChange: () => void;
}) {
  const d = new Date(`${date}T00:00:00`);
  const label = d
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .toUpperCase()
    .replace(/,/g, "");
  return (
    <div className="flex gap-4 rounded-xl border border-hairline p-4">
      <ArtistThumb image={image} name={artist} size={72} />
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className="mt-1 truncate font-display text-2xl font-semibold">{artist}</p>
        <p className="truncate text-sm text-muted-foreground">
          {[venue, city].filter(Boolean).join(", ")}
          {tour ? ` · ${tour}` : ""}
        </p>
        {openers?.length ? (
          <p className="truncate text-[13px] text-muted-foreground">with {openers.join(", ")}</p>
        ) : null}
        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-brand">
          {songs
            ? `Setlist added · ${songs} songs`
            : status === "attended"
              ? "No setlist on setlist.fm yet"
              : status}
        </p>
      </div>
      <button
        type="button"
        onClick={onChange}
        className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        Change
      </button>
    </div>
  );
}

function FriendsAtGig({ date, venue, city }: { date: string; venue: string; city: string }) {
  const args = date && venue.trim() && city.trim() ? { date, venue, city } : null;
  const { data: friends = [] } = useFriendsAtShow(args);
  return (
    <section>
      <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        Who was with you
      </h2>
      {friends.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {friends.map((f) => (
            <span
              key={f.userId}
              className="inline-flex items-center gap-2 rounded-lg border border-hairline px-3 py-1.5 text-sm"
            >
              <Users className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              {f.displayName}
            </span>
          ))}
          <span className="text-[13px] text-muted-foreground">logged this show too</span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Friends who log the same show appear here and on the show page.
        </p>
      )}
    </section>
  );
}
