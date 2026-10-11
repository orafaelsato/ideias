-- Loaded after the migrations. test.ok and test.expect_error run as the
-- caller, so RLS applies to what they execute.

create schema test;
grant usage on schema test to anon, authenticated;

create function test.ok(condition boolean, label text) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FAIL %', label;
  end if;
end $$;

-- Fails unless stmt raises exactly expected_state. Matching the SQLSTATE keeps
-- a typo in stmt (42601) from passing as an expected denial.
create function test.expect_error(stmt text, expected_state text, label text, message_like text default null)
returns void language plpgsql as $$
declare
  got_state text;
  got_message text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics got_state = returned_sqlstate, got_message = message_text;
    if got_state <> expected_state then
      raise exception 'FAIL %: expected SQLSTATE %, got % (%)', label, expected_state, got_state, got_message;
    end if;
    if message_like is not null and got_message not like message_like then
      raise exception 'FAIL %: message "%" does not match "%"', label, got_message, message_like;
    end if;
    return;
  end;
  raise exception 'FAIL %: statement succeeded but should have failed', label;
end $$;

grant execute on function test.ok(boolean, text) to anon, authenticated;
grant execute on function test.expect_error(text, text, text, text) to anon, authenticated;

-- Superuser-only seeding helpers (no grants).
create function test.new_user(email text) returns uuid
language plpgsql as $$
declare uid uuid;
begin
  insert into auth.users (email) values (email) returning id into uid;
  return uid;
end $$;

create function test.make_profile(uid uuid, nick text, gender text, interested text[], photo boolean default true)
returns uuid language plpgsql as $$
begin
  insert into public.profiles (id, nickname, birth_year, gender, interested_in,
                               answer_trust, answer_conversation, answer_sunday, has_photo)
  values (uid, nick, 1995, gender, interested, 'resposta 1', 'resposta 2', 'resposta 3', photo);
  return uid;
end $$;

-- Mutual likes create the match through the likes trigger; then set the flags.
create function test.make_match(a uuid, b uuid, a_wants boolean default false, b_wants boolean default false)
returns bigint language plpgsql as $$
declare mid bigint;
begin
  insert into public.likes (from_user, to_user) values (a, b), (b, a) on conflict do nothing;
  update public.matches
     set a_wants_chat = case when user_a = a then a_wants else b_wants end,
         b_wants_chat = case when user_b = b then b_wants else a_wants end
   where user_a = least(a, b) and user_b = greatest(a, b)
  returning id into mid;
  if mid is null then
    raise exception 'make_match: no match created for % and %', a, b;
  end if;
  return mid;
end $$;

revoke execute on function test.new_user(text), test.make_profile(uuid, text, text, text[], boolean),
  test.make_match(uuid, uuid, boolean, boolean) from public;
