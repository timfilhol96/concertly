-- Every Concertly user is friends with the app's owner.
--
-- auto_friends lists the accounts that everyone is automatically friends with.
-- A trigger adds an accepted friendship with each of them whenever a new profile
-- is created, and the backfill below does the same for everyone who already
-- has an account (accepting any pending requests along the way).

CREATE TABLE IF NOT EXISTS public.auto_friends (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Only the database itself reads this table: no policies, no client access.
ALTER TABLE public.auto_friends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auto_friends FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.auto_friends TO service_role;

-- Seed: the owner's Concertly username.
INSERT INTO public.auto_friends (user_id)
SELECT id FROM public.profiles WHERE lower(username) = lower('__OWNER_USERNAME__')
ON CONFLICT (user_id) DO NOTHING;

-- Make user_id and every auto friend accepted friends, without duplicating a
-- pair that already exists in either direction.
CREATE OR REPLACE FUNCTION public.link_auto_friends(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.friendships f
  SET status = 'accepted'::friendship_status
  FROM public.auto_friends af
  WHERE f.status = 'pending'::friendship_status
    AND af.user_id <> p_user_id
    AND ((f.requester_id = af.user_id AND f.addressee_id = p_user_id)
      OR (f.requester_id = p_user_id AND f.addressee_id = af.user_id));

  INSERT INTO public.friendships (requester_id, addressee_id, status)
  SELECT af.user_id, p_user_id, 'accepted'::friendship_status
  FROM public.auto_friends af
  WHERE af.user_id <> p_user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE (f.requester_id = af.user_id AND f.addressee_id = p_user_id)
         OR (f.requester_id = p_user_id AND f.addressee_id = af.user_id)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.link_auto_friends(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_profile_auto_friends()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.link_auto_friends(NEW.id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_profile_auto_friends() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_profile_created_auto_friends ON public.profiles;
CREATE TRIGGER on_profile_created_auto_friends
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.handle_new_profile_auto_friends();

-- Backfill everyone who already has an account.
SELECT public.link_auto_friends(p.id) FROM public.profiles p;
