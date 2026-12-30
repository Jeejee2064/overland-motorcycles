-- Rate limiting for "Already rode with us?" (app/api/rebook/request/route.js).
-- Only hashes are stored, and rows older than 24 h are purged by the route.
-- Run once in the Supabase SQL editor.
create table if not exists public.rebook_requests (
  id         bigint generated always as identity primary key,
  email_hash text not null,
  ip_hash    text not null,
  created_at timestamptz not null default now()
);

create index if not exists rebook_requests_email_idx on public.rebook_requests (email_hash, created_at);
create index if not exists rebook_requests_ip_idx    on public.rebook_requests (ip_hash, created_at);
create index if not exists rebook_requests_date_idx  on public.rebook_requests (created_at);

-- Service role only: RLS on with no policy, and no API grant for public roles.
alter table public.rebook_requests enable row level security;
revoke all on public.rebook_requests from anon, authenticated;
grant select, insert, delete on public.rebook_requests to service_role;
