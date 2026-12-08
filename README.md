# Concertly

A progressive web app for logging the live shows you've been to, and seeing what your concert history actually looks like once it's all in one place.

**Live app:** [concertly-app.vercel.app](https://concertly-app.vercel.app/)

## What it does

**Fast logging.** Add a show with artist, venue, city, date and rating. Setlists and opening acts are pulled in automatically from setlist.fm where a match exists, so most entries take a few seconds.

**Stats and insights.** Top artists, most-visited venues, distance travelled, spend, attendance heatmaps and rating distributions across your whole history.

**Year in review.** A shareable card summarising your year of gigs, with several visual themes to pick from.

**Friends.** Follow other users, compare counts on a leaderboard, and browse each other's show histories.

**Your data stays yours.** Full export to JSON and CSV, any time, no strings.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | [TanStack Start](https://tanstack.com/start) (React 19, TanStack Router, Nitro) |
| Build | Vite 7, TypeScript |
| Styling | Tailwind CSS v4, shadcn/ui, Radix primitives |
| Data fetching | TanStack Query |
| Forms | React Hook Form + Zod |
| Charts | Recharts |
| Backend | Supabase (Postgres, Auth, RLS) |
| External APIs | setlist.fm, Spotify |
| Package manager | npm |

## Getting started

```bash
git clone https://github.com/timfilhol96/concertly.git
cd concertly
npm install
npm run dev
```

The dev server runs on `http://localhost:8080`.

### Environment variables

Copy `.env.example` to `.env` and fill it in. It lists every variable the app reads.

Only `VITE_`-prefixed values reach the browser (Vite inlines them into the client bundle), so keep secrets such as the service role key, setlist.fm key and Spotify secret in the unprefixed server variables.

### Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |

## Project structure

```
src/
├── routes/
│   ├── _authenticated/     Signed-in routes (dashboard, shows, add, insights,
│   │                       wrapped, friends, profile)
│   ├── api/                Server routes, e.g. the Spotify OAuth callback
│   ├── auth.tsx            Sign in and sign up
│   └── index.tsx           Landing page
├── components/
│   └── ui/                 shadcn/ui components
├── lib/
│   ├── concerts.ts         Concert CRUD and aggregation
│   ├── setlistfm.*.ts      setlist.fm lookup
│   ├── spotify.*.ts        Spotify OAuth and playlist creation
│   ├── wrapped-*.ts        Year in review generation, themes, sharing
│   ├── friends.ts          Friendships and leaderboard
│   ├── badges.ts           Achievement logic
│   └── csv.ts              Data export
├── integrations/supabase/  Client and generated types
└── hooks/

supabase/
├── migrations/             Schema history
└── config.toml
```

Files ending in `.functions.ts` are TanStack Start server functions. They run on the server so that API keys never reach the browser.

## Data model

Five tables in Postgres, all protected by row level security:

- **`concerts`**: one row per show: artist, tour, openers, date, venue, city, country, rating, genre, notes, ticket price, songs seen
- **`profiles`**: display name, avatar, public profile settings
- **`friendships`**: follow relationships between users
- **`spotify_tokens`**: OAuth tokens, server-access only
- **`wrapped_shares`**: published year in review cards

## Integrations

**setlist.fm** supplies setlists and opening acts. Lookups run server-side against the artist, venue and date on a logged show.

**Spotify** turns a setlist into a playlist. Note that Spotify's extended quota mode is no longer open to individual developers: since 9 March 2026 it requires a registered organisation with 250,000+ monthly active users. Apps approved before that date keep their access. In practice this means a fresh Spotify app is capped at five users, so anyone self-hosting will want to register their own Spotify app and add their account to it.


## Deployment

The app is deployed on [Vercel](https://vercel.com) with [Supabase](https://supabase.com) for the database, auth and storage.

TanStack Start builds through Nitro, which detects Vercel at build time and emits the Vercel Build Output, so no extra config is needed: import the repo in Vercel and set the variables from `.env.example`. Locally, `npm run build` produces a Node server in `.output/` (`node .output/server/index.mjs`). Set `NITRO_PRESET` to target another host.

Supabase Auth settings to match the deployment:

- **Site URL** and **Redirect URLs**: the production URL, plus `http://localhost:8080/**` for development.
- **Google provider**: enabled with your own Google OAuth client, whose authorized redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`. Set `VITE_GOOGLE_CLIENT_ID` to the same client ID and add the site (and `http://localhost:8080`) to the client's authorized JavaScript origins: sign-in then uses Google's own button, so Google's screen shows the site's address rather than the Supabase URL.
- **Spotify provider** (for "Continue with Spotify"): enabled with the same Spotify app as `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`, and `https://<project-ref>.supabase.co/auth/v1/callback` added to that app's Redirect URIs in the Spotify dashboard. Using the same app matters: the login's tokens are stored as the user's Spotify connection, and the server refreshes them with that app's credentials. While the Spotify app is in development mode, only accounts added under its User Management can sign in.
- **OAuth server** (for the `/mcp` endpoint that lets AI assistants connect): authorization path `/oauth/consent`.

## Roadmap

- Upcoming and wishlist shows
- Achievements and badges
- Spend analytics
- "On this day" dashboard card
- Duplicate detection when adding a show
- Tour notifications for followed artists, filtered by city

## Contributing

It's a personal project, but issues and pull requests are welcome. For anything substantial, open an issue first so we can talk it through.

## License

MIT
