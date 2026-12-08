// Ratings run 0-10. Colour follows the usual traffic-light reading: red for a
// poor night, through orange and amber, to green for the very best.
// Lightness and chroma come from the theme (--rating-l / --rating-c) so the
// same hue reads well on both the dark and the light palette.

const STOPS: [score: number, hue: number][] = [
  [0, 25],
  [5, 25],
  [6.5, 50],
  [7.5, 75],
  [8.5, 110],
  [9.3, 145],
  [10, 160],
];

export function ratingHue(rating: number): number {
  const r = Math.min(10, Math.max(0, rating));
  for (let i = 1; i < STOPS.length; i++) {
    const [s1, h1] = STOPS[i];
    const [s0, h0] = STOPS[i - 1];
    if (r <= s1) {
      return h0 + ((r - s0) / (s1 - s0)) * (h1 - h0);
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
  return `linear-gradient(135deg, oklch(var(--rating-l) var(--rating-c) ${h.toFixed(0)}), oklch(calc(var(--rating-l) - 0.06) var(--rating-c) ${(h + 20).toFixed(0)}))`;
}

/** The heat scale from `from` to 10 as one gradient, for meters and sliders. */
export function ratingScaleGradient(from = 4, direction = "90deg"): string {
  const stops = STOPS.filter(([s]) => s >= from).map(
    ([s, h]) =>
      `oklch(var(--rating-l) var(--rating-c) ${h}) ${(((s - from) / (10 - from)) * 100).toFixed(1)}%`,
  );
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}
