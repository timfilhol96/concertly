import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  BarChart3,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Moon,
  MoreHorizontal,
  Plus,
  Sparkles,
  Sun,
  SunMoon,
  User,
  Users,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAvatarUrl, useProfile } from "@/lib/concerts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ctaClass } from "@/components/cta";
import { useColorScheme, type ColorScheme } from "@/lib/theme";

const NEXT_SCHEME: Record<ColorScheme, ColorScheme> = {
  dark: "light",
  light: "system",
  system: "dark",
};

// Cycles dark → light → system, the same control Spinsight has.
function SchemeToggle() {
  const { scheme, setScheme } = useColorScheme();
  const Icon = scheme === "light" ? Sun : scheme === "dark" ? Moon : SunMoon;
  return (
    <button
      type="button"
      onClick={() => setScheme(NEXT_SCHEME[scheme])}
      aria-label={`Colour scheme: ${scheme}. Switch to ${NEXT_SCHEME[scheme]}.`}
      title={`Theme: ${scheme}`}
      className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

const NAV = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/shows", label: "My Shows" },
  { to: "/insights", label: "Insights" },
  { to: "/friends", label: "Friends" },
  { to: "/wrapped", label: "Wrapped" },
] as const;

// Mobile bottom bar: the most-used pages get a tab, the rest live under "More".
const MOBILE_TABS = [
  { to: "/dashboard", label: "Home", icon: LayoutDashboard },
  { to: "/shows", label: "Shows", icon: ListMusic },
] as const;
const MOBILE_TABS_RIGHT = [{ to: "/insights", label: "Insights", icon: BarChart3 }] as const;
const MOBILE_MORE = [
  { to: "/friends", label: "Friends", icon: Users },
  { to: "/wrapped", label: "Wrapped", icon: Sparkles },
  { to: "/profile", label: "Profile", icon: User },
] as const;

export function AppNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useProfile();
  const avatarUrl = useAvatarUrl(profile?.avatarPath);
  const nav = useNavigate();
  const qc = useQueryClient();

  const initials = (profile?.displayName ?? "U")
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    nav({ to: "/auth", replace: true });
  }

  return (
    <nav className="sticky top-0 z-50 border-b border-hairline bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-8">
          <Link to="/dashboard" className="font-display text-2xl font-extrabold tracking-tighter text-brand">
            CONCERTLY
          </Link>
          <div className="hidden items-center gap-6 md:flex">
            {NAV.map((n) => {
              const active = pathname.startsWith(n.to);
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={
                    "text-sm font-medium transition-colors " +
                    (active
                      ? "text-foreground underline decoration-brand decoration-2 underline-offset-8"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {n.label}
                </Link>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SchemeToggle />
          <Link
            to="/add"
            className={ctaClass({}, "hidden md:inline-flex")}
          >
            <Plus className="h-4 w-4" />
            Log Show
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-hairline bg-surface-2 text-xs font-bold outline-none transition-colors hover:border-brand focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Account menu"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                initials
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-56 rounded-2xl p-0">
              <DropdownMenuLabel className="border-b border-hairline px-4 py-3 font-normal">
                <p className="truncate text-sm font-semibold">{profile?.displayName}</p>
                <p className="truncate text-xs text-muted-foreground">{profile?.email}</p>
              </DropdownMenuLabel>
              <div className="p-1.5">
                <DropdownMenuItem asChild className="rounded-xl px-3 py-2.5">
                  <Link to="/profile">
                    <User className="h-3.5 w-3.5" /> View profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut} className="rounded-xl px-3 py-2.5">
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </DropdownMenuItem>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </nav>
  );
}

export function MobileTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const moreActive = MOBILE_MORE.some((n) => pathname.startsWith(n.to));

  const tab = (n: { to: string; label: string; icon: typeof User }) => {
    const active = pathname.startsWith(n.to);
    return (
      <Link
        key={n.to}
        to={n.to}
        className={cn(
          "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold transition-colors",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <n.icon className={cn("h-5 w-5", active && "text-brand")} />
        {n.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-hairline bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center px-2">
        {MOBILE_TABS.map(tab)}
        <div className="flex flex-1 justify-center">
          <Link
            to="/add"
            aria-label="Log a show"
            className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-brand text-brand-foreground shadow-lg glow-brand transition-transform active:scale-95"
          >
            <Plus className="h-6 w-6" />
          </Link>
        </div>
        {MOBILE_TABS_RIGHT.map(tab)}
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-semibold outline-none transition-colors",
              moreActive ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <MoreHorizontal className={cn("h-5 w-5", moreActive && "text-brand")} />
            More
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" sideOffset={12} className="w-48 rounded-2xl p-1.5">
            {MOBILE_MORE.map((n) => (
              <DropdownMenuItem key={n.to} asChild className="rounded-xl px-3 py-2.5">
                <Link to={n.to}>
                  <n.icon className="h-4 w-4" />
                  {n.label}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
