-- The currency a ticket price was paid in (ISO 4217, e.g. 'SGD').
-- NULL means the currency of the show's country, which is how prices saved
-- before this column existed are read.
alter table public.concerts
  add column if not exists ticket_currency text
  check (ticket_currency is null or ticket_currency ~ '^[A-Z]{3}$');
