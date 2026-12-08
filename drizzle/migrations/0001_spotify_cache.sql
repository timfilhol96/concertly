-- Server-side caches for Spotify Web API results, so the same artist, search
-- or song match is not fetched again for every user and every lookup.
-- Only the service-role client reads or writes these tables (like
-- spotify_tokens): RLS on, no policies, no grants to client roles.

-- One row per Spotify artist. complete = the row came from GET /artists/{id},
-- or from a search hit that already had both an image and a genre; an
-- incomplete row still needs the full artist fetch for its image/genre.
CREATE TABLE IF NOT EXISTS public.spotify_artists (
  spotify_id text PRIMARY KEY,
  name text NOT NULL,
  name_key text NOT NULL,
  image_url text,
  genre text,
  followers integer,
  complete boolean NOT NULL DEFAULT false,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS spotify_artists_name_key_idx ON public.spotify_artists (name_key);

-- Artist search results keyed by the normalized query text.
CREATE TABLE IF NOT EXISTS public.spotify_artist_searches (
  query_key text PRIMARY KEY,
  artist_ids text[] NOT NULL DEFAULT '{}',
  fetched_at timestamptz NOT NULL DEFAULT now()
);

-- Candidate Spotify tracks for one setlist song by one artist.
CREATE TABLE IF NOT EXISTS public.spotify_track_matches (
  artist_key text NOT NULL,
  song_key text NOT NULL,
  candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (artist_key, song_key)
);

ALTER TABLE public.spotify_artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spotify_artist_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spotify_track_matches ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.spotify_artists FROM anon, authenticated;
REVOKE ALL ON public.spotify_artist_searches FROM anon, authenticated;
REVOKE ALL ON public.spotify_track_matches FROM anon, authenticated;
