-- Run once: Supabase dashboard > SQL Editor > New query > paste all > Run.

create table if not exists public.lab_store (
  k text not null,          -- group: teams, projects:<batch>, reviews, settings
  f text not null,          -- item inside the group
  v text not null,          -- JSON data
  primary key (k, f)
);

create table if not exists public.lab_limits (
  key text primary key,     -- login/registration attempt counters
  n integer not null,
  expires timestamptz not null
);

-- Row Level Security with no policies: the public key can read nothing.
alter table public.lab_store  enable row level security;
alter table public.lab_limits enable row level security;
revoke all on public.lab_store, public.lab_limits from anon, authenticated;
grant select, insert, update, delete on public.lab_store, public.lab_limits to service_role;

create or replace function public.lab_incr(p_key text, p_ttl integer)
returns integer language sql set search_path = '' as $$
  insert into public.lab_limits as l (key, n, expires)
  values (p_key, 1, now() + make_interval(secs => p_ttl))
  on conflict (key) do update set
    n       = case when l.expires < now() then 1 else l.n + 1 end,
    expires = case when l.expires < now() then excluded.expires else l.expires end
  returning n;
$$;
revoke execute on function public.lab_incr(text, integer) from public, anon, authenticated;
grant execute on function public.lab_incr(text, integer) to service_role;
