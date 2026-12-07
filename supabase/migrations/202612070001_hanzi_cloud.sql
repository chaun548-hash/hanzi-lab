-- HANZI LAB 3.0: apply in the intended Supabase project.
begin;
create table if not exists public.hanzi_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state)='object' and octet_length(state::text)<=2000000),
  revision bigint not null default 1 check (revision>0),
  updated_at timestamptz not null default now()
);
alter table public.hanzi_progress enable row level security;
revoke all on public.hanzi_progress from anon, authenticated;
grant select, insert, update on public.hanzi_progress to authenticated;
drop policy if exists hanzi_progress_select on public.hanzi_progress;
create policy hanzi_progress_select on public.hanzi_progress for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists hanzi_progress_insert on public.hanzi_progress;
create policy hanzi_progress_insert on public.hanzi_progress for insert to authenticated with check ((select auth.uid())=user_id);
drop policy if exists hanzi_progress_update on public.hanzi_progress;
create policy hanzi_progress_update on public.hanzi_progress for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
-- Revision check: stale clients do not silently replace newer progress.
create or replace function public.hanzi_save_progress(p_state jsonb,p_expected bigint)
returns bigint language plpgsql security invoker set search_path='' as $$
declare r bigint;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_expected=0 then
  insert into public.hanzi_progress(user_id,state,revision)
  values(auth.uid(),p_state,1) on conflict(user_id) do nothing returning revision into r;
 else
  update public.hanzi_progress set state=p_state,revision=revision+1,updated_at=now()
  where user_id=auth.uid() and revision=p_expected returning revision into r;
 end if;
 if r is null then raise exception 'HANZI_CONFLICT' using errcode='40001'; end if;
 return r;
end; $$;
revoke all on function public.hanzi_save_progress(jsonb,bigint) from public,anon;
grant execute on function public.hanzi_save_progress(jsonb,bigint) to authenticated;

-- Admin membership only assigned through SQL dashboard by project owner.
create table if not exists public.hanzi_admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.hanzi_admins enable row level security;
revoke all on public.hanzi_admins from anon,authenticated;
grant select on public.hanzi_admins to authenticated;
drop policy if exists hanzi_admin_read on public.hanzi_admins;
create policy hanzi_admin_read on public.hanzi_admins for select to authenticated using ((select auth.uid())=user_id);

create table if not exists public.hanzi_public_words (
 id bigint generated always as identity primary key,
 hanzi text not null check(char_length(hanzi) between 1 and 16),
 pinyin text not null check(char_length(pinyin) between 1 and 120),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=12000),
 published boolean not null default false,
 updated_at timestamptz not null default now(),
 unique(hanzi,pinyin)
);
alter table public.hanzi_public_words enable row level security;
revoke all on public.hanzi_public_words from anon,authenticated;
grant select on public.hanzi_public_words to anon,authenticated;
grant insert,update,delete on public.hanzi_public_words to authenticated;
grant usage,select on sequence public.hanzi_public_words_id_seq to authenticated;
drop policy if exists hanzi_public_read on public.hanzi_public_words;
create policy hanzi_public_read on public.hanzi_public_words for select to anon,authenticated using (published);
drop policy if exists hanzi_admin_read_words on public.hanzi_public_words;
create policy hanzi_admin_read_words on public.hanzi_public_words for select to authenticated using (exists(select 1 from public.hanzi_admins a where a.user_id=(select auth.uid())));
drop policy if exists hanzi_admin_insert_words on public.hanzi_public_words;
create policy hanzi_admin_insert_words on public.hanzi_public_words for insert to authenticated with check (exists(select 1 from public.hanzi_admins a where a.user_id=(select auth.uid())));
drop policy if exists hanzi_admin_update_words on public.hanzi_public_words;
create policy hanzi_admin_update_words on public.hanzi_public_words for update to authenticated using (exists(select 1 from public.hanzi_admins a where a.user_id=(select auth.uid()))) with check (exists(select 1 from public.hanzi_admins a where a.user_id=(select auth.uid())));
drop policy if exists hanzi_admin_delete_words on public.hanzi_public_words;
create policy hanzi_admin_delete_words on public.hanzi_public_words for delete to authenticated using (exists(select 1 from public.hanzi_admins a where a.user_id=(select auth.uid())));
commit;
-- Assign administrator after first sign-in, using exact account UUID:
-- insert into public.hanzi_admins(user_id) values ('<uuid>') on conflict do nothing;
