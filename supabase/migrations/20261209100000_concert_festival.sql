-- The festival a show was part of ("Download Festival"). NULL for a regular
-- gig. Shows with the same festival name in the same year are one edition,
-- grouped on the Festivals page. Friends read it with the rest of the row.
alter table public.concerts
  add column if not exists festival text
  check (festival is null or length(festival) between 1 and 120);
