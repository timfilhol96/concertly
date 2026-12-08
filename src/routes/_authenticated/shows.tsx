import { createFileRoute, redirect } from "@tanstack/react-router";

// My Shows became the Diary. Old links (and their filters) still work.
export const Route = createFileRoute("/_authenticated/shows")({
  validateSearch: (s: Record<string, unknown>) => s,
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/diary", search: search as never, replace: true });
  },
});
