-- New users are no longer made friends with the app's owner automatically.
--
-- Turns off the signup trigger added in 20261208060000_auto_friend_owner.
-- The auto_friends table and its helper functions stay but are no longer called.
-- Friendships that already exist are left as they are.

ALTER TABLE public.profiles DISABLE TRIGGER on_profile_created_auto_friends;
