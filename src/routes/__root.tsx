import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import { AlertTriangle, Check, Info, Loader2, X } from "lucide-react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

import appCss from "../styles.css?url";
import { ctaClass } from "@/components/cta";
import { VoidTicket } from "@/components/ticket";
import { SITE_URL } from "@/lib/site";
import { THEME_BOOT_SCRIPT, useColorScheme } from "@/lib/theme";

function NotFoundComponent() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-16">
      <VoidTicket
        stamp="No entry"
        label="Error 404 · Wrong door"
        title="This page isn't on the lineup."
        body="It doesn't exist, or it has moved to another venue."
        actions={
          <Link to="/" className={ctaClass({}, "rounded-full")}>
            Back to Concertly
          </Link>
        }
      />
    </main>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-16">
      <VoidTicket
        stamp="Postponed"
        label="Technical difficulties"
        title="This page didn't load."
        body="Something went wrong on our end. Try again, or head back home."
        actions={
          <>
            <button
              onClick={() => {
                router.invalidate();
                reset();
              }}
              className={ctaClass({}, "rounded-full")}
            >
              Try again
            </button>
            <a href="/" className={ctaClass({ variant: "surface" }, "rounded-full")}>
              Go home
            </a>
          </>
        }
      />
    </main>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#160b24" },
      { property: "og:site_name", content: "Concertly" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: `${SITE_URL}/og-image.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "Concertly: Track every show. Discover your live music story.",
      },
      { name: "twitter:image", content: `${SITE_URL}/og-image.png` },
      {
        name: "google-site-verification",
        content: "BZDF6P1bPk7ES1hi2jfgtk_MJqYrZ5NVCIBDYc6CjkY",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..700&family=DM+Mono:wght@400;500&family=Geist:wght@400;500;600;700&family=Permanent+Marker&family=Caveat:wght@500;700&display=swap",
      },
    ],
    scripts: [
      // Before first paint, so a light-theme user never sees a dark flash.
      { children: THEME_BOOT_SCRIPT },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "Concertly",
          url: SITE_URL,
          logo: `${SITE_URL}/apple-touch-icon.png`,
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Concertly",
          url: SITE_URL,
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

function ThemedToaster() {
  const { mode } = useColorScheme();
  // mobileOffset keeps toasts above the mobile tab bar
  // Toasts are little ticket stubs: the coloured stub holds the icon, the
  // look lives in styles.css (.toast-ticket).
  return (
    <Toaster
      theme={mode}
      position="bottom-right"
      mobileOffset={{ bottom: 96 }}
      icons={{
        success: <Check strokeWidth={3} />,
        error: <X strokeWidth={3} />,
        warning: <AlertTriangle strokeWidth={2.5} />,
        info: <Info strokeWidth={2.5} />,
        loading: <Loader2 className="animate-spin" strokeWidth={2.5} />,
      }}
      toastOptions={{ unstyled: true, classNames: { toast: "toast-ticket" } }}
    />
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    // Lazy import keeps the supabase client out of SSR module init.
    let unsub: (() => void) | undefined;
    import("@/integrations/supabase/client").then(({ supabase }) => {
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      });
      unsub = () => data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </TooltipProvider>
      <ThemedToaster />
    </QueryClientProvider>
  );
}
