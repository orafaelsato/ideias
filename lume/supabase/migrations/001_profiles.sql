-- Profiles. Everything a person shows lives here; nobody reads another row
-- directly — discovery goes through security definer functions (002).

create function public.lume_max_users() returns int
language sql immutable
as $$ select 10 $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 30),
  birth_year int not null,
  gender text not null check (gender in ('mulher', 'homem', 'nao_binaria')),
  interested_in text[] not null check (
    cardinality(interested_in) > 0
    and interested_in <@ array['mulher', 'homem', 'nao_binaria']
  ),
  answer_trust text not null check (char_length(answer_trust) between 1 and 280),
  answer_conversation text not null check (char_length(answer_conversation) between 1 and 280),
  answer_sunday text not null check (char_length(answer_sunday) between 1 and 280),
  has_photo boolean not null default false,
  status text not null default 'ativo' check (status in ('ativo', 'suspenso')),
  consented_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Only the birth year is stored, so a difference of 19 is what guarantees 18+.
-- The count runs as definer: under RLS it would only see the caller's row.
create function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  age int := extract(year from now())::int - new.birth_year;
begin
  if age < 19 or age > 80 then
    raise exception 'birth year out of range' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('lume_profiles_cap'));
    if (select count(*) from profiles) >= lume_max_users() then
      raise exception 'lume_lotado';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard
before insert or update of birth_year on public.profiles
for each row execute function public.profiles_guard();

create function public.is_active() returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from profiles where id = auth.uid() and status = 'ativo') $$;

alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and public.is_active())
  with check (id = auth.uid());

-- status, consented_at, last_seen_at and created_at are never client-writable.
revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant insert (id, nickname, birth_year, gender, interested_in,
              answer_trust, answer_conversation, answer_sunday, has_photo)
  on public.profiles to authenticated;
grant update (nickname, birth_year, gender, interested_in,
              answer_trust, answer_conversation, answer_sunday, has_photo)
  on public.profiles to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
