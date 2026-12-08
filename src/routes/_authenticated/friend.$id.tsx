import { createFileRoute, redirect } from "@tanstack/react-router";

// A friend's page is their diary: old /friend/:id links land there.
export const Route = createFileRoute("/_authenticated/friend/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/diary", search: { friendId: params.id }, replace: true });
  },
});
