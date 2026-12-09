import { createFileRoute } from "@tanstack/react-router";

import type { WrappedSharePayload } from "@/lib/wrapped-share-types";

// GET /api/public/wrapped-og?id=<share id>: the PNG that WhatsApp, Instagram
// and other apps show as the preview of a shared Wrapped link.
export const Route = createFileRoute("/api/public/wrapped-og")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("id") ?? "";
        if (!/^[A-Za-z0-9_-]{8,32}$/.test(id)) return new Response("Not found", { status: 404 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: share, error } = await supabaseAdmin
          .from("wrapped_shares")
          .select("payload, gradient")
          .eq("id", id)
          .maybeSingle();
        if (error) return new Response("Error", { status: 500 });
        if (!share) return new Response("Not found", { status: 404 });

        const { renderWrappedOg } = await import("@/lib/wrapped-og.server");
        const png = await renderWrappedOg(
          share.payload as unknown as WrappedSharePayload,
          share.gradient,
        );
        return new Response(new Uint8Array(png), {
          headers: {
            "Content-Type": "image/png",
            // A share's card never changes once created.
            "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
          },
        });
      },
    },
  },
});
