-- Run in Supabase SQL editor before enabling channel verification.
create table if not exists public.season_pass_waitlist (
  user_id uuid primary key references auth.users(id) on delete cascade,
  source text not null check (source in ('landing', 'episode2_paywall')),
  character_id text,
  episode integer check (episode between 1 and 3),
  utm jsonb not null default '{}'::jsonb,
  consent_version text not null,
  created_at timestamptz not null default now(),
  channel_verified_at timestamptz not null,
  expires_at timestamptz not null default (now() + interval '180 days')
);
alter table public.season_pass_waitlist enable row level security;
revoke all on public.season_pass_waitlist from anon, authenticated;
grant all on public.season_pass_waitlist to service_role;
-- Retention: schedule daily via Supabase Cron; additionally delete campaign records
-- after the launch notification is sent. Requests for withdrawal are handled by support.
-- delete from public.season_pass_waitlist where expires_at <= now();
