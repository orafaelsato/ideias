-- Discovery and matching. Helpers take only the other party and use
-- auth.uid() for the caller, so they cannot be used to probe two strangers.
-- Helpers live in schema private, which PostgREST does not expose.

create schema private;
grant usage on schema private to authenticated;

create table public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

create table public.likes (
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_user, to_user)
);

create table public.passes (
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_user, to_user)
);

create table public.matches (
  id bigint generated always as identity primary key,
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  a_wants_chat boolean not null default false,
  b_wants_chat boolean not null default false,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);

create function private.is_blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from blocks
    where (blocker = auth.uid() and blocked = other)
       or (blocker = other and blocked = auth.uid())
  )
$$;

create function private.can_see(target uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select target <> auth.uid()
     and exists (
       select 1 from profiles v, profiles t
       where v.id = auth.uid() and t.id = target
         and v.status = 'ativo' and t.status = 'ativo' and t.has_photo
         and t.gender = any (v.interested_in)
         and v.gender = any (t.interested_in)
     )
     and not private.is_blocked_with(target)
$$;

create function private.match_partner(target_match bigint) returns uuid
language sql stable security definer set search_path = public, pg_temp
as $$
  select case when user_a = auth.uid() then user_b
              when user_b = auth.uid() then user_a end
  from matches where id = target_match
$$;

create function private.has_match_with(other uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from matches m join profiles p on p.id = other
    where m.user_a = least(auth.uid(), other)
      and m.user_b = greatest(auth.uid(), other)
      and p.status = 'ativo'
  ) and not private.is_blocked_with(other)
$$;

create function private.chat_open(target_match bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from matches m
    where m.id = target_match
      and auth.uid() in (m.user_a, m.user_b)
      and m.a_wants_chat and m.b_wants_chat
  ) and not private.is_blocked_with(private.match_partner(target_match))
    and exists (select 1 from profiles p
                where p.id = private.match_partner(target_match) and p.status = 'ativo')
$$;

create function public.likes_make_match() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(least(new.from_user, new.to_user)::text || greatest(new.from_user, new.to_user)::text, 0));
  if exists (select 1 from likes where from_user = new.to_user and to_user = new.from_user) then
    insert into matches (user_a, user_b)
    values (least(new.from_user, new.to_user), greatest(new.from_user, new.to_user))
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger likes_make_match
after insert on public.likes
for each row execute function public.likes_make_match();

create function public.deck()
returns table (id uuid, nickname text, age int, answer_trust text, answer_conversation text, answer_sunday text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select t.id, t.nickname, extract(year from now())::int - t.birth_year,
         t.answer_trust, t.answer_conversation, t.answer_sunday
  from profiles t
  where is_active()
    and private.can_see(t.id)
    and not exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = t.id)
    and not exists (select 1 from passes p where p.from_user = auth.uid() and p.to_user = t.id)
  order by t.last_seen_at desc
  limit 5
$$;

-- Returns the caller's own flag only; the other side's flag never leaves.
create function public.my_matches()
returns table (match_id bigint, user_id uuid, nickname text, age int,
               answer_trust text, answer_conversation text, answer_sunday text,
               i_want_chat boolean, chat_open boolean)
language sql stable security definer set search_path = public, pg_temp
as $$
  select m.id, p.id, p.nickname, extract(year from now())::int - p.birth_year,
         p.answer_trust, p.answer_conversation, p.answer_sunday,
         case when m.user_a = auth.uid() then m.a_wants_chat else m.b_wants_chat end,
         m.a_wants_chat and m.b_wants_chat
  from matches m
  join profiles p on p.id = case when m.user_a = auth.uid() then m.user_b else m.user_a end
  where is_active()
    and auth.uid() in (m.user_a, m.user_b)
    and p.status = 'ativo'
    and not private.is_blocked_with(p.id)
  order by m.created_at desc
$$;

create function public.want_to_chat(target_match bigint) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update matches
     set a_wants_chat = a_wants_chat or user_a = auth.uid(),
         b_wants_chat = b_wants_chat or user_b = auth.uid()
   where id = target_match
     and auth.uid() in (user_a, user_b)
     and is_active()
     and not private.is_blocked_with(private.match_partner(target_match));
  if not found then
    raise exception 'not_allowed';
  end if;
end $$;

create function public.touch() returns void
language sql security definer set search_path = public, pg_temp
as $$ update profiles set last_seen_at = now() where id = auth.uid() and status = 'ativo' $$;

alter table public.blocks enable row level security;
alter table public.likes enable row level security;
alter table public.passes enable row level security;
alter table public.matches enable row level security;

revoke all on public.blocks, public.likes, public.passes, public.matches from anon, authenticated;
grant select on public.blocks to authenticated;
grant select, insert on public.likes, public.passes to authenticated;

create policy blocks_select_own on public.blocks
  for select to authenticated using (blocker = auth.uid());
create policy likes_select_own on public.likes
  for select to authenticated using (from_user = auth.uid());
create policy likes_insert on public.likes
  for insert to authenticated
  with check (from_user = auth.uid() and public.is_active() and private.can_see(to_user));
create policy passes_select_own on public.passes
  for select to authenticated using (from_user = auth.uid());
create policy passes_insert on public.passes
  for insert to authenticated
  with check (from_user = auth.uid() and public.is_active() and private.can_see(to_user));

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
