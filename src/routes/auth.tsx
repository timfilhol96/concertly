import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ctaClass } from "@/components/cta";
import { SITE_URL } from "@/lib/site";
import { GOOGLE_CLIENT_ID, loadGoogleIdentity, makeNonce } from "@/lib/google-identity";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in · Concertly" },
      { name: "description", content: "Sign in to Concertly to log every show and unlock your live music stats." },
      { property: "og:title", content: "Sign in · Concertly" },
      { property: "og:description", content: "Sign in to Concertly to log every show and unlock your live music stats." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/auth` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/auth` }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const { next } = Route.useSearch();
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "forgot-password">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);

  const goNext = () => {
    if (next) window.location.assign(next);
    else nav({ to: "/dashboard" });
  };
  // Where Google sign-in and email confirmation links send the user back to.
  // Must be a signed-in page: the landing page ("/") would pick up the session
  // but leave the user looking signed out.
  const returnUrl = () => `${window.location.origin}${next ?? "/dashboard"}`;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) goNext();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "forgot-password") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/profile`,
        });
        if (error) throw error;
        toast.success("Reset link sent 📩", { description: "Check your email inbox for instructions." });
        setMode("sign-in");
      } else if (mode === "sign-up") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: returnUrl(),
            data: { display_name: displayName || email.split("@")[0] },
          },
        });
        if (error) throw error;
        toast.success("Welcome to Concertly 🎟️", { description: "Your account is ready." });
        goNext();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        goNext();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  // Google's own button (popup + ID token) when a client ID is configured;
  // otherwise fall back to Supabase's redirect flow.
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const showGoogle = mode !== "forgot-password";

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !showGoogle) return;
    let cancelled = false;
    (async () => {
      try {
        const [gid, nonce] = await Promise.all([loadGoogleIdentity(), makeNonce()]);
        const el = googleButtonRef.current;
        if (cancelled || !el) return;
        gid.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: nonce.hashed,
          use_fedcm_for_button: true,
          itp_support: true,
          callback: async ({ credential }) => {
            setLoading(true);
            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: credential,
              nonce: nonce.raw,
            });
            if (error) {
              toast.error("Google sign-in failed");
              setLoading(false);
              return;
            }
            goNext();
          },
        });
        el.innerHTML = "";
        gid.renderButton(el, {
          type: "standard",
          theme: "filled_black",
          size: "large",
          shape: "pill",
          text: "continue_with",
          logo_alignment: "center",
          width: Math.min(400, Math.max(200, el.clientWidth || 320)),
        });
        setGoogleButtonReady(true);
      } catch {
        // Script blocked or failed: the redirect button stays visible.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGoogle]);

  async function signInWithGoogle() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: returnUrl() },
    });
    if (error) {
      toast.error("Google sign-in failed");
      setLoading(false);
    }
    // On success the browser redirects to Google; Supabase restores the
    // session from the URL when it lands back on returnUrl().
  }

  async function signInWithSpotify() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "spotify",
      options: {
        redirectTo: returnUrl(),
        // Same scopes as "Connect Spotify", so playlists work straight away.
        scopes: "user-read-email playlist-modify-private playlist-modify-public",
      },
    });
    if (error) {
      toast.error("Spotify sign-in failed");
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-background text-foreground md:grid-cols-2">
      {/* Left - visual side */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand via-pink to-teal p-12 md:flex">
        <Link to="/" className="font-display text-3xl font-extrabold tracking-tighter text-brand-foreground">
          CONCERTLY
        </Link>
        <div className="relative z-10">
          <h2 className="font-display text-5xl font-black leading-[0.95] text-brand-foreground">
            Track every show.
            <br />
            Discover your live music story.
          </h2>
          <p className="mt-4 max-w-md text-sm text-brand-foreground/80">
            The stats.fm for concerts. Rich personal analytics, year-in-review
            wraps and shareable cards for every gig you've ever attended.
          </p>
        </div>
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-white/20 blur-3xl" />
        <div className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
      </aside>

      {/* Right - form */}
      <section className="flex flex-col justify-center px-6 py-12 md:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-10 inline-block font-display text-2xl font-extrabold tracking-tighter text-brand md:hidden">
            CONCERTLY
          </Link>
          <h1 className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
            {mode === "sign-in" ? "Welcome back." : mode === "sign-up" ? "Start your archive." : "Reset password."}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "sign-in"
              ? "Sign in to pick up where you left off."
              : mode === "sign-up"
                ? "Create an account and log your first show in seconds."
                : "Enter your account email to receive a reset link."}
          </p>

          {mode !== "forgot-password" && (
            <>
              {GOOGLE_CLIENT_ID && (
                <div
                  ref={googleButtonRef}
                  className={googleButtonReady ? "mt-8 flex w-full justify-center" : "hidden"}
                />
              )}
              {!googleButtonReady && (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={loading}
                  className="mt-8 flex w-full items-center justify-center gap-3 rounded-full border border-hairline bg-surface px-4 py-3 text-sm font-semibold transition-colors hover:bg-surface-2 disabled:opacity-60"
                >
                  <GoogleIcon /> Continue with Google
                </button>
              )}
              <button
                type="button"
                onClick={signInWithSpotify}
                disabled={loading}
                className="mt-3 flex w-full items-center justify-center gap-3 rounded-full bg-spotify px-4 py-3 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <SpotifyIcon /> Continue with Spotify
              </button>

              <div className="my-6 flex items-center gap-3 eyebrow text-muted-foreground">
                <span className="h-px flex-1 bg-hairline" /> or email <span className="h-px flex-1 bg-hairline" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className={mode === "forgot-password" ? "mt-8 space-y-3" : "space-y-3"}>
            {mode === "sign-up" && (
              <input
                type="text"
                required
                autoComplete="name"
                aria-label="Display name"
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={inputCls}
              />
            )}
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email address"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
            />
            {mode !== "forgot-password" && (
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                aria-label="Password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
              />
            )}
            {mode === "sign-in" && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setMode("forgot-password")}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Forgot password?
                </button>
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className={ctaClass({}, "mt-2 w-full py-3")}
            >
              {loading ? "Just a sec…" : mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : "Send reset link"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "sign-in" ? "New to Concertly?" : mode === "sign-up" ? "Already have an account?" : "Remember your password?"}{" "}
            <button
              type="button"
              onClick={() => setMode(mode === "sign-up" ? "sign-in" : mode === "forgot-password" ? "sign-in" : "sign-up")}
              className="font-semibold text-brand hover:underline"
            >
              {mode === "sign-up" ? "Sign in" : mode === "forgot-password" ? "Back to sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}

const inputCls =
  "w-full rounded-xl border border-hairline bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-brand";

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-1.9 1.3-4.4 2.1-7.2 2.1-5.2 0-9.6-3.3-11.2-8l-6.5 5C9.6 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.5l6.2 5.2C41 35.1 44 30 44 24c0-1.3-.1-2.3-.4-3.5z"/>
    </svg>
  );
}

function SpotifyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.52 17.34c-.24.36-.66.48-1.02.24-2.82-1.74-6.36-2.1-10.56-1.14-.42.12-.78-.18-.9-.54-.12-.42.18-.78.54-.9 4.56-1.02 8.52-.6 11.64 1.32.42.18.48.66.3 1.02zm1.44-3.3c-.3.42-.84.6-1.26.3-3.24-1.98-8.16-2.58-11.94-1.38-.48.12-1.02-.12-1.14-.6-.12-.48.12-1.02.6-1.14C9.6 9.9 15 10.56 18.72 12.84c.36.18.54.78.24 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.3c-.6.18-1.2-.18-1.38-.72-.18-.6.18-1.2.72-1.38 4.26-1.26 11.28-1.02 15.72 1.62.54.3.72 1.02.42 1.56-.3.42-1.02.6-1.56.3z" />
    </svg>
  );
}
