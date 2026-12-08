// Public origin of the app, used for canonical URLs, Open Graph tags,
// the sitemap and outbound User-Agent strings. Override with VITE_SITE_URL.
export const SITE_URL = (
  (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://concertly-app.vercel.app"
).replace(/\/$/, "");
