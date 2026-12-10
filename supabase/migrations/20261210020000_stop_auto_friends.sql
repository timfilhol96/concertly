-- New users are no longer made friends with the app's owner automatically.
--
-- Removes the signup trigger and helpers added in 20261208060000_auto_friend_owner.
-- Friendships that already exist are left as they are.

DROP TRIGGER IF EXISTS on_profile_created_auto_friends ON public.profiles;
DROP FUNCTION IF EXISTS public.handle_new_profile_auto_friends();
DROP FUNCTION IF EXISTS public.link_auto_friends(uuid);
DROP TABLE IF EXISTS public.auto_friends;
