import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Wordmark } from "@/components/logo";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ctaClass } from "@/components/cta";
import { Barcode, Perforation, TicketField } from "@/components/ticket";
import { SITE_URL } from "@/lib/site";
import {
  GOOGLE_CLIENT_ID,
  googleButtonAllowed,
  loadGoogleIdentity,
  makeNonce,
} from "@/lib/google-identity";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string; mode?: "sign-up" } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : undefined,
    // "Get started" opens the sign-up form; everything else opens sign in.
    mode: s.mode === "sign-up" ? "sign-up" : undefined,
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
  const { next, mode: initialMode } = Route.useSearch();
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "forgot-password">(
    initialMode ?? "sign-in",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);

  const goNext = () => {
    if (next) window.location.assign(next);
    else nav({ to: "/diary" });
  };
  // Where Google sign-in and email confirmation links send the user back to.
  // Must be a signed-in page: the landing page ("/") would pick up the session
  // but leave the user looking signed out.
  const returnUrl = () => `${window.location.origin}${next ?? "/diary"}`;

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
    if (!GOOGLE_CLIENT_ID || !showGoogle || !googleButtonAllowed(window.location.origin)) return;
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

  return (
    <main className="grid min-h-screen bg-background text-foreground md:grid-cols-2">
      {/* Left - visual side */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-hairline bg-surface p-12 md:flex">
        <Link to="/" aria-label="Concertly home" className="inline-flex">
            <Wordmark />
          </Link>
        <AllAccessPass />
        <div className="relative z-10">
          <h2 className="font-display text-5xl font-semibold leading-[0.95] text-foreground">
            Track every show.
            <br />
            Discover your live music story.
          </h2>
          <p className="mt-4 max-w-md text-sm text-muted-foreground">
            The stats.fm for concerts. Rich personal analytics, year-in-review
            wraps and shareable cards for every gig you've ever attended.
          </p>
        </div>
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-brand/10 blur-3xl" />
      </aside>

      {/* Right - form */}
      <section className="flex flex-col justify-center px-6 py-12 md:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" aria-label="Concertly home" className="mb-10 inline-block  md:hidden">
            <Wordmark />
          </Link>
          <p className="ticket-label mb-3 text-brand">
            {mode === "sign-in"
              ? "Members entrance"
              : mode === "sign-up"
                ? "Box office · New member"
                : "Lost ticket desk"}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">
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
                // Google's button is an iframe with a light page inside. On our
                // dark page (color-scheme: dark) browsers paint a mismatched
                // iframe on an opaque white backdrop, the white box around the
                // button. A light color-scheme here keeps it transparent.
                <div
                  ref={googleButtonRef}
                  style={{ colorScheme: "light" }}
                  className={googleButtonReady ? "mt-8 flex w-full justify-center" : "hidden"}
                />
              )}
              {!googleButtonReady && (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={loading}
                  className="mt-8 flex w-full items-center justify-center gap-3 rounded-lg border border-hairline bg-surface px-4 py-3 text-sm font-semibold transition-colors hover:bg-surface-2 disabled:opacity-60"
                >
                  <GoogleIcon /> Continue with Google
                </button>
              )}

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
              className={ctaClass({ size: "lg" }, "mt-2 w-full")}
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

// The sign-in page's picture: an all-access pass, with a pink "coming up"
// ticket tucked behind it, like the landing page's hero.
function AllAccessPass() {
  return (
    <div className="relative z-10 mx-auto my-12 w-full max-w-sm" aria-hidden="true">
      <div
        className="ticket-notched absolute inset-x-6 -top-8 rotate-[5deg] rounded-2xl bg-pink/90 px-6 py-5 text-brand-foreground"
        style={{ "--notch-at": "70%" } as React.CSSProperties}
      >
        <p className="ticket-label">Coming up · Admit one</p>
        <p className="mt-2 font-display text-2xl font-bold">Your next show</p>
        <p className="h-14" />
      </div>
      <div
        className="ticket-notched ticket-stock relative -rotate-2 overflow-hidden rounded-2xl shadow-[0_40px_80px_-30px_oklch(0_0_0/80%)]"
        style={{ "--notch-at": "calc(100% - 4.5rem)" } as React.CSSProperties}
      >
        <div className="px-6 pb-5 pt-6">
          <div className="flex justify-between">
            <span className="ticket-label">Admit one · Members</span>
            <span className="ticket-label">№ 0001</span>
          </div>
          <p className="mt-5 font-display text-5xl font-bold uppercase leading-[0.9] tracking-tight">
            All access
          </p>
          <p className="mt-2 text-sm font-medium">Your diary · your stats · your Wrapped</p>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t-2 border-current/80 pt-3">
            <TicketField label="Shows">
              <span className="font-display text-2xl font-bold">∞</span>
            </TicketField>
            <TicketField label="Row">
              <span className="font-display text-2xl font-bold">Front</span>
            </TicketField>
            <TicketField label="Gate">
              <span className="font-display text-2xl font-bold">A</span>
            </TicketField>
          </div>
        </div>
        <Perforation className="mx-5" />
        <div className="flex items-center gap-4 px-6 py-4">
          <Barcode className="h-9 flex-1" />
          <span className="font-mono text-[11px] font-bold">concertly.app</span>
        </div>
      </div>
    </div>
  );
}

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
