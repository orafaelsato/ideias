-- Chat, block, report and account deletion.

create table public.messages (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.matches(id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid references public.profiles(id) on delete set null,
  reported uuid references public.profiles(id) on delete set null,
  match_id bigint references public.matches(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;
alter table public.reports enable row level security;

revoke all on public.messages, public.reports from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (match_id, body) on public.messages to authenticated;

create policy messages_select on public.messages
  for select to authenticated
  using (public.is_active()
         and private.match_partner(match_id) is not null
         and not private.is_blocked_with(private.match_partner(match_id)));
create policy messages_insert on public.messages
  for insert to authenticated
  with check (sender = auth.uid() and public.is_active() and private.chat_open(match_id));

alter publication supabase_realtime add table public.messages;

-- A block deletes the conversation, unless a report is holding it for review.
create function public.block(target uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not is_active() or target = auth.uid() then
    raise exception 'not_allowed';
  end if;
  insert into blocks (blocker, blocked) values (auth.uid(), target) on conflict do nothing;
  delete from matches m
   where m.user_a = least(auth.uid(), target)
     and m.user_b = greatest(auth.uid(), target)
     and not exists (select 1 from reports r where r.match_id = m.id);
end $$;

create function public.report(target_match bigint, reason text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  other uuid := private.match_partner(target_match);
begin
  if not is_active() or other is null then
    raise exception 'not_allowed';
  end if;
  insert into reports (reporter, reported, match_id, reason)
  values (auth.uid(), other, target_match, reason);
  insert into blocks (blocker, blocked) values (auth.uid(), other) on conflict do nothing;
end $$;

-- Owner only, from the SQL editor, after reviewing the report.
create function public.resolve_report(report_id bigint) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  delete from matches where id = (select match_id from reports where id = report_id);
  delete from reports where id = report_id;
end $$;

-- Allowed even when suspended: deleting one's data is always a right.
create function public.delete_my_account() returns void
language sql security definer set search_path = public, pg_temp
as $$ delete from auth.users where id = auth.uid() $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Must stay after the blanket grant above.
revoke execute on function public.resolve_report(bigint) from authenticated;
