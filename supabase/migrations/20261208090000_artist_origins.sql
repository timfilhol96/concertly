-- Where each artist comes from (ISO 3166-1 alpha-2 country code), looked up
-- on MusicBrainz by name and shared by everyone, so each artist is looked up
-- once. country_code is null when MusicBrainz has no country for the artist.
-- Written only by the server (service role); signed-in users can read it.
CREATE TABLE IF NOT EXISTS public.artist_origins (
  artist_key text PRIMARY KEY,
  artist_name text NOT NULL,
  country_code text CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  mbid text,
  looked_up_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.artist_origins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Signed-in users can read artist origins" ON public.artist_origins;
CREATE POLICY "Signed-in users can read artist origins"
  ON public.artist_origins FOR SELECT
  TO authenticated
  USING (true);

GRANT SELECT ON public.artist_origins TO authenticated;
