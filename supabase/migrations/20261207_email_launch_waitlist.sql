-- Separate from the retired member-linked Kakao waitlist. No login required.
create table if not exists public.email_launch_waitlist (
  email text not null check (email = lower(trim(email)) and length(email) <= 254),
  intent text not null check (intent in ('season_pass', 'couple_space')),
  source text not null check (source in ('landing', 'episode2_paywall')),
  character_id text,
  episode integer check (episode between 1 and 3),
  consent_version text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '180 days'),
  primary key (email, intent)
);
alter table public.email_launch_waitlist enable row level security;
revoke all on public.email_launch_waitlist from anon, authenticated;
grant all on public.email_launch_waitlist to service_role;
-- Daily at 03:00 KST. Existing named job is updated when rerun.
create extension if not exists pg_cron;
select cron.schedule('email-launch-waitlist-retention', '0 18 * * *',
  $$delete from public.email_launch_waitlist where expires_at <= now()$$);
-- Delete notified rows after the requested launch notification is sent.
