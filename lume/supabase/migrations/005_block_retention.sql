-- A block no longer deletes the conversation: every read already hides a
-- blocked pair from both people, so the conversation stays out of sight but
-- is kept for 30 days. That way someone who was blocked by a harasser can
-- still ask the owner to look at it. Reported conversations are kept until
-- resolve_report().

create or replace function public.block(target uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not is_active() or target = auth.uid() then
    raise exception 'not_allowed';
  end if;
  insert into blocks (blocker, blocked) values (auth.uid(), target) on conflict do nothing;
end $$;

-- Deletes conversations whose pair has a block older than 30 days and no report.
create function private.purge_blocked() returns void
language sql security definer set search_path = public, pg_temp
as $$
  delete from matches m
   where exists (
           select 1 from blocks b
            where b.created_at < now() - interval '30 days'
              and least(b.blocker, b.blocked) = m.user_a
              and greatest(b.blocker, b.blocked) = m.user_b)
     and not exists (select 1 from reports r where r.match_id = m.id)
$$;

revoke execute on function private.purge_blocked() from public, anon, authenticated;

-- ponytail: purge runs lazily on every app open; a pg_cron job if the app
-- ever goes days without anyone opening it.
create or replace function public.touch() returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update profiles set last_seen_at = now() where id = auth.uid() and status = 'ativo';
  perform private.purge_blocked();
end $$;
