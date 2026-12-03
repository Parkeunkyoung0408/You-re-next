-- ============================================================================
-- Next Is You (다음은 너) — Supabase Production Schema (P1)
-- Auth + Entitlements + Payments (Toss/PortOne) + Progress + Novel Storage
-- ============================================================================

begin;

-- 1. User entitlements (Server Source of Truth for Season 1 Pass & Credits)
create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season_1_pass boolean not null default false,
  illustration_credits integer not null default 0 check (illustration_credits >= 0),
  granted_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_entitlements enable row level security;

drop policy if exists "Users can read own entitlements" on public.user_entitlements;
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
  provider text not null check (provider in ('toss', 'portone', 'kakaopay')),
  payment_key text not null unique,
  status text not null check (status in ('APPROVED', 'CANCELED', 'FAILED')),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

-- 이미 만들어진 DB에 카카오페이 직접 결제를 허용 (재실행해도 안전)
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments
  add constraint payments_provider_check
  check (provider in ('toss', 'portone', 'kakaopay'));

alter table public.payments enable row level security;

drop policy if exists "Users can read own payments" on public.payments;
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

drop policy if exists "Users can manage own dating progress" on public.dating_progress;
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

drop policy if exists "Users can manage own novel books" on public.novel_books;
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
set search_path = ''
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

drop policy if exists "Public read access for novel illustrations" on storage.objects;
create policy "Public read access for novel illustrations"
  on storage.objects
  for select
  using (bucket_id = 'novel-illustrations');

-- 7. Explicit grants: works with automatic Data API access disabled.
-- RLS still limits authenticated users to their own rows.
grant usage on schema public to authenticated, service_role;
revoke all on table public.user_entitlements, public.payments,
  public.dating_progress, public.novel_books from public, anon, authenticated;
grant select on table public.user_entitlements, public.payments to authenticated;
grant select, insert, update, delete on table public.dating_progress,
  public.novel_books to authenticated;
grant select, insert, update, delete on table public.user_entitlements,
  public.payments, public.dating_progress, public.novel_books to service_role;

-- Credit deduction is only callable by our server, never by browser users.
revoke all on function public.consume_illustration_credit(uuid)
  from public, anon, authenticated;
grant execute on function public.consume_illustration_credit(uuid) to service_role;

commit;

-- Account-bound first free reveal and permanent unlocks
begin;
create table if not exists public.reveal_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  free_character_id text,
  unlocked_character_ids text[] not null default '{}',
  legacy_imported boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.reveal_access enable row level security;
revoke all on public.reveal_access from public, anon, authenticated;
grant select, insert, update on public.reveal_access to service_role;
-- Row lock makes simultaneous claims from multiple tabs consume only one free reveal.
create or replace function public.claim_character_reveal(p_user_id uuid, p_character_id text, p_legacy_ids text[] default '{}')
returns public.reveal_access language plpgsql security definer set search_path = '' as $$
declare r public.reveal_access; paid boolean;
begin
  insert into public.reveal_access(user_id) values(p_user_id) on conflict do nothing;
  select * into r from public.reveal_access where user_id = p_user_id for update;
  if not r.legacy_imported then
    -- 이전 기록은 클라이언트가 보낸 값이라 검증할 수 없다: 무료 공개 1명분만 인정한다.
    if r.free_character_id is null and p_legacy_ids[1] is not null then
      r.free_character_id := p_legacy_ids[1];
      if not (p_legacy_ids[1] = any(r.unlocked_character_ids)) then
        r.unlocked_character_ids := array_append(r.unlocked_character_ids, p_legacy_ids[1]);
      end if;
    end if;
    r.legacy_imported := true;
  end if;
  select coalesce(season_1_pass, false) into paid from public.user_entitlements where user_id = p_user_id;
  if p_character_id is not null and not (p_character_id = any(r.unlocked_character_ids)) then
    if r.free_character_id is null or coalesce(paid, false) then
      if r.free_character_id is null then r.free_character_id := p_character_id; end if;
      r.unlocked_character_ids := array_append(r.unlocked_character_ids, p_character_id);
    end if;
  end if;
  update public.reveal_access set free_character_id = r.free_character_id,
    unlocked_character_ids = r.unlocked_character_ids, legacy_imported = r.legacy_imported,
    updated_at = now() where user_id = p_user_id returning * into r;
  return r;
end $$;
revoke all on function public.claim_character_reveal(uuid,text,text[]) from public, anon, authenticated;
grant execute on function public.claim_character_reveal(uuid,text,text[]) to service_role;
commit;
