import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Moon,
  MoreHorizontal,
  Plus,
  Shield,
  Sparkles,
  Star,
  Sun,
  SunMoon,
  Ticket,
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
import { Wordmark } from "@/components/logo";
import { useColorScheme, type ColorScheme } from "@/lib/theme";
import { changesSeen, onChangesSeen } from "@/lib/changelog";

/** Whether What's new has an entry this browser hasn't seen. Read after mount. */
function useUnseenChanges() {
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    setUnseen(!changesSeen());
    return onChangesSeen(() => setUnseen(false));
  }, []);
  return unseen;
}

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
      className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

// Four sections. Each tab also lights up for the pages that live under it:
// a show's page and Festivals are part of the Diary, Wrapped is part of Stats, a friend's
// page is part of Friends.
const NAV = [
  { to: "/diary", label: "Diary", icon: ListMusic, match: ["/diary", "/show/", "/festivals"] },
  { to: "/stats", label: "Stats", icon: BarChart3, match: ["/stats", "/insights", "/wrapped"] },
  { to: "/wishlist", label: "Wishlist", icon: Star, match: ["/wishlist"] },
  { to: "/friends", label: "Friends", icon: Users, match: ["/friends", "/friend/"] },
] as const;

function isActive(pathname: string, match: readonly string[]) {
  return match.some((m) => pathname.startsWith(m));
}

export function AppNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // A friend's diary or stats (?friendId=…) belongs under Friends.
  const friendView = useRouterState({
    select: (s) => !!(s.location.search as { friendId?: string }).friendId,
  });
  const { data: profile } = useProfile();
  const avatarUrl = useAvatarUrl(profile?.avatarPath);
  const unseen = useUnseenChanges();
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
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-4 md:px-6">
        <div className="flex items-center gap-8">
          <Link to="/diary" aria-label="Concertly home">
            <Wordmark />
          </Link>
          <div className="hidden items-center gap-6 md:flex">
            {NAV.map((n) => {
              const active = friendView ? n.to === "/friends" : isActive(pathname, n.match);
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
        <div className="flex items-center gap-2">
          <SchemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger
              className="relative ml-1 h-8 w-8 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={unseen ? "Account menu, something new" : "Account menu"}
            >
              <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-hairline bg-surface-2 text-[11px] font-semibold transition-colors hover:border-foreground/30">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials
                )}
              </span>
              {unseen && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand ring-2 ring-background"
                />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-60 rounded-xl p-0">
              <DropdownMenuLabel className="border-b-2 border-dashed border-hairline px-4 py-3 font-normal">
                <p className="truncate text-sm font-semibold">{profile?.displayName}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">
                  {profile?.username ? `@${profile.username}` : profile?.email}
                </p>
              </DropdownMenuLabel>
              <div className="p-1.5">
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/diary">
                    <BookOpen className="h-3.5 w-3.5" /> My diary
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/friends">
                    <Users className="h-3.5 w-3.5" /> Friends
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/wrapped">
                    <Ticket className="h-3.5 w-3.5" /> Your year (Wrapped)
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/changelog">
                    <Sparkles className="h-3.5 w-3.5" /> What's new
                    {unseen && (
                      <span className="ml-auto rounded-full bg-brand px-1.5 py-px text-[10px] font-semibold text-brand-foreground">
                        New
                      </span>
                    )}
                  </Link>
                </DropdownMenuItem>
              </div>
              <div className="border-t border-hairline p-1.5">
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/profile">
                    <User className="h-3.5 w-3.5" /> Profile & settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="rounded-lg px-3 py-2">
                  <Link to="/privacy" hash="your-data">
                    <Shield className="h-3.5 w-3.5" /> Privacy & data
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut} className="rounded-lg px-3 py-2">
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
  // A friend's diary or stats (?friendId=…) belongs under Friends.
  const friendView = useRouterState({
    select: (s) => !!(s.location.search as { friendId?: string }).friendId,
  });

  const tab = (n: (typeof NAV)[number]) => {
    const active = friendView ? n.to === "/friends" : isActive(pathname, n.match);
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
        {tab(NAV[0])}
        {tab(NAV[1])}
        <div className="flex flex-1 justify-center">
          <Link
            to="/add"
            aria-label="Log a show"
            className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-brand-foreground transition-colors active:bg-brand/90"
          >
            <Plus className="h-5 w-5" />
          </Link>
        </div>
        {tab(NAV[2])}
        {tab(NAV[3])}
      </div>
    </nav>
  );
}
