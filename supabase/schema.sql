-- ============================================================================
-- Next Is You (다음은 너) — Supabase Production Schema (P1)
-- Auth + Entitlements + Payments (Toss/PortOne) + Progress + Novel Storage
-- ============================================================================

-- 1. User entitlements (Server Source of Truth for Season 1 Pass & Credits)
create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season_1_pass boolean not null default false,
  illustration_credits integer not null default 0 check (illustration_credits >= 0),
  granted_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_entitlements enable row level security;

create policy "Users can read own entitlements"
  on public.user_entitlements
  for select
  using (auth.uid() = user_id);

-- 2. Verified single-purchase payments (TossPayments / PortOne V2)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  product_code text not null,
  amount integer not null check (amount > 0),
  provider text not null check (provider in ('toss', 'portone')),
  payment_key text not null unique,
  status text not null check (status in ('APPROVED', 'CANCELED', 'FAILED')),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.payments enable row level security;

create policy "Users can read own payments"
  on public.payments
  for select
  using (auth.uid() = user_id);

-- 3. Server-authoritative dating progress per character
create table if not exists public.dating_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null,
  episode smallint not null default 1 check (episode between 1 and 3),
  turn smallint not null default 0 check (turn between 0 and 6),
  affinity smallint not null default 50 check (affinity between 0 and 100),
  warning_count smallint not null default 0,
  is_revealed boolean not null default false,
  memory_summary text not null default '',
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, character_id)
);

alter table public.dating_progress enable row level security;

create policy "Users can manage own dating progress"
  on public.dating_progress
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Persisted romance novel books
create table if not exists public.novel_books (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  character_id text not null,
  book_json jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.novel_books enable row level security;

create policy "Users can manage own novel books"
  on public.novel_books
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Atomic credit consumption RPC for AI novel illustrations
create or replace function public.consume_illustration_credit(p_user_id uuid)
returns integer
language plpgsql
security definer
as $$
declare
  remaining integer;
begin
  update public.user_entitlements
     set illustration_credits = illustration_credits - 1,
         updated_at = now()
   where user_id = p_user_id
     and season_1_pass = true
     and illustration_credits > 0
  returning illustration_credits into remaining;

  if not found then
    return -1;
  end if;

  return remaining;
end;
$$;

-- 6. Storage bucket for compressed WebP novel illustrations
insert into storage.buckets (id, name, public)
values ('novel-illustrations', 'novel-illustrations', true)
on conflict (id) do nothing;

create policy "Public read access for novel illustrations"
  on storage.objects
  for select
  using (bucket_id = 'novel-illustrations');
