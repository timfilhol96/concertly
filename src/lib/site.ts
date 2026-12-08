// Public origin of the app, used for canonical URLs, Open Graph tags,
// the sitemap and outbound User-Agent strings. Override with VITE_SITE_URL.
export const SITE_URL = (
  (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://concertly-app.vercel.app"
).replace(/\/$/, "");

// Spotify only lets this app connect accounts that are on its approved user
// list, so people email this address to be added.
export const SPOTIFY_ACCESS_EMAIL = "timotheefilhol@gmail.com";
