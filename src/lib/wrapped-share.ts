import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/lib/current-user";
import type { Json } from "@/integrations/supabase/types";
import type { WrappedSharePayload } from "./wrapped-share-types";

function createShareId() {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// The wrapped_shares.gradient column has a check constraint that only knows the
// original five themes. Newer themes (ticket, berry, aurora...) travel in the
// payload instead, and the column gets a theme it accepts.
const COLUMN_GRADIENTS = new Set(["sunset", "ocean", "ember", "noir", "citrus"]);

// One link per card: picking WhatsApp, then Copy link, reuses the same id.
const created = new Map<string, Promise<string>>();

export function createWrappedShare(payload: WrappedSharePayload, gradient: string) {
  const full: WrappedSharePayload = { ...payload, theme: gradient };
  const key = JSON.stringify(full);
  let pending = created.get(key);
  if (!pending) {
    pending = insertShare(full, COLUMN_GRADIENTS.has(gradient) ? gradient : "sunset");
    created.set(key, pending);
    pending.catch(() => created.delete(key));
  }
  return pending;
}

async function insertShare(payload: WrappedSharePayload, gradient: string) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");

  for (let attempt = 0; attempt < 3; attempt++) {
    const id = createShareId();
    const { error } = await supabase.from("wrapped_shares").insert({
      id,
      user_id: user.id,
      payload: payload as NonNullable<Json>,
      gradient,
    });

    if (!error) return id;
    if (error.code !== "23505") {
      console.error("Couldn't create Wrapped share link", error);
      throw error;
    }
  }

  throw new Error("Couldn't create share link");
}
