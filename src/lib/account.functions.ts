import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKETS = ["avatars", "concert-media"] as const;

/** Every stored file under `prefix/` in a bucket, however deep. */
async function listAll(
  storage: SupabaseClient["storage"],
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(error.message);
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      // Folders come back without an id.
      if (item.id) out.push(path);
      else out.push(...(await listAll(storage, bucket, path)));
    }
    if (!data || data.length < 1000) return out;
  }
}

/**
 * Deletes the caller's account and everything tied to it: shows, friends,
 * Spotify link, artist country picks, shared Wrapped cards, photos and
 * videos, avatar. Rows referencing auth.users cascade; files and Wrapped
 * shares (which only lose their owner on cascade) are removed here first.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    for (const bucket of BUCKETS) {
      const paths = await listAll(supabaseAdmin.storage, bucket, userId);
      for (let i = 0; i < paths.length; i += 500) {
        const { error } = await supabaseAdmin.storage.from(bucket).remove(paths.slice(i, i + 500));
        if (error) throw new Error(error.message);
      }
    }

    const { error: sharesErr } = await supabaseAdmin
      .from("wrapped_shares")
      .delete()
      .eq("user_id", userId);
    if (sharesErr) throw new Error(sharesErr.message);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
