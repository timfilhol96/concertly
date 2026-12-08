import { SPOTIFY_ACCESS_EMAIL } from "@/lib/site";

// Spotify caps apps like this one to an approved list of accounts, so
// connecting (and saving playlists) only works once you're on it.
export function SpotifyAccessNote({ className }: { className?: string }) {
  return (
    <p className={`text-xs text-muted-foreground ${className ?? ""}`}>
      Spotify only lets Concertly connect accounts on its approved list. To be added, email{" "}
      <a
        href={`mailto:${SPOTIFY_ACCESS_EMAIL}?subject=${encodeURIComponent("Concertly Spotify access")}`}
        className="font-semibold text-foreground underline underline-offset-2"
      >
        {SPOTIFY_ACCESS_EMAIL}
      </a>{" "}
      with the email address of your Spotify account.
    </p>
  );
}
