// Ratings run 0-10. Colour heats up with the score: cool blue for a so-so
// night, green and amber for good ones, red and hot pink for the very best.
// Lightness and chroma come from the theme (--rating-l / --rating-c) so the
// same hue reads well on both the dark and the light palette.

const STOPS: [score: number, hue: number][] = [
  [0, 255],
  [5, 235],
  [6.5, 170],
  [7.5, 130],
  [8.5, 75],
  [9.3, 35],
  [10, 350],
];

export function ratingHue(rating: number): number {
  const r = Math.min(10, Math.max(0, rating));
  for (let i = 1; i < STOPS.length; i++) {
    const [s1, h1] = STOPS[i];
    const [s0, h0] = STOPS[i - 1];
    if (r <= s1) {
      // 35 → 350 wraps the hue wheel the short way, through red.
      const to = h1 > h0 + 180 ? h1 - 360 : h1;
      const h = h0 + ((r - s0) / (s1 - s0)) * (to - h0);
      return (h + 360) % 360;
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** The solid colour for a rating. */
export function ratingColor(rating: number): string {
  return `oklch(var(--rating-l) var(--rating-c) ${ratingHue(rating).toFixed(0)})`;
}

/** A short two-tone gradient for a rating chip. */
export function ratingGradient(rating: number): string {
  const h = ratingHue(rating);
  return `linear-gradient(135deg, oklch(var(--rating-l) var(--rating-c) ${h.toFixed(0)}), oklch(calc(var(--rating-l) - 0.06) var(--rating-c) ${((h + 330) % 360).toFixed(0)}))`;
}

/** The heat scale from `from` to 10 as one gradient, for meters and sliders. */
export function ratingScaleGradient(from = 4, direction = "90deg"): string {
  const stops = STOPS.filter(([s]) => s >= from).map(
    ([s, h]) =>
      `oklch(var(--rating-l) var(--rating-c) ${h}) ${(((s - from) / (10 - from)) * 100).toFixed(1)}%`,
  );
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}
