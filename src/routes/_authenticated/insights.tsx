import { createFileRoute, redirect } from "@tanstack/react-router";

// Insights became Stats. Keep old links and bookmarks working.
export const Route = createFileRoute("/_authenticated/insights")({
  validateSearch: (s: Record<string, unknown>) => s,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/stats", search: search as never, replace: true });
  },
});
