-- Log of payment links sent/copied per booking, so the admin can see
-- who already received which link. Run once in the Supabase SQL editor.
create table if not exists booking_payment_links (
  booking_id      uuid not null references bookings(id) on delete cascade,
  link_type       text not null,            -- full | initial | balance | auth
  link_index      int  not null default 0,  -- bike number for auth (0-based)
  recipient_name  text,
  recipient_email text,
  via             text not null default 'email', -- email | copy
  sent_at         timestamptz not null default now(),
  primary key (booking_id, link_type, link_index)
);
alter table booking_payment_links enable row level security; -- service role only
