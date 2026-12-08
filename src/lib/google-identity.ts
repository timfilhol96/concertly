import { SITE_URL } from "@/lib/site";

// Google Identity Services (GIS) sign-in.
//
// Google's own button signs the user in with a popup and hands back an ID
// token, which Supabase accepts via signInWithIdToken. Unlike the redirect
// flow, Google's screen then names this site (concertly-app.vercel.app)
// instead of the Supabase project URL.
//
// Needs VITE_GOOGLE_CLIENT_ID (the same OAuth client configured in the
// Supabase Google provider), with this site listed under that client's
// "Authorized JavaScript origins".

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

// Google only renders its button on origins registered on the OAuth client,
// and refuses everywhere else with "Error 400: origin_mismatch". Vercel
// preview URLs change per branch and Google takes no wildcards, so anywhere
// but these origins sign-in uses Supabase's redirect flow instead.
// VITE_GOOGLE_ORIGINS can add more, comma-separated.
export function googleButtonAllowed(origin: string): boolean {
  const extra = ((import.meta.env.VITE_GOOGLE_ORIGINS as string | undefined) ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  return [SITE_URL, "http://localhost:8080", ...extra].includes(origin);
}

type CredentialResponse = { credential: string };

type GoogleId = {
  initialize: (opts: {
    client_id: string;
    callback: (res: CredentialResponse) => void;
    nonce?: string;
    use_fedcm_for_button?: boolean;
    itp_support?: boolean;
  }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let gisPromise: Promise<GoogleId> | null = null;

export function loadGoogleIdentity(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (gisPromise) return gisPromise;
  gisPromise = new Promise<GoogleId>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => {
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error("Google sign-in failed to load"));
    };
    s.onerror = () => {
      gisPromise = null;
      reject(new Error("Google sign-in failed to load"));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** A random nonce, and its SHA-256 hex digest. Google gets the hash; Supabase gets the raw value. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = btoa(String.fromCharCode(...bytes));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { raw, hashed };
}
