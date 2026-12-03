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
