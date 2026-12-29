-- Rate limiting for public endpoints (lib/rate-limit.js). Only hashes are stored.
create table if not exists public.rate_limits (
  id         bigint generated always as identity primary key,
  key_hash   text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limits_key_idx on public.rate_limits (key_hash, created_at);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, delete on public.rate_limits to service_role;

-- Tour photos: the editor only uploads resized webp/jpeg.
update storage.buckets
set file_size_limit = 10485760, allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'tour-photos';

-- Functions that write assignments are not meant to be callable with the public key.
do $$
declare f regprocedure;
begin
  for f in
    select oid::regprocedure from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'assign\_motorcycles\_to\_booking%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
