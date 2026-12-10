// Link-preview image for a shared Wrapped (WhatsApp, Instagram, iMessage...):
// a 1200x630 PNG of the ticket card, drawn with satori and rasterised with
// resvg (wasm, so it bundles like any other code). It mirrors components/wrapped-card.tsx in a fixed landscape layout.
// satori only understands flexbox and plain colours, hence the hex
// conversions and the display: flex everywhere.

import satori from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasmUrl from "@resvg/resvg-wasm/index_bg.wasm?inline";

import caveatUrl from "@/assets/og-fonts/Caveat-700.ttf?inline";
import markerUrl from "@/assets/og-fonts/PermanentMarker.ttf?inline";
import { ratingHue } from "@/lib/rating-color";
import { SITE_URL } from "@/lib/site";
import { formatDuration, plural } from "@/lib/utils";
import type { WrappedSharePayload } from "@/lib/wrapped-share-types";
import { getWrappedTheme } from "@/lib/wrapped-themes";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");

let wasmReady: Promise<void> | null = null;
function loadResvg() {
  wasmReady ??= initWasm(fontData(resvgWasmUrl));
  return wasmReady;
}

/** Bytes of an inlined asset (a data: URL). */
function fontData(dataUrl: string): ArrayBuffer {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

let fonts: Array<{ name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }> | null =
  null;
function loadFonts() {
  fonts ??= [
    { name: "Caveat", data: fontData(caveatUrl), weight: 700, style: "normal" },
    { name: "Marker", data: fontData(markerUrl), weight: 400, style: "normal" },
  ];
  return fonts;
}

/** oklch() to #rrggbb, since satori can't paint oklch. */
export function oklchHex(l: number, c: number, h: number): string {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return (
    "#" +
    lin
      .map((v) => {
        const x = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
        return Math.round(Math.min(1, Math.max(0, x)) * 255)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

const INK = oklchHex(0.18, 0.035, 320);
const HOUSE = oklchHex(0.165, 0.04, 305);
const HOUSE_TOP = oklchHex(0.32, 0.11, 305);
const PAPER = "#f6f0e1";
const PHOTO_BG = "#e8e2d4";
const TAPE = "rgba(240, 220, 150, 0.85)";
const GENRE_FILLS = [
  oklchHex(0.8, 0.14, 350),
  oklchHex(0.85, 0.13, 170),
  oklchHex(0.8, 0.12, 290),
  oklchHex(0.86, 0.13, 95),
  oklchHex(0.82, 0.12, 230),
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** Fetches an artist photo as a data URL; null when it is slow, missing or not PNG/JPEG. */
async function photo(url?: string | null): Promise<string | null> {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      headers: { "User-Agent": "ConcertlyBot/1.0 (link previews)" },
    });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(png|jpe?g)$/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 3_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

function clamp(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export async function renderWrappedOg(p: WrappedSharePayload, gradient: string) {
  const theme = getWrappedTheme(p.theme ?? gradient);
  const ticket = oklchHex(0.83, Math.min(Math.max(theme.chroma, 0.02), 0.15), theme.hue);
  const top3 = (p.bestRatedArtists ?? []).slice(0, 3);
  const photos = await Promise.all(top3.map((a) => photo(a.image)));
  const genres = (p.topGenres ?? []).slice(0, 4);
  const home =
    p.topVenues?.[0] ?? (p.topVenue ? { name: p.topVenue, count: p.topVenueCount ?? 0 } : null);
  const longest =
    p.longestShow && p.longestHours != null
      ? { artist: p.longestShow.artist, hours: p.longestHours }
      : null;
  const diff = p.prevYearShows != null ? p.shows - p.prevYearShows : null;

  // Festival days already count as shows: the stub just says how many festivals.
  const festivalCount = p.festivals?.length ?? 0;

  const facts: Array<[string, string, string]> = [];
  if (home)
    facts.push(["Home venue", clamp(home.name, 22), home.count ? plural(home.count, "visit") : ""]);
  if (longest)
    facts.push(["Longest set", clamp(longest.artist, 22), formatDuration(longest.hours)]);
  if (diff != null)
    facts.push([
      `vs ${p.year - 1}`,
      p.prevYearShows === 0 ? "First year!" : `${diff > 0 ? "+" : ""}${plural(diff, "show")}`,
      "",
    ]);

  const svg = await satori(
    <div
      style={{
        width: OG_WIDTH,
        height: OG_HEIGHT,
        display: "flex",
        padding: 36,
        backgroundImage: `radial-gradient(120% 90% at 50% 0%, ${HOUSE_TOP}, ${HOUSE} 65%)`,
        fontFamily: "Caveat",
      }}
    >
      <div
        style={{
          width: OG_WIDTH - 72,
          height: OG_HEIGHT - 72,
          display: "flex",
          borderRadius: 22,
          background: ticket,
          color: INK,
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* Main part */}
        <div
          style={{
            width: OG_WIDTH - 72 - 267,
            display: "flex",
            flexDirection: "column",
            padding: "26px 36px 24px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
            <span>{p.user ? `Admit one · ${clamp(p.user, 24)}` : "Admit one"}</span>
            <span>№ {String(p.shows).padStart(4, "0")}</span>
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Marker",
              fontSize: 78,
              lineHeight: 1,
              marginTop: 6,
              textTransform: "uppercase",
            }}
          >
            My {p.year} on tour
          </div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 6 }}>
            {`${plural(p.shows, "show")} · ${plural(p.artists, "artist")} · ${plural(p.venues, "venue")} · ${formatDuration(p.hours)} live`}
          </div>

          <div
            style={{
              display: "flex",
              borderTop: `3px dashed ${INK}`,
              marginTop: 16,
              paddingTop: 14,
              flex: 1,
            }}
          >
            {top3.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <span style={{ fontSize: 26, opacity: 0.8 }}>Best nights of the year</span>
                <div style={{ display: "flex", gap: 30, marginTop: 10 }}>
                  {top3.map((a, i) => (
                    <div
                      key={a.name}
                      style={{ display: "flex", flexDirection: "column", width: 230 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          position: "relative",
                          width: 160,
                          height: 160,
                          padding: 9,
                          background: PAPER,
                          boxShadow: "0 8px 18px rgba(0,0,0,0.28)",
                          transform: `rotate(${[-3, 2, -1.5][i]}deg)`,
                        }}
                      >
                        {photos[i] ? (
                          <img
                            src={photos[i]!}
                            width={142}
                            height={142}
                            style={{ objectFit: "cover" }}
                          />
                        ) : (
                          <div
                            style={{
                              display: "flex",
                              width: 142,
                              height: 142,
                              alignItems: "center",
                              justifyContent: "center",
                              background: PHOTO_BG,
                              fontFamily: "Marker",
                              fontSize: 48,
                            }}
                          >
                            {initials(a.name)}
                          </div>
                        )}
                        <div
                          style={{
                            position: "absolute",
                            top: -10,
                            left: 50,
                            width: 60,
                            height: 20,
                            background: TAPE,
                          }}
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          fontFamily: "Marker",
                          fontSize: 24,
                          marginTop: 12,
                        }}
                      >
                        <span style={{ opacity: 0.6, marginRight: 8 }}>#{i + 1}</span>
                        <span>{clamp(a.name, 15)}</span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignSelf: "flex-start",
                          marginTop: 4,
                          padding: "0 12px",
                          fontSize: 26,
                          border: `3px solid ${oklchHex(0.72, 0.17, ratingHue(a.rating))}`,
                          borderRadius: 999,
                        }}
                      >
                        {`${a.rating}/10`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
                {facts.map(([label, value, sub]) => (
                  <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                    <span style={{ fontSize: 24, opacity: 0.75 }}>{label}</span>
                    <span style={{ fontSize: 40, lineHeight: 1 }}>
                      {sub ? `${value} · ${sub}` : value}
                    </span>
                  </div>
                ))}
                {genres.length > 0 && (
                  <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
                    {genres.map((g, i) => (
                      <span
                        key={g.name}
                        style={{
                          display: "flex",
                          padding: "0 12px",
                          fontSize: 26,
                          border: `3px solid ${INK}`,
                          background: GENRE_FILLS[i % GENRE_FILLS.length],
                          borderRadius: 10,
                        }}
                      >
                        {`${clamp(g.name, 16)} · ${Math.round(g.pct)}%`}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Perforation */}
        <div
          style={{ display: "flex", width: 0, borderLeft: `3px dashed ${INK}`, margin: "22px 0" }}
        />
        <div
          style={{
            position: "absolute",
            right: 248,
            top: -18,
            width: 36,
            height: 36,
            borderRadius: 18,
            background: HOUSE,
          }}
        />
        <div
          style={{
            position: "absolute",
            right: 248,
            bottom: -18,
            width: 36,
            height: 36,
            borderRadius: 18,
            background: HOUSE,
          }}
        />

        {/* Stub */}
        <div
          style={{
            width: 264,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "30px 18px 28px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span style={{ fontSize: 30 }}>Shows</span>
            <span style={{ fontFamily: "Marker", fontSize: 96, lineHeight: 1 }}>{p.shows}</span>
            {festivalCount > 0 && (
              <span style={{ fontSize: 30, marginTop: 4 }}>
                {plural(festivalCount, "festival")}
              </span>
            )}
          </div>
          <div style={{ display: "flex", height: 120, gap: 3 }}>
            {[2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1].map((w, i) => (
              <div
                key={i}
                style={{ width: w * 2, height: 120, background: i % 2 ? "transparent" : INK }}
              />
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span style={{ fontSize: 28 }}>Get your own at</span>
            <span style={{ fontSize: 26, borderBottom: `3px solid ${INK}` }}>{SITE_HOST}</span>
          </div>
        </div>
      </div>
    </div>,
    { width: OG_WIDTH, height: OG_HEIGHT, fonts: loadFonts() },
  );

  await loadResvg();
  return new Resvg(svg, { fitTo: { mode: "width", value: OG_WIDTH } }).render().asPng();
}
