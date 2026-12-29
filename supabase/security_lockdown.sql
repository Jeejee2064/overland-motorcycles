-- The public (anon) key could read customer data through two views, which bypass
-- RLS, and could write to motorcycles, which had RLS disabled.

revoke all on public.bookings_with_motorcycles, public.motorcycle_calendar from anon, authenticated;

alter table public.motorcycles enable row level security;
drop policy if exists "motorcycles_public_read" on public.motorcycles;
create policy "motorcycles_public_read" on public.motorcycles for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.motorcycles from anon, authenticated;
