# Lume Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first usable Lume app — invite-only login, profile with a blurred photo, discovery deck, match, opt-in chat, block and report — for at most 10 people.

**Architecture:** All authorization lives in Postgres (RLS policies and `security definer` SQL functions) on Supabase, proven by SQL tests that try to bypass each rule on a local Postgres 16 with a shim imitating Supabase. The UI is a no-build static PWA (HTML + native JS modules) that talks to Supabase only through one module, `js/api.js`; UI tests swap that module for an in-memory fake.

**Tech Stack:** PostgreSQL 16 (local, for tests), Supabase (Auth, Postgres, Realtime, Storage, Edge Functions), `@supabase/supabase-js` 2.116.0 vendored as one ESM file, Playwright 1.56.1 + `@axe-core/playwright` (already in `lume/package.json`), Node 22 for tests, Deno for the Edge Function at runtime.

**Spec:** `docs/superpowers/specs/2026-10-11-lume-fatia-vertical-design.md`

## Global Constraints

- Work in `lume/` next to the landing page. The app lives in `lume/app/`, the database in `lume/supabase/`, tests in `lume/tests/` and `lume/supabase/tests/`.
- Code, identifiers, code comments and commit messages in English. Every user-facing string in Portuguese, copied verbatim from this plan.
- No new runtime dependency. The only third-party code shipped to browsers is `lume/app/vendor/supabase.js` (supabase-js 2.116.0, bundled once in Task 6). No CDN, no web font, no analytics.
- No framework, no build step for the app. Native ES modules only.
- Never use `innerHTML`, `outerHTML` or `insertAdjacentHTML` with data. Render data with `textContent`.
- Never blur with CSS. The blurred photo is a separate low-detail file.
- Identity tokens: base `#FBFAF7`, ink `#1C1A17`, secondary ink `#57514A`, accent `#7D2E40`. System font stack.
- `anon` gets no access to any app table or function. `service_role` is never referenced in the app or the repo.
- User cap: `lume_max_users()` returns `10`.
- Every test must be able to fail: when a step says "run, expect FAIL", confirm the failure before writing the implementation.
- Browser tests launch Chromium as the landing tests do: `chromium.launch({ channel: 'chromium', executablePath: process.env.CHROMIUM || undefined })`.
- Every commit message ends with exactly these two trailer lines, after a blank line:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01SALybkZCp2TqumWMAeCNCz
  ```

## Rulings against the spec

- **UI tests fake `js/api.js`, not `vendor/supabase.js`.** The spec says the fake replaces the vendored client. Faking the app's own one-module API is far smaller and tests the same screens. The cost — `api.js` itself untested by the fake — is covered by Task 10's contract test, which runs the real `api.js` and the real vendored client against intercepted HTTP and checks every RPC name and argument.
- **`matches` has no direct `select` grant.** The spec lists "Leitura: participantes" and also "o flag do outro lado nunca sai do banco". A direct select would expose both flags, so reading goes only through `my_matches()`.
- **No client-side 1000/500 character checks.** `maxlength` on the textareas plus the database `check` constraints enforce the limits.

## File Structure

```
lume/
  package.json                         scripts: test, test:db, test:fn, test:app, test:landing
  README-app.md                        owner's deployment guide and manual test script (Portuguese)
  supabase/
    migrations/
      001_profiles.sql                 profiles, is_active, cap, age gate, column privileges
      002_discovery.sql                blocks, likes, passes, matches, can_see, deck, my_matches, want_to_chat, touch
      003_chat_safety.sql              messages, reports, block, report, resolve_report, delete_my_account
      004_storage.sql                  fotos bucket and storage.objects policies
    functions/avisar-denuncia/
      handler.ts                       pure request handler
      index.ts                         Deno entry point
      handler.test.mjs                 Node test of the handler
    tests/
      run.sh                           throwaway Postgres 16 + shim + migrations + helpers, runs *.test.sql
      shim.sql                         imitation of Supabase roles, auth.uid(), storage, realtime publication
      helpers.sql                      test.ok, test.expect_error, test.new_user, test.make_profile, test.make_match
      profiles.test.sql
      discovery.test.sql
      chat_safety.test.sql
      storage.test.sql
  app/
    index.html                         every screen as a <section>
    style.css
    config.js                          SUPABASE URL and anon key placeholders
    manifest.webmanifest
    vendor/supabase.js                 bundled supabase-js 2.116.0
    js/
      main.js                          config guard, router, offline banner
      ui.js                            showScreen, aviso, limparAviso, NAO_FOI
      api.js                           the only module that talks to Supabase
      entrar.js  consentimento.js  perfil.js  photo.js
      descobrir.js  matches.js  conversa.js  conta.js
  tests/
    app/harness.mjs                    open the app on https://lume.test with routed files
    app/fake-api.js                    in-memory stand-in for js/api.js
    app-shell.test.mjs  app-perfil.test.mjs  app-photo.test.mjs
    app-descobrir.test.mjs  app-conversa.test.mjs  app-conta.test.mjs
    app-a11y.test.mjs  app-api.test.mjs
```

**The `api.js` contract** (Task 6 defines it; the fake mirrors it exactly):

| Function | Returns | Notes |
|---|---|---|
| `sendLink(email)` | `Promise<void>` | magic link, never creates users; rejects only on network failure |
| `getUserId()` | `Promise<string\|null>` | |
| `onSignedOut(cb)` | `void` | `cb()` on sign-out |
| `signOut()` | `Promise<void>` | |
| `getMyProfile()` | `Promise<Profile\|null>` | full own row |
| `saveProfile(fields, isNew)` | `Promise<void>` | rejects with `Error('lotado')` at the cap |
| `uploadPhotos({ sharp, blur })` | `Promise<void>` | both JPEG blobs, then `has_photo = true` |
| `photoUrl(userId, kind)` | `Promise<string\|null>` | `kind` is `'borrada'` or `'nitida'`; 60 s signed URL |
| `deck()` | `Promise<Card[]>` | `{ id, nickname, age, answer_trust, answer_conversation, answer_sunday }` |
| `like(id)`, `pass(id)` | `Promise<void>` | |
| `myMatches()` | `Promise<Match[]>` | `{ match_id, user_id, nickname, age, answer_trust, answer_conversation, answer_sunday, i_want_chat, chat_open }` |
| `wantToChat(matchId)` | `Promise<void>` | |
| `messages(matchId, afterId = 0)` | `Promise<Msg[]>` | `{ id, match_id, sender, body, created_at }`, ascending id |
| `send(matchId, body)` | `Promise<void>` | |
| `subscribe(matchId, onMessage, onStatus)` | `() => void` | returns unsubscribe |
| `block(userId)`, `report(matchId, reason)` | `Promise<void>` | |
| `touch()`, `deleteAccount()` | `Promise<void>` | |

---

### Task 1: Database harness and profiles

**Files:**
- Create: `lume/supabase/tests/run.sh`, `lume/supabase/tests/shim.sql`, `lume/supabase/tests/helpers.sql`, `lume/supabase/tests/profiles.test.sql`, `lume/supabase/migrations/001_profiles.sql`
- Modify: `lume/package.json`

**Interfaces:**
- Produces: table `public.profiles`; functions `public.lume_max_users() → int`, `public.is_active() → boolean`; test helpers `test.ok(boolean, text)`, `test.expect_error(text, text, text, text default null)`, `test.new_user(text) → uuid`, `test.make_profile(uuid, text, text, text[], boolean default true) → uuid`, `test.make_match(uuid, uuid, boolean default false, boolean default false) → bigint` (needs Task 2's tables at run time; plpgsql binds late).

- [ ] **Step 1: Write the shim**

`lume/supabase/tests/shim.sql`:

```sql
-- Imitates the parts of Supabase the migrations rely on: API roles with
-- Supabase's default grants, auth.users and auth.uid(), a minimal storage
-- schema, and the realtime publication. It is not Supabase: differences only
-- show up on a real project, which README-app.md covers with a manual script.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique
);
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  owner uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[]
language sql immutable
as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create function storage.filename(name text) returns text
language sql immutable
as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
grant execute on function storage.foldername(text), storage.filename(text) to anon, authenticated, service_role;

create publication supabase_realtime;
```

- [ ] **Step 2: Write the test helpers**

`lume/supabase/tests/helpers.sql`:

```sql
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
```

- [ ] **Step 3: Write the runner**

`lume/supabase/tests/run.sh` (then `chmod +x`):

```bash
#!/usr/bin/env bash
# Runs every *.test.sql against a throwaway Postgres 16 that holds the Supabase
# shim, all migrations and the test helpers. Each test file gets a fresh copy.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
migrations="$here/../migrations"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
dir="$(mktemp -d /tmp/lume-pg.XXXXXX)"
port=$((54000 + RANDOM % 1000))

# initdb refuses to run as root; in the cloud container we are root.
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
cleanup() {
  as_pg "$PG_BIN/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap cleanup EXIT
if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; fi

as_pg "$PG_BIN/initdb" -D "$dir/data" -A trust -U postgres >/dev/null
as_pg "$PG_BIN/pg_ctl" -D "$dir/data" -o "-p $port -k $dir -c listen_addresses=" -l "$dir/log" -w start >/dev/null

sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -p "$port" -U postgres "$@"; }

sql -d postgres -c "create database lume_template"
sql -d lume_template -f "$here/shim.sql" >/dev/null
for f in "$migrations"/*.sql; do
  [ -e "$f" ] || continue
  sql -d lume_template -f "$f" >/dev/null
done
sql -d lume_template -f "$here/helpers.sql" >/dev/null

fail=0
n=0
for t in "$here"/*.test.sql; do
  n=$((n + 1))
  sql -d postgres -c "create database t$n template lume_template"
  if sql -d "t$n" -f "$t" >/dev/null; then
    echo "ok   $(basename "$t")"
  else
    echo "FAIL $(basename "$t")"
    fail=1
  fi
done
[ "$n" -gt 0 ] || { echo "no tests found"; exit 1; }
exit "$fail"
```

- [ ] **Step 4: Write the failing profiles test**

`lume/supabase/tests/profiles.test.sql`:

```sql
-- Profiles: ownership, column privileges, age gate, user cap, suspension.
select test.new_user('ana@t') as ana \gset
select test.new_user('bia@t') as bia \gset
select extract(year from now())::int as ano \gset

set role anon;
select test.expect_error('select 1 from public.profiles', '42501', 'anon reads profiles');
reset role;

set role authenticated;
set request.jwt.claim.sub = :'ana';
insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday)
values (:'ana', 'Ana', 1995, 'mulher', '{homem}', 'Confio devagar.', 'Uma na praia.', 'Café e livro.');
select test.ok((select count(*) from public.profiles) = 1, 'ana reads her own profile');
select test.ok((select consented_at is not null and status = 'ativo' and not has_photo from public.profiles), 'defaults filled');
select test.ok(public.is_active(), 'ana is active');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Falsa', 1990, 'mulher', '{homem}', 'a', 'b', 'c')$f$, :'bia'), '42501', 'ana creates a profile for bia');

set request.jwt.claim.sub = :'bia';
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday, status) values (%L, 'Bia', 1990, 'mulher', '{homem}', 'a', 'b', 'c', 'ativo')$f$, :'bia'), '42501', 'client sets status');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday, consented_at) values (%L, 'Bia', 1990, 'mulher', '{homem}', 'a', 'b', 'c', now())$f$, :'bia'), '42501', 'client sets consented_at');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', %s, 'mulher', '{homem}', 'a', 'b', 'c')$f$, :'bia', :ano - 18), '23514', 'year difference 18 refused');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', %s, 'mulher', '{homem}', 'a', 'b', 'c')$f$, :'bia', :ano - 81), '23514', 'year difference 81 refused');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', 1990, 'outro', '{homem}', 'a', 'b', 'c')$f$, :'bia'), '23514', 'unknown gender');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', 1990, 'mulher', '{}', 'a', 'b', 'c')$f$, :'bia'), '23514', 'empty interest');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', 1990, 'mulher', '{alien}', 'a', 'b', 'c')$f$, :'bia'), '23514', 'unknown interest');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, '', 1990, 'mulher', '{homem}', 'a', 'b', 'c')$f$, :'bia'), '23514', 'empty nickname');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', 1990, 'mulher', '{homem}', %L, 'b', 'c')$f$, :'bia', repeat('x', 281)), '23514', 'answer over 280');
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Bia', 1990, 'mulher', '{homem}', '', 'b', 'c')$f$, :'bia'), '23514', 'empty answer');
insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday)
values (:'bia', 'Bia', :ano - 19, 'mulher', '{homem}', 'a', 'b', 'c');
select test.ok((select count(*) from public.profiles) = 1, 'bia reads only her own profile');
update public.profiles set nickname = 'Bia B' where id = :'bia';
select test.expect_error('update public.profiles set status = ''suspenso''', '42501', 'client changes status');
select test.expect_error('update public.profiles set consented_at = now()', '42501', 'client changes consented_at');
update public.profiles set nickname = 'hack' where id = :'ana';
delete from public.profiles where id = :'bia';
reset role;

select test.ok((select nickname from public.profiles where id = :'bia') = 'Bia B', 'own update works');
select test.ok((select nickname from public.profiles where id = :'ana') = 'Ana', 'cannot update another profile');
select test.ok(exists (select 1 from public.profiles where id = :'bia'), 'client cannot delete a profile directly');

update public.profiles set status = 'suspenso' where id = :'ana';
set role authenticated;
set request.jwt.claim.sub = :'ana';
update public.profiles set nickname = 'Outra' where id = :'ana';
select test.ok(not public.is_active(), 'suspended is not active');
select test.ok((select count(*) from public.profiles) = 1, 'suspended still reads own profile');
reset role;
select test.ok((select nickname from public.profiles where id = :'ana') = 'Ana', 'suspended cannot update the profile');

select test.make_profile(test.new_user('p' || i || '@t'), 'P' || i, 'homem', '{mulher}') from generate_series(3, 10) i;
select test.ok((select count(*) from public.profiles) = 10, 'ten profiles exist');
select test.new_user('onze@t') as onze \gset
set role authenticated;
set request.jwt.claim.sub = :'onze';
select test.expect_error(format($f$insert into public.profiles (id, nickname, birth_year, gender, interested_in, answer_trust, answer_conversation, answer_sunday) values (%L, 'Onze', 1990, 'homem', '{mulher}', 'a', 'b', 'c')$f$, :'onze'), 'P0001', 'eleventh profile refused', '%lume_lotado%');
reset role;
```

- [ ] **Step 5: Run it, expect FAIL**

Run: `bash lume/supabase/tests/run.sh`
Expected: `FAIL profiles.test.sql` (table `public.profiles` does not exist), exit code 1.

- [ ] **Step 6: Write the migration**

`lume/supabase/migrations/001_profiles.sql`:

```sql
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
language plpgsql security definer set search_path = public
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
language sql stable security definer set search_path = public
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
revoke insert, update on public.profiles from authenticated;
grant insert (id, nickname, birth_year, gender, interested_in,
              answer_trust, answer_conversation, answer_sunday, has_photo)
  on public.profiles to authenticated;
grant update (nickname, birth_year, gender, interested_in,
              answer_trust, answer_conversation, answer_sunday, has_photo)
  on public.profiles to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
```

- [ ] **Step 7: Run it, expect PASS**

Run: `bash lume/supabase/tests/run.sh`
Expected: `ok   profiles.test.sql`, exit code 0.

- [ ] **Step 8: Prove a denial test can fail**

Temporarily delete the line `revoke insert, update on public.profiles from authenticated;` from the migration, run `bash lume/supabase/tests/run.sh`, expect `FAIL profiles.test.sql` (the "client sets status" case now succeeds). Restore the line and run again: `ok`.

- [ ] **Step 9: Add the script and commit**

In `lume/package.json`, add `"test:db": "bash supabase/tests/run.sh"` to `scripts` (keep `test` unchanged for now).

```bash
git add lume/supabase lume/package.json
git commit -m "feat(lume-app): add profiles with RLS, age gate and user cap

<trailers>"
```

---

### Task 2: Discovery and matching

**Files:**
- Create: `lume/supabase/migrations/002_discovery.sql`, `lume/supabase/tests/discovery.test.sql`

**Interfaces:**
- Consumes: `public.profiles`, `public.is_active()` (Task 1); `test.*` helpers.
- Produces: tables `public.blocks(blocker, blocked, created_at)`, `public.likes(from_user, to_user, created_at)`, `public.passes(from_user, to_user, created_at)`, `public.matches(id bigint, user_a, user_b, a_wants_chat, b_wants_chat, created_at)`; functions `public.is_blocked_with(uuid) → boolean`, `public.can_see(uuid) → boolean`, `public.match_partner(bigint) → uuid`, `public.has_match_with(uuid) → boolean`, `public.chat_open(bigint) → boolean`, `public.deck() → table(id uuid, nickname text, age int, answer_trust text, answer_conversation text, answer_sunday text)`, `public.my_matches() → table(match_id bigint, user_id uuid, nickname text, age int, answer_trust text, answer_conversation text, answer_sunday text, i_want_chat boolean, chat_open boolean)`, `public.want_to_chat(target_match bigint) → void`, `public.touch() → void`. Every helper takes only the *other* party and uses `auth.uid()` for the caller, so no function can be used to probe two strangers.

- [ ] **Step 1: Write the failing test**

`lume/supabase/tests/discovery.test.sql`:

```sql
-- Discovery: mutual interest, ordering, likes, passes, matches, chat flags, blocks.
select test.make_profile(test.new_user('ana@t'), 'Ana', 'mulher', '{homem}') as ana \gset
select test.make_profile(test.new_user('beto@t'), 'Beto', 'homem', '{mulher}') as beto \gset
select test.make_profile(test.new_user('caio@t'), 'Caio', 'homem', '{homem}') as caio \gset
select test.make_profile(test.new_user('duda@t'), 'Duda', 'nao_binaria', '{mulher,homem}') as duda \gset
select test.make_profile(test.new_user('edu@t'), 'Edu', 'homem', '{mulher}', false) as edu \gset
select test.make_profile(test.new_user('fabi@t'), 'Fabi', 'mulher', '{homem}') as fabi \gset
select test.make_profile(test.new_user('gina@t'), 'Gina', 'mulher', '{homem}') as gina \gset
select test.make_profile(test.new_user('hugo@t'), 'Hugo', 'homem', '{mulher}') as hugo \gset
update public.profiles set status = 'suspenso' where id = :'fabi';
update public.profiles set last_seen_at = now() - interval '1 day' where id = :'ana';
update public.profiles set last_seen_at = now() - interval '2 days' where id = :'hugo';

set role authenticated;
set request.jwt.claim.sub = :'ana';
select test.ok((select array_agg(nickname order by n) from public.deck() with ordinality d(id, nickname, age, a1, a2, a3, n)) = '{Beto,Hugo}', 'ana deck: mutual interest, with photo, newest first');
select test.ok(pg_get_function_result('public.deck()'::regprocedure) !~ '(gender|interested|status|birth)', 'deck exposes no gender, interest, status or birth year');
select test.ok((select age from public.deck() where nickname = 'Beto') = extract(year from now())::int - 1995, 'deck shows age');
select test.ok((select count(*) from public.profiles where id <> :'ana') = 0, 'other profiles are not readable directly');

set request.jwt.claim.sub = :'beto';
select test.ok((select array_agg(nickname order by n) from public.deck() with ordinality d(id, nickname, age, a1, a2, a3, n)) = '{Gina,Ana}', 'beto deck excludes the suspended person');
select test.expect_error(format('insert into public.likes (from_user, to_user) values (%L, %L)', :'beto', :'caio'), '42501', 'like without mutual interest');
select test.expect_error(format('insert into public.likes (from_user, to_user) values (%L, %L)', :'ana', :'beto'), '42501', 'like on behalf of someone else');
insert into public.passes (from_user, to_user) values (:'beto', :'gina');
select test.ok((select array_agg(nickname) from public.deck()) = '{Ana}', 'passed person leaves the deck');
insert into public.likes (from_user, to_user) values (:'beto', :'ana');
select test.ok((select count(*) from public.deck()) = 0, 'liked person leaves the deck');
select test.ok((select count(*) from public.my_matches()) = 0, 'a one-sided like is not a match');
select test.expect_error('select 1 from public.matches', '42501', 'matches table is not readable');
select test.expect_error(format('insert into public.matches (user_a, user_b) values (%L, %L)', least(:'ana'::uuid, :'beto'::uuid), greatest(:'ana'::uuid, :'beto'::uuid)), '42501', 'client creates a match');
select test.expect_error('delete from public.likes', '42501', 'likes cannot be deleted');

set request.jwt.claim.sub = :'ana';
insert into public.likes (from_user, to_user) values (:'ana', :'beto');
select test.ok((select nickname from public.my_matches()) = 'Beto', 'mutual like creates a match');
select test.ok(pg_get_function_result('public.my_matches()'::regprocedure) !~ '(wants|gender|interested)', 'my_matches hides the other side flag');
select test.ok((select not i_want_chat and not chat_open from public.my_matches()), 'nobody wants to chat yet');
select match_id as m from public.my_matches() \gset

set request.jwt.claim.sub = :'beto';
select public.want_to_chat(:m);
select test.ok((select i_want_chat and not chat_open from public.my_matches()), 'beto wants, chat still closed');
set request.jwt.claim.sub = :'ana';
select test.ok((select not i_want_chat and not chat_open from public.my_matches()), 'ana cannot see beto flag');
select public.want_to_chat(:m);
select test.ok((select chat_open from public.my_matches()), 'chat opens when both want');
set request.jwt.claim.sub = :'caio';
select test.expect_error(format('select public.want_to_chat(%s)', :m), 'P0001', 'outsider flips a flag');

set request.jwt.claim.sub = :'gina';
select test.ok((select count(*) from public.deck() where nickname = 'Hugo') = 1, 'gina sees hugo');
select test.expect_error(format('insert into public.blocks (blocker, blocked) values (%L, %L)', :'gina', :'hugo'), '42501', 'blocks are not writable directly');
reset role;
insert into public.blocks (blocker, blocked) values (:'hugo', :'gina');
set role authenticated;
set request.jwt.claim.sub = :'gina';
select test.ok((select count(*) from public.deck() where nickname = 'Hugo') = 0, 'a block hides in both directions');
select test.ok((select count(*) from public.blocks) = 0, 'the blocked person does not see the block row');
select test.expect_error(format('insert into public.likes (from_user, to_user) values (%L, %L)', :'gina', :'hugo'), '42501', 'like across a block');
set request.jwt.claim.sub = :'hugo';
select test.ok((select count(*) from public.blocks) = 1, 'the blocker sees own block row');

reset role;
update public.profiles set status = 'suspenso' where id = :'beto';
set role authenticated;
set request.jwt.claim.sub = :'beto';
select test.ok((select count(*) from public.deck()) = 0 and (select count(*) from public.my_matches()) = 0, 'suspended sees nothing');
select test.expect_error(format('select public.want_to_chat(%s)', :m), 'P0001', 'suspended flips a flag');
select test.expect_error(format('insert into public.likes (from_user, to_user) values (%L, %L)', :'beto', :'gina'), '42501', 'suspended likes');
set request.jwt.claim.sub = :'ana';
select test.ok((select count(*) from public.my_matches()) = 0, 'a suspended partner disappears from matches');

select public.touch();
reset role;
select test.ok((select last_seen_at > now() - interval '1 minute' from public.profiles where id = :'ana'), 'touch updates last_seen_at');

set role anon;
select test.expect_error('select * from public.deck()', '42501', 'anon calls deck');
select test.expect_error('select 1 from public.likes', '42501', 'anon reads likes');
reset role;
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `bash lume/supabase/tests/run.sh`
Expected: `ok   profiles.test.sql`, `FAIL discovery.test.sql` (`public.deck` does not exist).

- [ ] **Step 3: Write the migration**

`lume/supabase/migrations/002_discovery.sql`:

```sql
-- Discovery and matching. Helpers take only the other party and use
-- auth.uid() for the caller, so they cannot be used to probe two strangers.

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

create function public.is_blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from blocks
    where (blocker = auth.uid() and blocked = other)
       or (blocker = other and blocked = auth.uid())
  )
$$;

create function public.can_see(target uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select target <> auth.uid()
     and exists (
       select 1 from profiles v, profiles t
       where v.id = auth.uid() and t.id = target
         and v.status = 'ativo' and t.status = 'ativo' and t.has_photo
         and t.gender = any (v.interested_in)
         and v.gender = any (t.interested_in)
     )
     and not is_blocked_with(target)
$$;

create function public.match_partner(target_match bigint) returns uuid
language sql stable security definer set search_path = public
as $$
  select case when user_a = auth.uid() then user_b
              when user_b = auth.uid() then user_a end
  from matches where id = target_match
$$;

create function public.has_match_with(other uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from matches m join profiles p on p.id = other
    where m.user_a = least(auth.uid(), other)
      and m.user_b = greatest(auth.uid(), other)
      and p.status = 'ativo'
  ) and not is_blocked_with(other)
$$;

create function public.chat_open(target_match bigint) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from matches m
    where m.id = target_match
      and auth.uid() in (m.user_a, m.user_b)
      and m.a_wants_chat and m.b_wants_chat
  ) and not is_blocked_with(match_partner(target_match))
$$;

create function public.likes_make_match() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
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
language sql stable security definer set search_path = public
as $$
  select t.id, t.nickname, extract(year from now())::int - t.birth_year,
         t.answer_trust, t.answer_conversation, t.answer_sunday
  from profiles t
  where is_active()
    and can_see(t.id)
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
language sql stable security definer set search_path = public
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
    and not is_blocked_with(p.id)
  order by m.created_at desc
$$;

create function public.want_to_chat(target_match bigint) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update matches
     set a_wants_chat = a_wants_chat or user_a = auth.uid(),
         b_wants_chat = b_wants_chat or user_b = auth.uid()
   where id = target_match
     and auth.uid() in (user_a, user_b)
     and is_active()
     and not is_blocked_with(match_partner(target_match));
  if not found then
    raise exception 'not_allowed';
  end if;
end $$;

create function public.touch() returns void
language sql security definer set search_path = public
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
  with check (from_user = auth.uid() and public.is_active() and public.can_see(to_user));
create policy passes_select_own on public.passes
  for select to authenticated using (from_user = auth.uid());
create policy passes_insert on public.passes
  for insert to authenticated
  with check (from_user = auth.uid() and public.is_active() and public.can_see(to_user));

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
```

- [ ] **Step 4: Run it, expect PASS**

Run: `bash lume/supabase/tests/run.sh`
Expected: `ok` for both files, exit 0.

- [ ] **Step 5: Prove a denial test can fail**

Temporarily replace `public.can_see(to_user)` with `true` in the `likes_insert` policy, run, expect `FAIL discovery.test.sql`. Restore, run, expect `ok`.

- [ ] **Step 6: Commit**

```bash
git add lume/supabase
git commit -m "feat(lume-app): add discovery deck, likes, matches and chat opt-in

<trailers>"
```

---

### Task 3: Messages, block, report, account deletion

**Files:**
- Create: `lume/supabase/migrations/003_chat_safety.sql`, `lume/supabase/tests/chat_safety.test.sql`

**Interfaces:**
- Consumes: everything from Tasks 1–2.
- Produces: tables `public.messages(id bigint, match_id bigint, sender uuid, body text, created_at)`, `public.reports(id, reporter, reported, match_id, reason, created_at)`; functions `public.block(target uuid) → void`, `public.report(target_match bigint, reason text) → void`, `public.resolve_report(report_id bigint) → void` (owner only), `public.delete_my_account() → void`. `messages` is in the `supabase_realtime` publication.

- [ ] **Step 1: Write the failing test**

`lume/supabase/tests/chat_safety.test.sql`:

```sql
-- Messages, block, report, review, account deletion.
select test.make_profile(test.new_user('ana@t'), 'Ana', 'mulher', '{homem}') as ana \gset
select test.make_profile(test.new_user('beto@t'), 'Beto', 'homem', '{mulher}') as beto \gset
select test.make_profile(test.new_user('caio@t'), 'Caio', 'homem', '{mulher}') as caio \gset
select test.make_profile(test.new_user('hugo@t'), 'Hugo', 'homem', '{mulher}') as hugo \gset
select test.make_match(:'ana', :'beto', true, false) as m1 \gset
select test.make_match(:'ana', :'hugo', true, true) as m2 \gset

select test.ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages'), 'messages are published to realtime');

set role authenticated;
set request.jwt.claim.sub = :'ana';
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m1, 'oi'), '42501', 'message before both want to chat');
insert into public.messages (match_id, body) values (:m2, 'oi hugo');
select test.ok((select sender from public.messages where match_id = :m2) = :'ana', 'sender defaults to the caller');
select test.expect_error(format('insert into public.messages (match_id, sender, body) values (%s, %L, %L)', :m2, :'hugo', 'fingindo'), '42501', 'client sets sender');
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m2, ''), '23514', 'empty message');
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m2, repeat('x', 1001)), '23514', 'message over 1000 characters');
select test.expect_error('update public.messages set body = ''editada''', '42501', 'messages are not editable');
select test.expect_error('delete from public.messages', '42501', 'messages are not deletable');
set request.jwt.claim.sub = :'hugo';
insert into public.messages (match_id, body) values (:m2, 'oi ana');
select test.ok((select count(*) from public.messages) = 2, 'participant reads the conversation');
set request.jwt.claim.sub = :'caio';
select test.ok((select count(*) from public.messages) = 0, 'outsider reads nothing');
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m2, 'intruso'), '42501', 'outsider writes into a match');
select test.expect_error(format('select public.report(%s, %L)', :m2, 'x'), 'P0001', 'outsider reports a match');
set role anon;
select test.expect_error('select 1 from public.messages', '42501', 'anon reads messages');
reset role;

update public.profiles set status = 'suspenso' where id = :'ana';
set role authenticated;
set request.jwt.claim.sub = :'ana';
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m2, 'suspensa'), '42501', 'suspended sends');
select test.ok((select count(*) from public.messages) = 0, 'suspended reads nothing');
reset role;
update public.profiles set status = 'ativo' where id = :'ana';

-- Report keeps the conversation for review, hidden from both sides.
set role authenticated;
set request.jwt.claim.sub = :'ana';
select public.report(:m2, 'mensagens insistentes');
select test.expect_error('select 1 from public.reports', '42501', 'client reads reports');
select test.ok((select array_agg(nickname) from public.my_matches()) = '{Beto}', 'reported match disappears for the reporter');
select test.ok((select count(*) from public.messages where match_id = :m2) = 0, 'reporter no longer reads the conversation');
set request.jwt.claim.sub = :'hugo';
select test.ok((select count(*) from public.messages) = 0, 'reported person no longer reads it');
select test.expect_error(format('insert into public.messages (match_id, body) values (%s, %L)', :m2, 'e aí'), '42501', 'reported person writes after the report');
select public.block(:'ana');
reset role;
select test.ok((select count(*) from public.reports where reporter = :'ana' and reported = :'hugo' and match_id = :m2) = 1, 'report stored');
select test.ok(exists (select 1 from public.blocks where blocker = :'ana' and blocked = :'hugo'), 'report blocks');
select test.ok((select count(*) from public.messages where match_id = :m2) = 2, 'reported conversation kept, even after a block');

-- Block without a report deletes the conversation.
update public.matches set a_wants_chat = true, b_wants_chat = true where id = :m1;
insert into public.messages (match_id, sender, body) values (:m1, :'beto', 'oi ana');
set role authenticated;
set request.jwt.claim.sub = :'ana';
select test.expect_error(format('select public.block(%L)', :'ana'), 'P0001', 'self block');
select public.block(:'beto');
select test.ok((select count(*) from public.my_matches()) = 0, 'blocked match disappears');
reset role;
select test.ok(not exists (select 1 from public.matches where id = :m1), 'block deletes the match');
select test.ok(not exists (select 1 from public.messages where match_id = :m1), 'block deletes the conversation');

-- Only the owner resolves reports.
set role authenticated;
set request.jwt.claim.sub = :'ana';
select test.expect_error('select public.resolve_report(1)', '42501', 'client resolves a report');
reset role;
select public.resolve_report((select id from public.reports where match_id = :m2));
select test.ok(not exists (select 1 from public.matches where id = :m2)
           and not exists (select 1 from public.messages where match_id = :m2)
           and not exists (select 1 from public.reports), 'resolve_report deletes match, messages and report');

-- Account deletion cascades; a report against the deleted person survives unlinked.
select test.make_match(:'ana', :'caio', true, true) as m3 \gset
insert into public.messages (match_id, sender, body) values (:m3, :'ana', 'oi caio');
set role authenticated;
set request.jwt.claim.sub = :'caio';
select public.report(:m3, 'teste');
set request.jwt.claim.sub = :'ana';
select public.delete_my_account();
reset role;
select test.ok(not exists (select 1 from auth.users where id = :'ana'), 'auth user deleted');
select test.ok(not exists (select 1 from public.profiles where id = :'ana'), 'profile deleted');
select test.ok(not exists (select 1 from public.likes where :'ana' in (from_user, to_user)), 'likes deleted');
select test.ok(not exists (select 1 from public.blocks where :'ana' in (blocker, blocked)), 'blocks deleted');
select test.ok(not exists (select 1 from public.messages where sender = :'ana'), 'messages deleted');
select test.ok((select reported is null and reporter = :'caio' from public.reports), 'report survives without the deleted person');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `bash lume/supabase/tests/run.sh`
Expected: `FAIL chat_safety.test.sql` (`public.messages` does not exist); the other two `ok`.

- [ ] **Step 3: Write the migration**

`lume/supabase/migrations/003_chat_safety.sql`:

```sql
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
         and public.match_partner(match_id) is not null
         and not public.is_blocked_with(public.match_partner(match_id)));
create policy messages_insert on public.messages
  for insert to authenticated
  with check (sender = auth.uid() and public.is_active() and public.chat_open(match_id));

alter publication supabase_realtime add table public.messages;

-- A block deletes the conversation, unless a report is holding it for review.
create function public.block(target uuid) returns void
language plpgsql security definer set search_path = public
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
language plpgsql security definer set search_path = public
as $$
declare
  other uuid := match_partner(target_match);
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
language plpgsql security definer set search_path = public
as $$
begin
  delete from matches where id = (select match_id from reports where id = report_id);
  delete from reports where id = report_id;
end $$;

-- Allowed even when suspended: deleting one's data is always a right.
create function public.delete_my_account() returns void
language sql security definer set search_path = public
as $$ delete from auth.users where id = auth.uid() $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Must stay after the blanket grant above.
revoke execute on function public.resolve_report(bigint) from authenticated;
```

- [ ] **Step 4: Run it, expect PASS**

Run: `bash lume/supabase/tests/run.sh`
Expected: three `ok`, exit 0.

- [ ] **Step 5: Prove a denial test can fail**

Temporarily remove `and public.chat_open(match_id)` from `messages_insert`, run, expect `FAIL chat_safety.test.sql`. Restore, run, expect `ok`.

- [ ] **Step 6: Commit**

```bash
git add lume/supabase
git commit -m "feat(lume-app): add opt-in chat, block, report and account deletion

<trailers>"
```

---

### Task 4: Photo storage policies

**Files:**
- Create: `lume/supabase/migrations/004_storage.sql`, `lume/supabase/tests/storage.test.sql`

**Interfaces:**
- Consumes: `public.is_active()`, `public.can_see(uuid)`, `public.has_match_with(uuid)`, `public.block(uuid)`.
- Produces: private bucket `fotos`; objects `{uid}/borrada.jpg` and `{uid}/nitida.jpg`.

- [ ] **Step 1: Write the failing test**

`lume/supabase/tests/storage.test.sql`:

```sql
-- Photos: own folder only, blurred for the deck, sharp only after a match.
select test.make_profile(test.new_user('ana@t'), 'Ana', 'mulher', '{homem}') as ana \gset
select test.make_profile(test.new_user('beto@t'), 'Beto', 'homem', '{mulher}') as beto \gset
select test.make_profile(test.new_user('caio@t'), 'Caio', 'homem', '{homem}') as caio \gset
select test.ok(exists (select 1 from storage.buckets where id = 'fotos' and not public), 'private bucket exists');

set role authenticated;
set request.jwt.claim.sub = :'ana';
insert into storage.objects (bucket_id, name) values ('fotos', :'ana' || '/borrada.jpg'), ('fotos', :'ana' || '/nitida.jpg');
select test.expect_error(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'fotos', :'beto' || '/borrada.jpg'), '42501', 'write into another folder');
select test.expect_error(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'fotos', :'ana' || '/outra.png'), '42501', 'unexpected file name');
select test.ok((select count(*) from storage.objects) = 2, 'owner reads own photos');
reset role;
insert into storage.objects (bucket_id, name) values ('fotos', :'beto' || '/borrada.jpg'), ('fotos', :'beto' || '/nitida.jpg');

set role authenticated;
set request.jwt.claim.sub = :'beto';
select test.ok((select array_agg(storage.filename(name)) from storage.objects where name like :'ana' || '/%') = '{borrada.jpg}', 'deck viewer reads only the blurred photo');
set request.jwt.claim.sub = :'caio';
select test.ok((select count(*) from storage.objects where name like :'ana' || '/%') = 0, 'no mutual interest reads nothing');
reset role;

select test.make_match(:'ana', :'beto') as m \gset
set role authenticated;
set request.jwt.claim.sub = :'beto';
select test.ok((select count(*) from storage.objects where name like :'ana' || '/%') = 2, 'match unlocks the sharp photo');
set request.jwt.claim.sub = :'ana';
select test.ok((select count(*) from storage.objects where name like :'beto' || '/%') = 2, 'both sides see sharp photos');
reset role;

update public.profiles set status = 'suspenso' where id = :'beto';
set role authenticated;
set request.jwt.claim.sub = :'beto';
select test.ok((select count(*) from storage.objects where name like :'ana' || '/%') = 0, 'suspended reads no photos of others');
select test.ok((select count(*) from storage.objects where name like :'beto' || '/%') = 2, 'suspended still reads own photos');
reset role;
update public.profiles set status = 'ativo' where id = :'beto';

set role authenticated;
set request.jwt.claim.sub = :'ana';
select public.block(:'beto');
set request.jwt.claim.sub = :'beto';
select test.ok((select count(*) from storage.objects where name like :'ana' || '/%') = 0, 'block hides both photos');
set request.jwt.claim.sub = :'ana';
delete from storage.objects where name = :'ana' || '/nitida.jpg';
delete from storage.objects where name = :'beto' || '/nitida.jpg';
reset role;
select test.ok(not exists (select 1 from storage.objects where name = :'ana' || '/nitida.jpg'), 'owner deletes own photo');
select test.ok(exists (select 1 from storage.objects where name = :'beto' || '/nitida.jpg'), 'cannot delete another person''s photo');

set role anon;
select test.ok((select count(*) from storage.objects) = 0, 'anon reads no photos');
reset role;
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `bash lume/supabase/tests/run.sh`
Expected: `FAIL storage.test.sql` (bucket missing); the other three `ok`.

- [ ] **Step 3: Write the migration**

`lume/supabase/migrations/004_storage.sql`:

```sql
-- Photos live in a private bucket, one folder per person. The sharp photo is
-- readable only after a match; the blurred one by whoever would see the card.

insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false)
on conflict (id) do nothing;

create policy fotos_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and storage.filename(name) in ('borrada.jpg', 'nitida.jpg')
              and public.is_active());

create policy fotos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos'
              and (storage.foldername(name))[1] = auth.uid()::text
              and storage.filename(name) in ('borrada.jpg', 'nitida.jpg')
              and public.is_active());

-- No is_active(): a suspended person can still delete their photos.
create policy fotos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy fotos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fotos' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (storage.filename(name) = 'borrada.jpg'
          and public.is_active()
          and (public.can_see(((storage.foldername(name))[1])::uuid)
               or public.has_match_with(((storage.foldername(name))[1])::uuid)))
      or (storage.filename(name) = 'nitida.jpg'
          and public.is_active()
          and public.has_match_with(((storage.foldername(name))[1])::uuid))
    )
  );
```

- [ ] **Step 4: Run it, expect PASS**

Run: `bash lume/supabase/tests/run.sh`
Expected: four `ok`, exit 0.

- [ ] **Step 5: Prove a denial test can fail**

Temporarily change the `nitida.jpg` branch of `fotos_select` to use `public.can_see(...)` instead of `public.has_match_with(...)`, run, expect `FAIL storage.test.sql`. Restore, run, expect `ok`.

- [ ] **Step 6: Commit**

```bash
git add lume/supabase
git commit -m "feat(lume-app): add private photo bucket with match-gated sharp photos

<trailers>"
```

---

### Task 5: Report e-mail Edge Function

**Files:**
- Create: `lume/supabase/functions/avisar-denuncia/handler.ts`, `lume/supabase/functions/avisar-denuncia/index.ts`, `lume/supabase/functions/avisar-denuncia/handler.test.mjs`
- Modify: `lume/package.json`

**Interfaces:**
- Produces: `handle(req: Request, env: Env, send?: typeof fetch): Promise<Response>`; exported constants `SUBJECT`, `TEXT`.

- [ ] **Step 1: Write the failing test**

`lume/supabase/functions/avisar-denuncia/handler.test.mjs`:

```js
// Runs on Node with type stripping: node --experimental-strip-types handler.test.mjs
import assert from 'node:assert/strict';
import { handle, SUBJECT, TEXT } from './handler.ts';

const env = { RESEND_API_KEY: 'chave', ADMIN_EMAIL: 'dono@exemplo.com', WEBHOOK_SECRET: 's3cr3t' };

function spy(ok = true) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: ok ? 200 : 500 }); };
  f.calls = calls;
  return f;
}
const request = (secret, method = 'POST') => new Request('http://localhost/', {
  method,
  headers: secret ? { 'x-webhook-secret': secret } : {},
  body: method === 'POST'
    ? JSON.stringify({ type: 'INSERT', record: { reason: 'MOTIVO-SECRETO', reporter: 'REPORTER-ID-XYZ' } })
    : undefined,
});

let s = spy();
assert.equal((await handle(request('errado'), env, s)).status, 401);
assert.equal((await handle(request(null), env, s)).status, 401);
assert.equal((await handle(request('s3cr3t'), { ...env, WEBHOOK_SECRET: '' }, s)).status, 401);
assert.equal((await handle(request('s3cr3t', 'GET'), env, s)).status, 405);
assert.equal(s.calls.length, 0, 'nothing is sent without the right secret and method');

s = spy();
const ok = await handle(request('s3cr3t'), env, s);
assert.equal(ok.status, 200);
assert.equal(s.calls.length, 1);
assert.equal(s.calls[0].url, 'https://api.resend.com/emails');
assert.equal(s.calls[0].init.headers.Authorization, 'Bearer chave');
const body = JSON.parse(s.calls[0].init.body);
assert.deepEqual(body.to, ['dono@exemplo.com']);
assert.equal(body.subject, SUBJECT);
assert.equal(body.text, TEXT);
assert.equal(SUBJECT, 'Nova denúncia no Lume');
assert.equal(TEXT, 'Nova denúncia no Lume. Abra o painel do Supabase.');
assert.ok(!s.calls[0].init.body.includes('MOTIVO-SECRETO'), 'reason must not leave the database');
assert.ok(!s.calls[0].init.body.includes('REPORTER-ID-XYZ'), 'ids must not leave the database');

assert.equal((await handle(request('s3cr3t'), env, spy(false))).status, 502);

console.log('avisar-denuncia: all assertions passed');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `cd lume && node --experimental-strip-types supabase/functions/avisar-denuncia/handler.test.mjs`
Expected: FAIL, `Cannot find module` for `handler.ts`.

- [ ] **Step 3: Write the handler and entry point**

`lume/supabase/functions/avisar-denuncia/handler.ts`:

```ts
// Tells the owner a report arrived. The e-mail carries no names, reasons or
// messages: the owner reads those in the Supabase dashboard.
export type Env = { RESEND_API_KEY: string; ADMIN_EMAIL: string; WEBHOOK_SECRET: string };

export const SUBJECT = 'Nova denúncia no Lume';
export const TEXT = 'Nova denúncia no Lume. Abra o painel do Supabase.';

export async function handle(req: Request, env: Env, send: typeof fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!env.WEBHOOK_SECRET || req.headers.get('x-webhook-secret') !== env.WEBHOOK_SECRET) {
    return new Response('unauthorized', { status: 401 });
  }
  // The webhook body is deliberately never read.
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Lume <onboarding@resend.dev>',
      to: [env.ADMIN_EMAIL],
      subject: SUBJECT,
      text: TEXT,
    }),
  });
  return res.ok ? new Response('ok') : new Response('send failed', { status: 502 });
}
```

`lume/supabase/functions/avisar-denuncia/index.ts`:

```ts
import { handle } from './handler.ts';

Deno.serve((req) =>
  handle(req, {
    RESEND_API_KEY: Deno.env.get('RESEND_API_KEY') ?? '',
    ADMIN_EMAIL: Deno.env.get('ADMIN_EMAIL') ?? '',
    WEBHOOK_SECRET: Deno.env.get('WEBHOOK_SECRET') ?? '',
  })
);
```

- [ ] **Step 4: Run it, expect PASS**

Run: `cd lume && node --experimental-strip-types supabase/functions/avisar-denuncia/handler.test.mjs`
Expected: `avisar-denuncia: all assertions passed`.

- [ ] **Step 5: Add the script and commit**

In `lume/package.json` scripts add `"test:fn": "node --experimental-strip-types supabase/functions/avisar-denuncia/handler.test.mjs"`.

```bash
git add lume/supabase/functions lume/package.json
git commit -m "feat(lume-app): add content-free report e-mail edge function

<trailers>"
```

---

### Task 6: App shell, router, login and consent

**Files:**
- Create: `lume/app/index.html`, `lume/app/style.css`, `lume/app/config.js`, `lume/app/manifest.webmanifest`, `lume/app/vendor/supabase.js`, `lume/app/js/main.js`, `lume/app/js/ui.js`, `lume/app/js/api.js`, `lume/app/js/entrar.js`, `lume/app/js/consentimento.js`, `lume/app/js/perfil.js`, `lume/app/js/descobrir.js`, `lume/app/js/matches.js`, `lume/app/js/conversa.js`, `lume/app/js/conta.js`, `lume/tests/app/harness.mjs`, `lume/tests/app/fake-api.js`, `lume/tests/app-shell.test.mjs`
- Modify: `lume/package.json`

**Interfaces:**
- Produces: the `api.js` contract (table at the top of this plan); screen module contract — every `js/<screen>.js` exports `init(ctx)` (called once, binds listeners) and `show(ctx, param)` (called on each visit). `ctx = { api, state, go(hash), reloadProfile(), route() }`; `state = { userId, profile, consentiu, flash, cleanup }`. `ui.js` exports `NAO_FOI`, `showScreen(name)`, `aviso(text)`, `limparAviso()`. Harness exports `ORIGIN`, `PERFIL`, `openApp(opts)`, `scenario(name, opts, fn)`, `screen(page, name)`, `calls(page)`, `expectAviso(page, text)`. Fake exposes `window.__FAKE` with `calls`, `state`, `push(matchId, msg)`, `status(matchId, s)`.
- Later tasks replace the bodies of `perfil.js`, `descobrir.js`, `matches.js`, `conversa.js`, `conta.js`. In this task those five are minimal modules: `export function init() {}` and `export function show() {}`.

- [ ] **Step 1: Vendor supabase-js**

```bash
tmp="$(mktemp -d)" && cd "$tmp" && npm init -y >/dev/null \
  && npm i --no-audit --no-fund @supabase/supabase-js@2.116.0 esbuild@0.25.10 >/dev/null \
  && echo "export { createClient } from '@supabase/supabase-js'" > entry.js \
  && mkdir -p /home/user/ideias/lume/app/vendor \
  && npx esbuild entry.js --bundle --format=esm --minify --platform=browser \
       --banner:js='/* @supabase/supabase-js 2.116.0, bundled with esbuild 0.25.10 */' \
       --outfile=/home/user/ideias/lume/app/vendor/supabase.js \
  && cd - >/dev/null && rm -rf "$tmp"
```

Check: `head -c 80 lume/app/vendor/supabase.js` shows the banner; `grep -c "export{" lume/app/vendor/supabase.js` is at least 1.

- [ ] **Step 2: Write the harness and the fake**

`lume/tests/app/harness.mjs`:

```js
// Opens lume/app on a routed origin. https:// makes the page a secure
// context (crypto.subtle, like production); nothing goes to the network.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LUME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(LUME, 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json' };
const TEST_CONFIG = "window.LUME_SUPABASE_URL = 'https://teste.supabase.co'\nwindow.LUME_SUPABASE_ANON_KEY = 'chave-anon-de-teste'\n";

export const ORIGIN = 'https://lume.test';
export const PERFIL = {
  id: 'u-ana', nickname: 'Ana', birth_year: 1995, gender: 'mulher', interested_in: ['homem'],
  answer_trust: 'Confio devagar.', answer_conversation: 'Uma na praia.', answer_sunday: 'Café e livro.',
  has_photo: true, status: 'ativo',
};

export async function openApp({ state = {}, configured = true, realApi = false, hash = '', bypassCSP = false } = {}) {
  const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROMIUM || undefined });
  const context = await browser.newContext({ bypassCSP });
  const page = await context.newPage();
  const requests = [];
  const errors = [];
  page.on('request', r => requests.push(r.url()));
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (rel === 'config.js' && configured) {
      return route.fulfill({ contentType: 'text/javascript', body: TEST_CONFIG });
    }
    const file = rel === 'js/api.js' && !realApi
      ? path.join(LUME, 'tests/app/fake-api.js')
      : path.join(APP, rel);
    try {
      await route.fulfill({ contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body: await readFile(file) });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  await page.addInitScript(s => { window.__FAKE_STATE = s; }, state);
  await page.goto(ORIGIN + '/' + hash);
  return { browser, context, page, requests, errors };
}

export async function scenario(name, opts, fn) {
  const app = await openApp(opts);
  try {
    await fn(app);
    assert.deepEqual(app.errors, [], 'uncaught page errors');
  } catch (e) {
    e.message = `${name}: ${e.message}`;
    throw e;
  } finally {
    await app.browser.close();
  }
}

export async function screen(page, name) {
  await page.waitForSelector(`#tela-${name}:not([hidden])`, { timeout: 3000 });
  const visible = await page.$$eval('main > section', s => s.filter(x => !x.hidden).map(x => x.id));
  assert.deepEqual(visible, [`tela-${name}`], 'exactly one screen is visible');
}

export const calls = page => page.evaluate(() => window.__FAKE.calls);

export async function expectAviso(page, text) {
  await page.waitForFunction(t => {
    const a = document.querySelector('#aviso');
    return !a.hidden && a.textContent === t;
  }, text, { timeout: 3000 });
}
```

`lume/tests/app/fake-api.js`:

```js
// In-memory stand-in for app/js/api.js. Same exports, same shapes.
// Tests seed window.__FAKE_STATE and read window.__FAKE.calls.
const F = (window.__FAKE = { calls: [] });
F.state = Object.assign(
  { userId: 'u-ana', profile: null, deck: [], matches: [], messages: {}, fail: {} },
  structuredClone(window.__FAKE_STATE || {}),
);
const decided = new Set();
const onMessage = {};
const onStatus = {};
const signedOut = [];
const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
  c => c.charCodeAt(0),
);

function rec(name, ...args) {
  F.calls.push([name, ...args]);
  if (F.state.fail[name]) throw new Error(F.state.fail[name]);
}

F.push = (matchId, msg) => {
  (F.state.messages[matchId] ??= []).push(msg);
  onMessage[matchId]?.(msg);
};
F.status = (matchId, s) => onStatus[matchId]?.(s);

export async function sendLink(email) { rec('sendLink', email); }
export async function getUserId() { return F.state.userId; }
export function onSignedOut(cb) { signedOut.push(cb); }
export async function signOut() {
  rec('signOut');
  F.state.userId = null;
  signedOut.forEach(cb => cb());
}
export async function getMyProfile() { rec('getMyProfile'); return F.state.profile ? structuredClone(F.state.profile) : null; }
export async function saveProfile(fields, isNew) {
  rec('saveProfile', fields, isNew);
  F.state.profile = { id: F.state.userId, status: 'ativo', has_photo: false, ...(F.state.profile || {}), ...fields };
}
export async function uploadPhotos({ sharp, blur }) {
  rec('uploadPhotos', { sharpType: sharp.type, blurType: blur.type });
  F.state.profile.has_photo = true;
}
export async function photoUrl(userId, kind) {
  rec('photoUrl', userId, kind);
  return URL.createObjectURL(new Blob([PNG], { type: 'image/png' }));
}
export async function deck() { rec('deck'); return F.state.deck.filter(c => !decided.has(c.id)).slice(0, 5); }
export async function like(id) { rec('like', id); decided.add(id); }
export async function pass(id) { rec('pass', id); decided.add(id); }
export async function myMatches() {
  rec('myMatches');
  return F.state.matches.map(({ other_wants, ...m }) => structuredClone(m));
}
export async function wantToChat(matchId) {
  rec('wantToChat', matchId);
  const m = F.state.matches.find(x => x.match_id === matchId);
  m.i_want_chat = true;
  if (m.other_wants) m.chat_open = true;
}
export async function messages(matchId, afterId = 0) {
  rec('messages', matchId, afterId);
  return (F.state.messages[matchId] || []).filter(m => m.id > afterId);
}
export async function send(matchId, body) {
  rec('send', matchId, body);
  const list = (F.state.messages[matchId] ??= []);
  list.push({ id: (list.at(-1)?.id ?? 0) + 1, match_id: matchId, sender: F.state.userId, body, created_at: new Date().toISOString() });
}
export function subscribe(matchId, msgCb, statusCb) {
  rec('subscribe', matchId);
  onMessage[matchId] = msgCb;
  onStatus[matchId] = statusCb;
  setTimeout(() => statusCb('SUBSCRIBED'));
  return () => {
    rec('unsubscribe', matchId);
    delete onMessage[matchId];
    delete onStatus[matchId];
  };
}
export async function block(userId) { rec('block', userId); F.state.matches = F.state.matches.filter(m => m.user_id !== userId); }
export async function report(matchId, reason) { rec('report', matchId, reason); F.state.matches = F.state.matches.filter(m => m.match_id !== matchId); }
export async function touch() { rec('touch'); }
export async function deleteAccount() { rec('deleteAccount'); F.state.profile = null; await signOut(); }
```

- [ ] **Step 3: Write the failing shell test**

`lume/tests/app-shell.test.mjs`:

```js
// lume/tests/app-shell.test.mjs — config guard, routing, login, consent, offline.
import assert from 'node:assert/strict';
import { scenario, screen, calls, PERFIL, ORIGIN } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';

await scenario('unconfigured app makes no backend call', { configured: false }, async ({ page, requests }) => {
  await screen(page, 'config');
  assert.match(await page.textContent('#tela-config'), /Este app ainda não está configurado\./);
  assert.ok(!requests.some(u => u.endsWith('/js/api.js')), 'api.js must not load');
});

await scenario('signed out shows login', { state: { userId: null } }, async ({ page }) => {
  await screen(page, 'entrar');
  assert.equal(await page.isVisible('#nav'), false);
  await page.fill('#entrar-email', 'nao-e-email');
  await page.click('#form-entrar button');
  assert.equal(await page.textContent('#entrar-status'), 'Digite um e-mail válido.');
  assert.equal((await calls(page)).filter(c => c[0] === 'sendLink').length, 0);
  await page.fill('#entrar-email', 'ana@exemplo.com');
  await page.click('#form-entrar button');
  await page.waitForFunction(() => document.querySelector('#entrar-status').textContent.startsWith('Se esse'));
  assert.equal(await page.textContent('#entrar-status'), 'Se esse e-mail foi convidado, o link chega em instantes.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'sendLink'), [['sendLink', 'ana@exemplo.com']]);
});

await scenario('login failure stays generic', { state: { userId: null, fail: { sendLink: 'rede' } } }, async ({ page }) => {
  await screen(page, 'entrar');
  await page.fill('#entrar-email', 'ana@exemplo.com');
  await page.click('#form-entrar button');
  await page.waitForFunction(t => document.querySelector('#entrar-status').textContent === t, NAO_FOI);
});

await scenario('consent comes before any write', { state: { profile: null } }, async ({ page }) => {
  await screen(page, 'consentimento');
  assert.ok(!(await calls(page)).some(c => c[0] === 'saveProfile' || c[0] === 'uploadPhotos'));
  await page.click('#consentir');
  await screen(page, 'perfil');
});

await scenario('refusing consent signs out', { state: { profile: null } }, async ({ page }) => {
  await screen(page, 'consentimento');
  await page.click('#recusar');
  await screen(page, 'entrar');
  assert.ok((await calls(page)).some(c => c[0] === 'signOut'));
});

await scenario('suspended account', { state: { profile: { ...PERFIL, status: 'suspenso' } } }, async ({ page }) => {
  await screen(page, 'suspensa');
  assert.equal(await page.isVisible('#nav'), false);
});

await scenario('profile without photo stays on perfil', { state: { profile: { ...PERFIL, has_photo: false } } }, async ({ page }) => {
  await screen(page, 'perfil');
  await page.evaluate(() => { location.hash = '#descobrir'; });
  await screen(page, 'perfil');
  assert.equal(await page.isVisible('#nav'), false);
});

await scenario('complete profile lands on descobrir', { state: { profile: PERFIL } }, async ({ page, requests }) => {
  await screen(page, 'descobrir');
  assert.equal(await page.isVisible('#nav'), true);
  await page.click('nav a[href="#conta"]');
  await screen(page, 'conta');
  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  assert.ok((await calls(page)).some(c => c[0] === 'touch'));
  const foreign = requests.filter(u => !u.startsWith(ORIGIN + '/') && !u.startsWith('blob:'));
  assert.deepEqual(foreign, [], 'no request leaves the app origin');
});

await scenario('offline banner', { state: { profile: PERFIL } }, async ({ page, context }) => {
  await screen(page, 'descobrir');
  assert.equal(await page.isVisible('#offline'), false);
  await context.setOffline(true);
  await page.waitForSelector('#offline:not([hidden])');
  assert.equal(await page.textContent('#offline'), 'Você está sem internet.');
  await context.setOffline(false);
  await page.waitForSelector('#offline', { state: 'hidden' });
});

console.log('app-shell: all assertions passed');
```

- [ ] **Step 4: Run it, expect FAIL**

Run: `cd lume && node tests/app-shell.test.mjs`
Expected: FAIL on the first scenario — `#tela-config` never appears (no `index.html` yet; the route answers 404).

- [ ] **Step 5: Write the page, styles, config and manifest**

`lume/app/config.js`:

```js
// Fill in from Supabase: Project Settings → API. The anon key is public by
// design; never put the service_role key here.
window.LUME_SUPABASE_URL = 'https://SEU-PROJETO-AQUI.supabase.co'
window.LUME_SUPABASE_ANON_KEY = 'SUA-CHAVE-ANON-AQUI'
```

`lume/app/manifest.webmanifest`:

```json
{
  "name": "Lume",
  "short_name": "Lume",
  "start_url": ".",
  "display": "standalone",
  "lang": "pt-BR",
  "background_color": "#FBFAF7",
  "theme_color": "#7D2E40"
}
```

`lume/app/index.html`:

```html
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co wss://*.supabase.co; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="theme-color" content="#7D2E40">
<title>Lume</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="stylesheet" href="style.css">
<script src="config.js"></script>
<script type="module" src="js/main.js"></script>
</head>
<body>
<div id="offline" class="faixa" role="status" hidden>Você está sem internet.</div>
<p id="aviso" class="faixa" role="alert" hidden></p>
<nav id="nav" aria-label="Principal" hidden>
  <a href="#descobrir">Descobrir</a>
  <a href="#matches">Matches</a>
  <a href="#conta">Conta</a>
</nav>
<main>
  <section id="tela-config" hidden>
    <h1>Lume</h1>
    <p>Este app ainda não está configurado.</p>
  </section>

  <section id="tela-entrar" hidden>
    <h1>Entrar no Lume</h1>
    <p>O Lume é só para convidados. Digite o e-mail em que você recebeu o convite e enviamos um link de acesso.</p>
    <form id="form-entrar" novalidate>
      <label for="entrar-email">E-mail</label>
      <input id="entrar-email" name="email" type="email" autocomplete="email" required>
      <button type="submit">Enviar link</button>
    </form>
    <p id="entrar-status" role="status"></p>
  </section>

  <section id="tela-consentimento" hidden>
    <h1>Antes de começar</h1>
    <p>Para funcionar, o Lume guarda seu gênero, por quem você se interessa, suas fotos e suas conversas. São dados sensíveis.</p>
    <p>Eles servem só para mostrar você a pessoas compatíveis e conectar vocês dentro do Lume. Ficam guardados num serviço que pode operar fora do Brasil.</p>
    <p>Quem responde por esses dados é o responsável pelo Lume. Você pode apagar tudo a qualquer momento, na tela Conta.</p>
    <button id="consentir" type="button">Concordo</button>
    <button id="recusar" type="button" class="secundario">Não concordo</button>
  </section>

  <section id="tela-perfil" hidden>
    <h1>Seu perfil</h1>
    <form id="form-perfil" novalidate>
      <label for="nickname">Apelido</label>
      <input id="nickname" name="nickname" maxlength="30" autocomplete="nickname" required>
      <label for="birth_year">Ano de nascimento</label>
      <input id="birth_year" name="birth_year" type="number" inputmode="numeric" required>
      <fieldset>
        <legend>Seu gênero</legend>
        <label><input type="radio" name="gender" value="mulher"> Mulher</label>
        <label><input type="radio" name="gender" value="homem"> Homem</label>
        <label><input type="radio" name="gender" value="nao_binaria"> Pessoa não binária</label>
      </fieldset>
      <fieldset>
        <legend>Você se interessa por</legend>
        <label><input type="checkbox" name="interested_in" value="mulher"> Mulheres</label>
        <label><input type="checkbox" name="interested_in" value="homem"> Homens</label>
        <label><input type="checkbox" name="interested_in" value="nao_binaria"> Pessoas não binárias</label>
      </fieldset>
      <label for="answer_trust">O que faz você confiar em alguém?</label>
      <textarea id="answer_trust" name="answer_trust" maxlength="280" rows="3" required></textarea>
      <label for="answer_conversation">Uma conversa que você não esqueceu</label>
      <textarea id="answer_conversation" name="answer_conversation" maxlength="280" rows="3" required></textarea>
      <label for="answer_sunday">Como é um domingo bom</label>
      <textarea id="answer_sunday" name="answer_sunday" maxlength="280" rows="3" required></textarea>
      <label for="foto">Foto</label>
      <p id="foto-ajuda" class="ajuda">Antes do match, as pessoas veem só uma versão borrada.</p>
      <input id="foto" name="foto" type="file" accept="image/*" aria-describedby="foto-ajuda">
      <img id="previa-borrada" alt="Prévia da sua foto borrada" width="160" height="160" hidden>
      <button type="submit">Salvar</button>
    </form>
  </section>

  <section id="tela-descobrir" hidden>
    <h1>Descobrir</h1>
    <article id="card" hidden>
      <img id="card-foto" alt="Foto borrada" width="240" height="240">
      <h2 id="card-nome"></h2>
      <dl>
        <dt>O que faz você confiar em alguém?</dt><dd id="card-trust"></dd>
        <dt>Uma conversa que você não esqueceu</dt><dd id="card-conversation"></dd>
        <dt>Como é um domingo bom</dt><dd id="card-sunday"></dd>
      </dl>
      <div class="acoes">
        <button id="passar" type="button" class="secundario">Passar</button>
        <button id="curtir" type="button">Curtir</button>
      </div>
    </article>
    <p id="deck-vazio" hidden>Por enquanto é só. Volte depois.</p>
  </section>

  <section id="tela-matches" hidden>
    <h1>Matches</h1>
    <ul id="lista-matches"></ul>
    <p id="matches-vazio" hidden>Nenhum match ainda.</p>
  </section>

  <section id="tela-conversa" hidden>
    <h1 id="conversa-nome">Conversa</h1>
    <ol id="mensagens" aria-live="polite"></ol>
    <form id="form-mensagem" novalidate>
      <label for="texto">Mensagem</label>
      <textarea id="texto" name="texto" maxlength="1000" rows="2" required></textarea>
      <button type="submit">Enviar</button>
    </form>
    <div class="acoes">
      <button id="bloquear" type="button" class="secundario">Bloquear</button>
      <button id="denunciar" type="button" class="secundario">Denunciar</button>
    </div>
    <form id="form-denuncia" novalidate hidden>
      <label for="motivo">O que aconteceu?</label>
      <textarea id="motivo" name="motivo" maxlength="500" rows="3" required></textarea>
      <button type="submit">Enviar denúncia</button>
    </form>
  </section>

  <section id="tela-conta" hidden>
    <h1>Conta</h1>
    <p><a href="#perfil">Editar perfil</a></p>
    <button type="button" class="sair secundario">Sair</button>
    <h2>Apagar minha conta</h2>
    <p>Isso apaga na hora seu perfil, suas fotos, curtidas, matches e conversas. Não tem volta.</p>
    <form id="form-apagar" novalidate>
      <label for="confirmacao">Digite apagar para confirmar</label>
      <input id="confirmacao" name="confirmacao" autocomplete="off">
      <button type="submit">Apagar minha conta</button>
    </form>
  </section>

  <section id="tela-suspensa" hidden>
    <h1>Sua conta está suspensa.</h1>
    <button type="button" class="sair secundario">Sair</button>
  </section>
</main>
</body>
</html>
```

`lume/app/style.css`:

```css
:root {
  --base: #FBFAF7;
  --ink: #1C1A17;
  --ink-2: #57514A;
  --accent: #7D2E40;
  --line: #D9D4CC;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--base);
  color: var(--ink);
  font: 1rem/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
[hidden] { display: none !important; }
main { max-width: 34rem; margin: 0 auto; padding: 1rem 1rem 4rem; }
h1, h2 { font-family: Georgia, "Times New Roman", serif; line-height: 1.2; }
h1:focus { outline: none; }
a { color: var(--accent); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

label, legend { display: block; font-weight: 600; margin-top: 1rem; }
fieldset { border: 0; padding: 0; margin: 0; }
fieldset label { font-weight: 400; margin-top: .5rem; }
input:not([type=radio]):not([type=checkbox]), textarea {
  width: 100%;
  font: inherit;
  padding: .6rem .75rem;
  border: 1px solid var(--ink-2);
  border-radius: 4px;
  background: #fff;
  color: var(--ink);
}
input[type=radio], input[type=checkbox] {
  width: 1.25rem;
  height: 1.25rem;
  vertical-align: middle;
  accent-color: var(--accent);
}
button {
  font: inherit;
  font-weight: 600;
  margin-top: 1rem;
  padding: .7rem 1.2rem;
  border: 2px solid var(--accent);
  border-radius: 4px;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
}
button.secundario { background: transparent; color: var(--accent); }
button:disabled { opacity: .6; cursor: default; }
.ajuda { color: var(--ink-2); font-size: .9rem; margin: .25rem 0; }
.acoes { display: flex; gap: .75rem; }

.faixa { margin: 0; padding: .75rem 1rem; text-align: center; background: var(--ink); color: var(--base); }
#aviso { background: var(--accent); color: #fff; }
nav { display: flex; justify-content: center; gap: 1.5rem; padding: .75rem; border-bottom: 1px solid var(--line); }
nav a { font-weight: 600; text-decoration: none; }

#card img, #lista-matches img, #previa-borrada {
  display: block;
  border-radius: 8px;
  object-fit: cover;
  background: var(--line);
}
#card img { width: 100%; height: auto; aspect-ratio: 1; }
dt { font-weight: 600; color: var(--ink-2); margin-top: .75rem; }
dd { margin: 0; }

#lista-matches { list-style: none; padding: 0; }
#lista-matches li {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: .25rem 1rem;
  align-items: center;
  padding: 1rem 0;
  border-bottom: 1px solid var(--line);
}
#lista-matches li img { grid-row: span 2; }
#lista-matches li p, #lista-matches li button { margin: 0; }

#mensagens { list-style: none; padding: 0; display: flex; flex-direction: column; gap: .5rem; }
#mensagens li {
  max-width: 80%;
  padding: .5rem .75rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
#mensagens li.minha { align-self: flex-end; background: var(--accent); border-color: var(--accent); color: #fff; }
.quem {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
```

- [ ] **Step 6: Write `ui.js`, `api.js`, `main.js`, `entrar.js`, `consentimento.js` and the five minimal screen modules**

`lume/app/js/ui.js`:

```js
export const NAO_FOI = 'Não foi possível fazer isso agora.';

export function showScreen(name) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== `tela-${name}`;
  const h = document.querySelector(`#tela-${name} h1`);
  if (h) {
    h.tabIndex = -1;
    h.focus();
  }
}

export function aviso(text) {
  const el = document.getElementById('aviso');
  el.textContent = text;
  el.hidden = false;
}

export function limparAviso() {
  const el = document.getElementById('aviso');
  el.textContent = '';
  el.hidden = true;
}
```

`lume/app/js/api.js`:

```js
// The only module that talks to Supabase. Every permission is enforced by the
// database; this file just calls it. tests/app/fake-api.js mirrors its exports.
import { createClient } from '../vendor/supabase.js';

const client = createClient(window.LUME_SUPABASE_URL, window.LUME_SUPABASE_ANON_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
});
const FOTOS = 'fotos';

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}
const rpc = async (fn, args) => check(await client.rpc(fn, args));

export async function getUserId() {
  const { data } = await client.auth.getSession();
  return data.session?.user.id ?? null;
}

// Never reveals whether an e-mail was invited: only a network failure rejects.
export async function sendLink(email) {
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
  });
  if (error && !error.status) throw new Error(error.message);
}

export function onSignedOut(cb) {
  client.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') cb(); });
}

export async function signOut() {
  await client.auth.signOut({ scope: 'local' });
}

export async function getMyProfile() {
  return check(await client.from('profiles').select('*').eq('id', await getUserId()).maybeSingle());
}

export async function saveProfile(fields, isNew) {
  const id = await getUserId();
  const { error } = isNew
    ? await client.from('profiles').insert({ id, ...fields })
    : await client.from('profiles').update(fields).eq('id', id);
  if (error) throw new Error(error.message.includes('lume_lotado') ? 'lotado' : error.message);
}

export async function uploadPhotos({ sharp, blur }) {
  const id = await getUserId();
  for (const [name, blob] of [['nitida', sharp], ['borrada', blur]]) {
    check(await client.storage.from(FOTOS).upload(`${id}/${name}.jpg`, blob, { upsert: true, contentType: 'image/jpeg' }));
  }
  check(await client.from('profiles').update({ has_photo: true }).eq('id', id));
}

export async function photoUrl(userId, kind) {
  const { data, error } = await client.storage.from(FOTOS).createSignedUrl(`${userId}/${kind}.jpg`, 60);
  return error ? null : data.signedUrl;
}

export const deck = () => rpc('deck');
export const myMatches = () => rpc('my_matches');
export const wantToChat = matchId => rpc('want_to_chat', { target_match: matchId });
export const block = userId => rpc('block', { target: userId });
export const report = (matchId, reason) => rpc('report', { target_match: matchId, reason });
export const touch = () => rpc('touch');

export async function like(id) {
  check(await client.from('likes').insert({ from_user: await getUserId(), to_user: id }));
}

export async function pass(id) {
  check(await client.from('passes').insert({ from_user: await getUserId(), to_user: id }));
}

export async function messages(matchId, afterId = 0) {
  return check(await client.from('messages')
    .select('id, match_id, sender, body, created_at')
    .eq('match_id', matchId)
    .gt('id', afterId)
    .order('id'));
}

export async function send(matchId, body) {
  check(await client.from('messages').insert({ match_id: matchId, body }));
}

export function subscribe(matchId, onMessage, onStatus) {
  const channel = client.channel(`conversa-${matchId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${matchId}` },
      payload => onMessage(payload.new))
    .subscribe(status => onStatus(status));
  return () => { client.removeChannel(channel); };
}

export async function deleteAccount() {
  const id = await getUserId();
  check(await client.storage.from(FOTOS).remove([`${id}/borrada.jpg`, `${id}/nitida.jpg`]));
  await rpc('delete_my_account');
  await client.auth.signOut({ scope: 'local' }).catch(() => {});
}
```

`lume/app/js/main.js`:

```js
import { showScreen, aviso, limparAviso, NAO_FOI } from './ui.js';
import * as entrar from './entrar.js';
import * as consentimento from './consentimento.js';
import * as perfil from './perfil.js';
import * as descobrir from './descobrir.js';
import * as matches from './matches.js';
import * as conversa from './conversa.js';
import * as conta from './conta.js';

const telas = { entrar, consentimento, perfil, descobrir, matches, conversa, conta };
const ROTAS = ['descobrir', 'matches', 'conversa', 'conta', 'perfil'];

const configurado = [window.LUME_SUPABASE_URL, window.LUME_SUPABASE_ANON_KEY]
  .every(v => typeof v === 'string' && v !== '' && !v.includes('AQUI'));

if (configurado) start();
else showScreen('config');

async function start() {
  // Loaded only when configured, so a placeholder config makes no request.
  const api = await import('./api.js');
  const state = { userId: null, profile: undefined, consentiu: false, flash: null, cleanup: null };
  const ctx = {
    api,
    state,
    go(hash) {
      if (location.hash === hash) route();
      else location.hash = hash;
    },
    async reloadProfile() { state.profile = await api.getMyProfile(); },
    route,
  };

  for (const t of Object.values(telas)) t.init(ctx);

  const offline = document.getElementById('offline');
  offline.hidden = navigator.onLine;
  window.addEventListener('offline', () => { offline.hidden = false; });
  window.addEventListener('online', () => { offline.hidden = true; });
  window.addEventListener('hashchange', route);
  api.onSignedOut(() => {
    state.userId = null;
    state.profile = undefined;
    state.consentiu = false;
    route();
  });
  route();

  async function route() {
    state.cleanup?.();
    state.cleanup = null;
    limparAviso();
    try {
      state.userId = await api.getUserId();
      if (!state.userId) return render('entrar');
      if (state.profile === undefined) {
        state.profile = await api.getMyProfile();
        api.touch().catch(console.error);
      }
      const p = state.profile;
      if (p?.status === 'suspenso') return render('suspensa');
      if (!p) return render(state.consentiu ? 'perfil' : 'consentimento');
      if (!p.has_photo) return render('perfil');
      const [name, param] = location.hash.slice(1).split('/');
      return render(ROTAS.includes(name) ? name : 'descobrir', param);
    } catch (e) {
      console.error(e);
      aviso(NAO_FOI);
    }
  }

  function render(name, param) {
    const p = state.profile;
    document.getElementById('nav').hidden = !(p && p.has_photo && p.status === 'ativo');
    showScreen(name);
    if (state.flash) {
      aviso(state.flash);
      state.flash = null;
    }
    telas[name]?.show(ctx, param);
  }
}
```

`lume/app/js/entrar.js`:

```js
import { NAO_FOI } from './ui.js';

export function init(ctx) {
  const form = document.getElementById('form-entrar');
  const status = document.getElementById('entrar-status');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = 'Digite um e-mail válido.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await ctx.api.sendLink(email);
      status.textContent = 'Se esse e-mail foi convidado, o link chega em instantes.';
    } catch (err) {
      console.error(err);
      status.textContent = NAO_FOI;
    } finally {
      button.disabled = false;
    }
  });
}

export function show() {}
```

`lume/app/js/consentimento.js`:

```js
// Consent lives in memory until the first profile save, which records
// consented_at in the database. Nothing is written before that.
export function init(ctx) {
  document.getElementById('consentir').addEventListener('click', () => {
    ctx.state.consentiu = true;
    ctx.go('#perfil');
  });
  document.getElementById('recusar').addEventListener('click', () => ctx.api.signOut());
}

export function show() {}
```

`lume/app/js/perfil.js`, `lume/app/js/descobrir.js`, `lume/app/js/matches.js`, `lume/app/js/conversa.js`, `lume/app/js/conta.js` — each, for now:

```js
export function init() {}
export function show() {}
```

- [ ] **Step 7: Run it, expect PASS**

Run: `cd lume && node tests/app-shell.test.mjs`
Expected: `app-shell: all assertions passed`.

- [ ] **Step 8: Add the script and commit**

In `lume/package.json` scripts add `"test:app": "node tests/app-shell.test.mjs"`.

```bash
git add lume/app lume/tests/app lume/tests/app-shell.test.mjs lume/package.json
git commit -m "feat(lume-app): add app shell with config guard, login and consent

<trailers>"
```

---

### Task 7: Profile screen and photo preparation

**Files:**
- Create: `lume/app/js/photo.js`, `lume/tests/app-photo.test.mjs`, `lume/tests/app-perfil.test.mjs`
- Modify: `lume/app/js/perfil.js` (replace the minimal module), `lume/package.json`

**Interfaces:**
- Consumes: `ctx.api.saveProfile`, `ctx.api.uploadPhotos`, `ctx.reloadProfile`, `ctx.go`, `ui.js`.
- Produces: `photo.js` exports `SHARP_MAX = 1080`, `BLUR_BASE = 24`, `BLUR_OUT = 480`, `prepare(file: Blob) → Promise<{ sharp: Blob, blur: Blob }>` (both `image/jpeg`).

- [ ] **Step 1: Write the failing photo test**

`lume/tests/app-photo.test.mjs`:

```js
// lume/tests/app-photo.test.mjs — re-encoding strips EXIF; the blurred file keeps no detail.
import assert from 'node:assert/strict';
import { openApp } from './app/harness.mjs';

const { browser, page } = await openApp({ state: { userId: null } });
try {
  const r = await page.evaluate(async () => {
    const { prepare } = await import(new URL('js/photo.js', location.href));
    function checker(w, h, sq) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      for (let y = 0; y < h; y += sq) for (let x = 0; x < w; x += sq) {
        g.fillStyle = ((x / sq + y / sq) % 2) ? '#000' : '#fff';
        g.fillRect(x, y, sq, sq);
      }
      return c;
    }
    const toBlob = (c, type) => new Promise(ok => c.toBlob(ok, type));
    async function stats(blob) {
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; n++; }
      return { w: c.width, h: c.height, sd: Math.sqrt(s2 / n - (s / n) ** 2) };
    }
    const latin1 = async b => new TextDecoder('latin1').decode(await b.arrayBuffer());

    const square = await prepare(await toBlob(checker(960, 960, 10), 'image/png'));
    const wide = await prepare(await toBlob(checker(3000, 2000, 10), 'image/png'));

    // Splice an APP1 EXIF segment carrying a fake GPS tag right after SOI.
    const jpg = new Uint8Array(await (await toBlob(checker(200, 200, 10), 'image/jpeg')).arrayBuffer());
    const payload = new TextEncoder().encode('Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0GPSLAT-23.55');
    const seg = new Uint8Array(4 + payload.length);
    seg.set([0xFF, 0xE1, (payload.length + 2) >> 8, (payload.length + 2) & 255]);
    seg.set(payload, 4);
    const withExif = new Uint8Array(jpg.length + seg.length);
    withExif.set(jpg.subarray(0, 2));
    withExif.set(seg, 2);
    withExif.set(jpg.subarray(2), 2 + seg.length);
    const input = new Blob([withExif], { type: 'image/jpeg' });
    const cleaned = await prepare(input);
    const clean = async b => { const t = await latin1(b); return !t.includes('GPSLAT') && !t.includes('Exif'); };

    return {
      types: [square.sharp.type, square.blur.type],
      squareSharp: await stats(square.sharp),
      squareBlur: await stats(square.blur),
      wideSharp: await stats(wide.sharp),
      wideBlur: await stats(wide.blur),
      inputHasGps: (await latin1(input)).includes('GPSLAT'),
      sharpClean: await clean(cleaned.sharp),
      blurClean: await clean(cleaned.blur),
    };
  });

  assert.deepEqual(r.types, ['image/jpeg', 'image/jpeg']);
  assert.deepEqual([r.squareSharp.w, r.squareSharp.h], [960, 960], 'small photos keep their size');
  assert.ok(r.squareSharp.sd > 100, `sharp keeps detail (sd ${r.squareSharp.sd})`);
  assert.deepEqual([r.squareBlur.w, r.squareBlur.h], [480, 480]);
  assert.ok(r.squareBlur.sd < 12, `blur keeps no detail (sd ${r.squareBlur.sd})`);
  assert.deepEqual([r.wideSharp.w, r.wideSharp.h], [1080, 720], 'sharp is capped at 1080 on the long side');
  assert.deepEqual([r.wideBlur.w, r.wideBlur.h], [480, 320]);
  assert.ok(r.inputHasGps, 'the fixture really carries a GPS tag');
  assert.ok(r.sharpClean && r.blurClean, 'EXIF and GPS are gone after preparation');
} finally {
  await browser.close();
}
console.log('app-photo: all assertions passed');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `cd lume && node tests/app-photo.test.mjs`
Expected: FAIL — importing `js/photo.js` fails (404).

- [ ] **Step 3: Write `photo.js`**

`lume/app/js/photo.js`:

```js
// Re-encoding through a canvas drops EXIF, including GPS. The blurred file is
// built from a 24 px version, so no detail survives to be recovered.
export const SHARP_MAX = 1080;
export const BLUR_BASE = 24;
export const BLUR_OUT = 480;

function fit(w, h, side) {
  const s = side / Math.max(w, h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

function draw(source, [w, h]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, w, h);
  return c;
}

const jpeg = c => new Promise((ok, fail) =>
  c.toBlob(b => (b ? ok(b) : fail(new Error('toBlob failed'))), 'image/jpeg', 0.85));

export async function prepare(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width: w, height: h } = bmp;
  const sharp = draw(bmp, fit(w, h, Math.min(SHARP_MAX, Math.max(w, h))));
  const tiny = draw(bmp, fit(w, h, BLUR_BASE));
  const blur = draw(tiny, fit(w, h, BLUR_OUT));
  bmp.close();
  return { sharp: await jpeg(sharp), blur: await jpeg(blur) };
}
```

- [ ] **Step 4: Run it, expect PASS**

Run: `cd lume && node tests/app-photo.test.mjs`
Expected: `app-photo: all assertions passed`.

- [ ] **Step 5: Write the failing profile screen test**

`lume/tests/app-perfil.test.mjs`:

```js
// lume/tests/app-perfil.test.mjs — validation, creation with photo, cap, editing.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const YEAR = new Date().getFullYear();

async function preencher(page, birth = 1995) {
  await page.fill('#nickname', 'Ana');
  await page.fill('#birth_year', String(birth));
  await page.check('input[name=gender][value=mulher]');
  await page.check('input[name=interested_in][value=homem]');
  await page.fill('#answer_trust', 'Confio devagar.');
  await page.fill('#answer_conversation', 'Uma na praia.');
  await page.fill('#answer_sunday', 'Café e livro.');
}

async function pngFixture(page) {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 300;
    const g = c.getContext('2d');
    g.fillStyle = '#7D2E40';
    g.fillRect(0, 0, 300, 300);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    let s = '';
    for (const x of new Uint8Array(await blob.arrayBuffer())) s += String.fromCharCode(x);
    return btoa(s);
  });
  return { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

async function irParaPerfilNovo(page) {
  await screen(page, 'consentimento');
  await page.click('#consentir');
  await screen(page, 'perfil');
}

await scenario('validation messages', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Escolha um apelido.');
  await preencher(page, YEAR - 18);
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, `Confira o ano de nascimento. O Lume aceita quem nasceu até ${YEAR - 19}.`);
  await page.fill('#birth_year', String(YEAR - 19));
  await page.uncheck('input[name=interested_in][value=homem]');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Marque por quem você se interessa.');
  await page.check('input[name=interested_in][value=homem]');
  await page.fill('#answer_sunday', '   ');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Responda as três perguntas.');
  await page.fill('#answer_sunday', 'Café e livro.');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Escolha uma foto.');
  assert.ok(!(await calls(page)).some(c => c[0] === 'saveProfile'));
});

await scenario('new profile with photo', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await preencher(page);
  await page.setInputFiles('#foto', await pngFixture(page));
  await page.waitForFunction(() => {
    const img = document.querySelector('#previa-borrada');
    return !img.hidden && img.src.startsWith('blob:');
  });
  await page.click('#form-perfil button[type=submit]');
  await screen(page, 'descobrir');
  const c = await calls(page);
  assert.deepEqual(c.filter(x => x[0] === 'saveProfile'), [['saveProfile', {
    nickname: 'Ana', birth_year: 1995, gender: 'mulher', interested_in: ['homem'],
    answer_trust: 'Confio devagar.', answer_conversation: 'Uma na praia.', answer_sunday: 'Café e livro.',
  }, true]]);
  assert.deepEqual(c.filter(x => x[0] === 'uploadPhotos'), [['uploadPhotos', { sharpType: 'image/jpeg', blurType: 'image/jpeg' }]]);
});

await scenario('cap reached', { state: { profile: null, fail: { saveProfile: 'lotado' } } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await preencher(page);
  await page.setInputFiles('#foto', await pngFixture(page));
  await page.waitForSelector('#previa-borrada:not([hidden])');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'O Lume está lotado por enquanto.');
  await screen(page, 'perfil');
});

await scenario('unreadable image', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await page.setInputFiles('#foto', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('não é imagem') });
  await expectAviso(page, 'Não foi possível ler essa imagem. Tente outra.');
});

await scenario('editing keeps the photo', { state: { profile: PERFIL }, hash: '#perfil' }, async ({ page }) => {
  await screen(page, 'perfil');
  assert.equal(await page.inputValue('#nickname'), 'Ana');
  assert.equal(await page.isChecked('input[name=gender][value=mulher]'), true);
  assert.equal(await page.isChecked('input[name=interested_in][value=homem]'), true);
  assert.equal(await page.inputValue('#answer_sunday'), 'Café e livro.');
  await page.fill('#nickname', 'Ana B');
  await page.click('#form-perfil button[type=submit]');
  await screen(page, 'descobrir');
  const c = await calls(page);
  const save = c.find(x => x[0] === 'saveProfile');
  assert.equal(save[1].nickname, 'Ana B');
  assert.equal(save[2], false);
  assert.ok(!c.some(x => x[0] === 'uploadPhotos'));
});

console.log('app-perfil: all assertions passed');
```

- [ ] **Step 6: Run it, expect FAIL**

Run: `cd lume && node tests/app-perfil.test.mjs`
Expected: FAIL in "validation messages" — no `#aviso` appears (the minimal `perfil.js` binds nothing; the native submit is blocked by `form-action 'none'`).

- [ ] **Step 7: Write `perfil.js`**

`lume/app/js/perfil.js`:

```js
import { prepare } from './photo.js';
import { aviso, NAO_FOI } from './ui.js';

const RESPOSTAS = ['answer_trust', 'answer_conversation', 'answer_sunday'];
let fotos = null;

export function init(ctx) {
  const form = document.getElementById('form-perfil');
  const previa = document.getElementById('previa-borrada');

  form.foto.addEventListener('change', async () => {
    fotos = null;
    previa.hidden = true;
    const file = form.foto.files[0];
    if (!file) return;
    try {
      fotos = await prepare(file);
      previa.src = URL.createObjectURL(fotos.blur);
      previa.hidden = false;
    } catch (e) {
      console.error(e);
      aviso('Não foi possível ler essa imagem. Tente outra.');
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const erro = validar(form, ctx.state.profile);
    if (erro) return aviso(erro);
    const fields = {
      nickname: form.nickname.value.trim(),
      birth_year: Number(form.birth_year.value),
      gender: form.gender.value,
      interested_in: [...form.querySelectorAll('[name=interested_in]:checked')].map(i => i.value),
      answer_trust: form.answer_trust.value.trim(),
      answer_conversation: form.answer_conversation.value.trim(),
      answer_sunday: form.answer_sunday.value.trim(),
    };
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      await ctx.api.saveProfile(fields, !ctx.state.profile);
      if (fotos) await ctx.api.uploadPhotos(fotos);
      fotos = null;
      await ctx.reloadProfile();
      ctx.go('#descobrir');
    } catch (err) {
      console.error(err);
      // A new profile may exist without its photo; reload so routing knows.
      await ctx.reloadProfile().catch(console.error);
      aviso(err.message === 'lotado' ? 'O Lume está lotado por enquanto.' : NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });
}

function validar(form, profile) {
  if (!form.nickname.value.trim()) return 'Escolha um apelido.';
  const ano = new Date().getFullYear();
  const idade = ano - Number(form.birth_year.value);
  if (!(idade >= 19 && idade <= 80)) return `Confira o ano de nascimento. O Lume aceita quem nasceu até ${ano - 19}.`;
  if (!form.gender.value) return 'Escolha seu gênero.';
  if (!form.querySelector('[name=interested_in]:checked')) return 'Marque por quem você se interessa.';
  if (RESPOSTAS.some(n => !form[n].value.trim())) return 'Responda as três perguntas.';
  if (!fotos && !profile?.has_photo) return 'Escolha uma foto.';
  return null;
}

export function show(ctx) {
  const p = ctx.state.profile;
  if (!p) return;
  const form = document.getElementById('form-perfil');
  form.nickname.value = p.nickname;
  form.birth_year.value = p.birth_year;
  for (const n of RESPOSTAS) form[n].value = p[n];
  for (const r of form.querySelectorAll('[name=gender]')) r.checked = r.value === p.gender;
  for (const c of form.querySelectorAll('[name=interested_in]')) c.checked = p.interested_in.includes(c.value);
}
```

- [ ] **Step 8: Run both, expect PASS**

Run: `cd lume && node tests/app-photo.test.mjs && node tests/app-perfil.test.mjs && node tests/app-shell.test.mjs`
Expected: three `all assertions passed` lines.

- [ ] **Step 9: Add to the script and commit**

Append ` && node tests/app-photo.test.mjs && node tests/app-perfil.test.mjs` to `test:app` in `lume/package.json`.

```bash
git add lume/app/js/photo.js lume/app/js/perfil.js lume/tests/app-photo.test.mjs lume/tests/app-perfil.test.mjs lume/package.json
git commit -m "feat(lume-app): add profile screen with EXIF-free blurred photo

<trailers>"
```

---

### Task 8: Discovery and matches screens

**Files:**
- Create: `lume/tests/app-descobrir.test.mjs`
- Modify: `lume/app/js/descobrir.js`, `lume/app/js/matches.js` (replace the minimal modules), `lume/package.json`

**Interfaces:**
- Consumes: `ctx.api.deck`, `like`, `pass`, `photoUrl`, `myMatches`, `wantToChat`; `ui.js`.
- Produces: links `#conversa/{match_id}` for open chats.

- [ ] **Step 1: Write the failing test**

`lume/tests/app-descobrir.test.mjs`:

```js
// lume/tests/app-descobrir.test.mjs — deck, like/pass, matches and chat opt-in.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';
const CARDS = [
  { id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'Com tempo.', answer_conversation: 'Sobre livros.', answer_sunday: 'Feira e cinema.' },
  { id: 'u-hugo', nickname: 'Hugo', age: 28, answer_trust: 'Escutando.', answer_conversation: 'Uma madrugada.', answer_sunday: 'Dormir até tarde.' },
];
const MATCHES = [
  { match_id: 1, user_id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: false, chat_open: false, other_wants: true },
  { match_id: 2, user_id: 'u-hugo', nickname: 'Hugo', age: 28, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: false },
  { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true },
];

await scenario('deck: like, pass, empty', { state: { profile: PERFIL, deck: CARDS } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  assert.equal(await page.textContent('#card-nome'), 'Beto, 30');
  assert.equal(await page.textContent('#card-trust'), 'Com tempo.');
  assert.equal(await page.textContent('#card-conversation'), 'Sobre livros.');
  assert.equal(await page.textContent('#card-sunday'), 'Feira e cinema.');
  await page.waitForFunction(() => document.querySelector('#card-foto').src.startsWith('blob:'));
  await page.click('#curtir');
  await page.waitForFunction(() => document.querySelector('#card-nome').textContent === 'Hugo, 28');
  await page.click('#passar');
  await page.waitForSelector('#deck-vazio:not([hidden])');
  assert.equal(await page.isVisible('#card'), false);
  assert.equal(await page.textContent('#deck-vazio'), 'Por enquanto é só. Volte depois.');
  const c = await calls(page);
  assert.deepEqual(c.filter(x => x[0] === 'like'), [['like', 'u-beto']]);
  assert.deepEqual(c.filter(x => x[0] === 'pass'), [['pass', 'u-hugo']]);
  assert.ok(c.some(x => x[0] === 'photoUrl' && x[1] === 'u-beto' && x[2] === 'borrada'));
  assert.ok(!c.some(x => x[0] === 'photoUrl' && x[2] === 'nitida'), 'the deck never asks for sharp photos');
});

await scenario('deck: empty from the start', { state: { profile: PERFIL, deck: [] } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#deck-vazio:not([hidden])');
});

await scenario('deck: failed like keeps the card', { state: { profile: PERFIL, deck: CARDS, fail: { like: 'x' } } }, async ({ page }) => {
  await screen(page, 'descobrir');
  await page.waitForSelector('#card:not([hidden])');
  await page.click('#curtir');
  await expectAviso(page, NAO_FOI);
  assert.equal(await page.textContent('#card-nome'), 'Beto, 30');
});

await scenario('matches: three states and opt-in', { state: { profile: PERFIL, matches: MATCHES }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForFunction(() => document.querySelectorAll('#lista-matches li').length === 3);
  const items = await page.$$eval('#lista-matches li', lis => lis.map(li => li.textContent.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(items, ['Beto, 30Quero conversar', 'Hugo, 28Você topou', 'Caio, 33Abrir conversa']);
  assert.equal(await page.getAttribute('#lista-matches a', 'href'), '#conversa/3');
  const c = await calls(page);
  for (const id of ['u-beto', 'u-hugo', 'u-caio']) {
    assert.ok(c.some(x => x[0] === 'photoUrl' && x[1] === id && x[2] === 'nitida'), `sharp photo for ${id}`);
  }
  await page.click('#lista-matches button[data-match="1"]');
  await page.waitForFunction(() => document.querySelector('#lista-matches li').textContent.includes('Abrir conversa'));
  assert.deepEqual((await calls(page)).filter(x => x[0] === 'wantToChat'), [['wantToChat', 1]]);
});

await scenario('matches: empty', { state: { profile: PERFIL, matches: [] }, hash: '#matches' }, async ({ page }) => {
  await screen(page, 'matches');
  await page.waitForSelector('#matches-vazio:not([hidden])');
  assert.equal(await page.textContent('#matches-vazio'), 'Nenhum match ainda.');
});

console.log('app-descobrir: all assertions passed');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `cd lume && node tests/app-descobrir.test.mjs`
Expected: FAIL — `#card:not([hidden])` times out.

- [ ] **Step 3: Write `descobrir.js` and `matches.js`**

`lume/app/js/descobrir.js`:

```js
import { aviso, NAO_FOI } from './ui.js';

let fila = [];

export function init(ctx) {
  document.getElementById('curtir').addEventListener('click', () => decidir(ctx, 'like'));
  document.getElementById('passar').addEventListener('click', () => decidir(ctx, 'pass'));
}

export async function show(ctx) {
  try {
    fila = await ctx.api.deck();
    await mostrar(ctx);
  } catch (e) {
    console.error(e);
    aviso(NAO_FOI);
  }
}

async function decidir(ctx, acao) {
  const atual = fila[0];
  if (!atual) return;
  const botoes = document.querySelectorAll('#card button');
  botoes.forEach(b => { b.disabled = true; });
  try {
    await ctx.api[acao](atual.id);
    fila.shift();
    if (!fila.length) fila = await ctx.api.deck();
    await mostrar(ctx);
  } catch (e) {
    console.error(e);
    aviso(NAO_FOI);
  } finally {
    botoes.forEach(b => { b.disabled = false; });
  }
}

async function mostrar(ctx) {
  const c = fila[0];
  document.getElementById('card').hidden = !c;
  document.getElementById('deck-vazio').hidden = !!c;
  if (!c) return;
  document.getElementById('card-nome').textContent = `${c.nickname}, ${c.age}`;
  document.getElementById('card-trust').textContent = c.answer_trust;
  document.getElementById('card-conversation').textContent = c.answer_conversation;
  document.getElementById('card-sunday').textContent = c.answer_sunday;
  const img = document.getElementById('card-foto');
  img.removeAttribute('src');
  const url = await ctx.api.photoUrl(c.id, 'borrada');
  if (url && fila[0] === c) img.src = url;
}
```

`lume/app/js/matches.js`:

```js
import { aviso, NAO_FOI } from './ui.js';

export function init(ctx) {
  document.getElementById('lista-matches').addEventListener('click', async e => {
    const button = e.target.closest('button[data-match]');
    if (!button) return;
    button.disabled = true;
    try {
      await ctx.api.wantToChat(Number(button.dataset.match));
      await show(ctx);
    } catch (err) {
      console.error(err);
      aviso(NAO_FOI);
      button.disabled = false;
    }
  });
}

// Only the caller's own state is shown; the other side's choice never is.
export async function show(ctx) {
  let lista;
  try {
    lista = await ctx.api.myMatches();
  } catch (e) {
    console.error(e);
    return aviso(NAO_FOI);
  }
  const ul = document.getElementById('lista-matches');
  ul.replaceChildren();
  document.getElementById('matches-vazio').hidden = lista.length > 0;
  for (const m of lista) {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.alt = `Foto de ${m.nickname}`;
    img.width = 96;
    img.height = 96;
    const nome = document.createElement('p');
    nome.textContent = `${m.nickname}, ${m.age}`;
    li.append(img, nome);
    if (m.chat_open) {
      const a = document.createElement('a');
      a.href = `#conversa/${m.match_id}`;
      a.textContent = 'Abrir conversa';
      li.append(a);
    } else if (m.i_want_chat) {
      const p = document.createElement('p');
      p.textContent = 'Você topou';
      li.append(p);
    } else {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.match = m.match_id;
      b.textContent = 'Quero conversar';
      li.append(b);
    }
    ul.append(li);
    ctx.api.photoUrl(m.user_id, 'nitida')
      .then(url => { if (url) img.src = url; })
      .catch(console.error);
  }
}
```

- [ ] **Step 4: Run, expect PASS**

Run: `cd lume && node tests/app-descobrir.test.mjs && node tests/app-shell.test.mjs`
Expected: both `all assertions passed`.

- [ ] **Step 5: Add to the script and commit**

Append ` && node tests/app-descobrir.test.mjs` to `test:app`.

```bash
git add lume/app/js/descobrir.js lume/app/js/matches.js lume/tests/app-descobrir.test.mjs lume/package.json
git commit -m "feat(lume-app): add discovery deck and matches screens

<trailers>"
```

---

### Task 9: Conversation screen with block and report

**Files:**
- Create: `lume/tests/app-conversa.test.mjs`
- Modify: `lume/app/js/conversa.js` (replace the minimal module), `lume/package.json`

**Interfaces:**
- Consumes: `ctx.api.myMatches`, `messages`, `send`, `subscribe`, `block`, `report`; `ctx.state.cleanup`, `ctx.state.flash`, `ctx.state.userId`.

- [ ] **Step 1: Write the failing test**

`lume/tests/app-conversa.test.mjs`:

```js
// lume/tests/app-conversa.test.mjs — realtime chat, dedupe, XSS, block, report.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const NAO_FOI = 'Não foi possível fazer isso agora.';
const ABERTO = { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true };
const FECHADO = { ...ABERTO, match_id: 2, chat_open: false };
const MSGS = { 3: [
  { id: 1, match_id: 3, sender: 'u-caio', body: 'Oi, Ana', created_at: '2026-10-11T10:00:00Z' },
  { id: 2, match_id: 3, sender: 'u-ana', body: 'Oi!', created_at: '2026-10-11T10:01:00Z' },
] };
const base = { profile: PERFIL, matches: [ABERTO, FECHADO], messages: MSGS };
const count = page => page.$$eval('#mensagens li', l => l.length);

await scenario('loads, receives, dedupes, sends, reconnects, leaves', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  assert.equal(await page.textContent('#conversa-nome'), 'Caio');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 2);
  assert.deepEqual(await page.$$eval('#mensagens li', l => l.map(x => [x.className, x.textContent])),
    [['outra', 'Caio: Oi, Ana'], ['minha', 'Você: Oi!']]);

  const evil = { id: 3, match_id: 3, sender: 'u-caio', body: '<img src=x onerror="window.__xss=1">', created_at: '' };
  await page.evaluate(m => window.__FAKE.push(3, m), evil);
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 3);
  await page.evaluate(m => window.__FAKE.push(3, m), evil);
  await page.waitForTimeout(200);
  assert.equal(await count(page), 3, 'a repeated message id is shown once');
  assert.equal(await page.$$eval('#mensagens img', x => x.length), 0, 'message bodies are text, never HTML');
  assert.equal(await page.evaluate(() => window.__xss), undefined);

  await page.fill('#texto', 'Tudo bem?');
  await page.click('#form-mensagem button');
  await page.waitForFunction(() => document.querySelectorAll('#mensagens li').length === 4);
  assert.equal(await page.inputValue('#texto'), '');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'send'), [['send', 3, 'Tudo bem?']]);

  await page.evaluate(() => window.__FAKE.status(3, 'SUBSCRIBED'));
  await page.waitForFunction(() => window.__FAKE.calls.some(c => c[0] === 'messages' && c[2] === 4));

  await page.click('nav a[href="#matches"]');
  await screen(page, 'matches');
  assert.ok((await calls(page)).some(c => c[0] === 'unsubscribe' && c[1] === 3));
});

await scenario('closed chat sends you back', { state: base, hash: '#conversa/2' }, async ({ page }) => {
  await screen(page, 'matches');
  await expectAviso(page, NAO_FOI);
  assert.ok(!(await calls(page)).some(c => c[0] === 'subscribe'));
});

await scenario('block', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  await page.click('#bloquear');
  await screen(page, 'matches');
  await expectAviso(page, 'Pessoa bloqueada.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'block'), [['block', 'u-caio']]);
});

await scenario('report', { state: base, hash: '#conversa/3' }, async ({ page }) => {
  await screen(page, 'conversa');
  assert.equal(await page.isVisible('#form-denuncia'), false);
  await page.click('#denunciar');
  await page.waitForSelector('#form-denuncia:not([hidden])');
  await page.click('#form-denuncia button');
  await expectAviso(page, 'Descreva o que aconteceu.');
  await page.fill('#motivo', 'Mensagens insistentes.');
  await page.click('#form-denuncia button');
  await screen(page, 'matches');
  await expectAviso(page, 'Denúncia enviada. Você não verá mais essa pessoa.');
  assert.deepEqual((await calls(page)).filter(c => c[0] === 'report'), [['report', 3, 'Mensagens insistentes.']]);
});

console.log('app-conversa: all assertions passed');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `cd lume && node tests/app-conversa.test.mjs`
Expected: FAIL — `#conversa-nome` stays `Conversa`.

- [ ] **Step 3: Write `conversa.js`**

`lume/app/js/conversa.js`:

```js
import { aviso, NAO_FOI } from './ui.js';

// { matchId, partner, nome, lastId, vistos }
let atual = null;

export function init(ctx) {
  const form = document.getElementById('form-mensagem');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = form.texto.value.trim();
    if (!atual || !body) return;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await ctx.api.send(atual.matchId, body);
      form.texto.value = '';
      await buscar(ctx);
    } catch (err) {
      console.error(err);
      aviso(NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('bloquear').addEventListener('click', async () => {
    if (!atual) return;
    try {
      await ctx.api.block(atual.partner);
      ctx.state.flash = 'Pessoa bloqueada.';
      ctx.go('#matches');
    } catch (err) {
      console.error(err);
      aviso(NAO_FOI);
    }
  });

  const denuncia = document.getElementById('form-denuncia');
  document.getElementById('denunciar').addEventListener('click', () => {
    denuncia.hidden = false;
    denuncia.motivo.focus();
  });
  denuncia.addEventListener('submit', async e => {
    e.preventDefault();
    const reason = denuncia.motivo.value.trim();
    if (!reason) return aviso('Descreva o que aconteceu.');
    if (!atual) return;
    try {
      await ctx.api.report(atual.matchId, reason);
      denuncia.motivo.value = '';
      ctx.state.flash = 'Denúncia enviada. Você não verá mais essa pessoa.';
      ctx.go('#matches');
    } catch (err) {
      console.error(err);
      aviso(NAO_FOI);
    }
  });
}

export async function show(ctx, param) {
  const matchId = Number(param);
  document.getElementById('form-denuncia').hidden = true;
  document.getElementById('mensagens').replaceChildren();
  try {
    const m = (await ctx.api.myMatches()).find(x => x.match_id === matchId && x.chat_open);
    if (!m) {
      ctx.state.flash = NAO_FOI;
      return ctx.go('#matches');
    }
    atual = { matchId, partner: m.user_id, nome: m.nickname, lastId: 0, vistos: new Set() };
    document.getElementById('conversa-nome').textContent = m.nickname;
    const parar = ctx.api.subscribe(
      matchId,
      msg => { if (atual?.matchId === matchId) adicionar(ctx, [msg]); },
      // Fires on first connect and on every reconnect: fetch what was missed.
      status => { if (status === 'SUBSCRIBED') buscar(ctx).catch(console.error); },
    );
    ctx.state.cleanup = () => {
      parar();
      atual = null;
    };
    await buscar(ctx);
  } catch (e) {
    console.error(e);
    aviso(NAO_FOI);
  }
}

async function buscar(ctx) {
  if (!atual) return;
  adicionar(ctx, await ctx.api.messages(atual.matchId, atual.lastId));
}

function adicionar(ctx, msgs) {
  const ol = document.getElementById('mensagens');
  for (const m of msgs) {
    if (!atual || atual.vistos.has(m.id)) continue;
    atual.vistos.add(m.id);
    atual.lastId = Math.max(atual.lastId, m.id);
    const minha = m.sender === ctx.state.userId;
    const li = document.createElement('li');
    li.className = minha ? 'minha' : 'outra';
    const quem = document.createElement('span');
    quem.className = 'quem';
    quem.textContent = minha ? 'Você: ' : `${atual.nome}: `;
    li.append(quem, document.createTextNode(m.body));
    ol.append(li);
  }
}
```

- [ ] **Step 4: Run, expect PASS**

Run: `cd lume && node tests/app-conversa.test.mjs && node tests/app-shell.test.mjs`
Expected: both `all assertions passed`.

- [ ] **Step 5: Add to the script and commit**

Append ` && node tests/app-conversa.test.mjs` to `test:app`.

```bash
git add lume/app/js/conversa.js lume/tests/app-conversa.test.mjs lume/package.json
git commit -m "feat(lume-app): add realtime conversation with block and report

<trailers>"
```

---

### Task 10: Account screen, accessibility and the real API contract

**Files:**
- Create: `lume/tests/app-conta.test.mjs`, `lume/tests/app-a11y.test.mjs`, `lume/tests/app-api.test.mjs`
- Modify: `lume/app/js/conta.js` (replace the minimal module), `lume/package.json`

**Interfaces:**
- Consumes: `ctx.api.deleteAccount`, `ctx.api.signOut`; real `api.js` + `vendor/supabase.js` for the contract test.

- [ ] **Step 1: Write the failing account test**

`lume/tests/app-conta.test.mjs`:

```js
// lume/tests/app-conta.test.mjs — delete account, sign out.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

await scenario('delete needs the word', { state: { profile: PERFIL }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  await page.fill('#confirmacao', 'apaga');
  await page.click('#form-apagar button');
  await expectAviso(page, 'Digite apagar para confirmar.');
  assert.ok(!(await calls(page)).some(c => c[0] === 'deleteAccount'));
  await page.fill('#confirmacao', '  APAGAR ');
  await page.click('#form-apagar button');
  await screen(page, 'entrar');
  await expectAviso(page, 'Sua conta foi apagada.');
  assert.equal((await calls(page)).filter(c => c[0] === 'deleteAccount').length, 1);
});

await scenario('sign out from conta', { state: { profile: PERFIL }, hash: '#conta' }, async ({ page }) => {
  await screen(page, 'conta');
  await page.click('#tela-conta .sair');
  await screen(page, 'entrar');
  assert.ok((await calls(page)).some(c => c[0] === 'signOut'));
});

await scenario('sign out while suspended', { state: { profile: { ...PERFIL, status: 'suspenso' } } }, async ({ page }) => {
  await screen(page, 'suspensa');
  await page.click('#tela-suspensa .sair');
  await screen(page, 'entrar');
});

console.log('app-conta: all assertions passed');
```

- [ ] **Step 2: Run it, expect FAIL**

Run: `cd lume && node tests/app-conta.test.mjs`
Expected: FAIL — no `#aviso` after the first submit.

- [ ] **Step 3: Write `conta.js`**

`lume/app/js/conta.js`:

```js
import { aviso, NAO_FOI } from './ui.js';

export function init(ctx) {
  for (const b of document.querySelectorAll('.sair')) {
    b.addEventListener('click', () => ctx.api.signOut().catch(console.error));
  }

  const form = document.getElementById('form-apagar');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (form.confirmacao.value.trim().toLowerCase() !== 'apagar') {
      return aviso('Digite apagar para confirmar.');
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      ctx.state.flash = 'Sua conta foi apagada.';
      await ctx.api.deleteAccount();
      form.confirmacao.value = '';
      ctx.go('#entrar');
    } catch (err) {
      console.error(err);
      ctx.state.flash = null;
      aviso(NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });
}

export function show() {}
```

(The flash is set before `deleteAccount()` because that call signs out, and the sign-out handler re-routes immediately.)

- [ ] **Step 4: Run, expect PASS**

Run: `cd lume && node tests/app-conta.test.mjs`
Expected: `app-conta: all assertions passed`.

- [ ] **Step 5: Write the accessibility test**

`lume/tests/app-a11y.test.mjs`:

```js
// lume/tests/app-a11y.test.mjs — axe on every screen, in a realistic state.
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import { openApp, screen, PERFIL } from './app/harness.mjs';

const CARD = { id: 'u-beto', nickname: 'Beto', age: 30, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c' };
const MATCH = { match_id: 3, user_id: 'u-caio', nickname: 'Caio', age: 33, answer_trust: 'a', answer_conversation: 'b', answer_sunday: 'c', i_want_chat: true, chat_open: true };
const MSGS = { 3: [{ id: 1, match_id: 3, sender: 'u-caio', body: 'Oi', created_at: '' }, { id: 2, match_id: 3, sender: 'u-ana', body: 'Oi!', created_at: '' }] };

const CASES = [
  ['config', { configured: false }],
  ['entrar', { state: { userId: null } }],
  ['consentimento', { state: { profile: null } }],
  ['perfil', { state: { profile: PERFIL }, hash: '#perfil' }],
  ['descobrir', { state: { profile: PERFIL, deck: [CARD] } }],
  ['matches', { state: { profile: PERFIL, matches: [MATCH, { ...MATCH, match_id: 4, i_want_chat: false, chat_open: false }] }, hash: '#matches' }],
  ['conversa', { state: { profile: PERFIL, matches: [MATCH], messages: MSGS }, hash: '#conversa/3' }],
  ['conta', { state: { profile: PERFIL }, hash: '#conta' }],
  ['suspensa', { state: { profile: { ...PERFIL, status: 'suspenso' } } }],
];

for (const [name, opts] of CASES) {
  // bypassCSP lets axe inject its script; the CSP itself is checked elsewhere.
  const { browser, page } = await openApp({ ...opts, bypassCSP: true });
  try {
    await screen(page, name);
    await page.waitForTimeout(300);
    const { violations } = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`), [], `axe on ${name}`);
  } finally {
    await browser.close();
  }
}
console.log('app-a11y: all assertions passed');
```

- [ ] **Step 6: Run it; fix only what axe reports**

Run: `cd lume && node tests/app-a11y.test.mjs`
Expected: `app-a11y: all assertions passed`. If axe reports violations, fix them in `index.html` / `style.css` / the screen module that renders the node — never by disabling an axe rule — and re-run until green. Then re-run all `app-*` tests.

- [ ] **Step 7: Write the API contract test**

`lume/tests/app-api.test.mjs`:

```js
// lume/tests/app-api.test.mjs — the real api.js and vendored supabase-js send
// exactly the RPC names and arguments the SQL functions declare.
import assert from 'node:assert/strict';
import { openApp } from './app/harness.mjs';

const { browser, context, page } = await openApp({ realApi: true, state: {} });
try {
  const seen = [];
  await context.route('https://teste.supabase.co/**', async route => {
    const r = route.request();
    seen.push({ method: r.method(), url: r.url(), body: r.postData() });
    const isList = r.method() === 'GET' && r.url().includes('/rest/v1/messages');
    await route.fulfill({ status: 200, contentType: 'application/json', body: isList ? '[]' : '{}' });
  });
  await page.evaluate(async () => {
    const api = await import(new URL('js/api.js', location.href));
    await api.sendLink('ana@exemplo.com');
    await api.block('u-x');
    await api.report(3, 'motivo');
    await api.wantToChat(3);
    await api.send(3, 'oi');
    await api.messages(3, 5);
  });
  const find = (method, pathname) => seen.find(s => s.method === method && new URL(s.url).pathname === pathname);

  const otp = find('POST', '/auth/v1/otp');
  assert.ok(otp, 'magic link request sent');
  const otpBody = JSON.parse(otp.body);
  assert.equal(otpBody.email, 'ana@exemplo.com');
  assert.equal(otpBody.create_user, false, 'login never creates users');

  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/block').body), { target: 'u-x' });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/report').body), { target_match: 3, reason: 'motivo' });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/rpc/want_to_chat').body), { target_match: 3 });
  assert.deepEqual(JSON.parse(find('POST', '/rest/v1/messages').body), { match_id: 3, body: 'oi' }, 'sender is never sent');

  const list = new URL(find('GET', '/rest/v1/messages').url);
  assert.equal(list.searchParams.get('match_id'), 'eq.3');
  assert.equal(list.searchParams.get('id'), 'gt.5');
  assert.equal(list.searchParams.get('order'), 'id.asc');
} finally {
  await browser.close();
}
console.log('app-api: all assertions passed');
```

- [ ] **Step 8: Run it, expect PASS; prove it can fail**

Run: `cd lume && node tests/app-api.test.mjs` → `app-api: all assertions passed`.
Temporarily change `{ target: userId }` to `{ user_id: userId }` in `api.js`, re-run, expect FAIL on the `rpc/block` assertion. Restore, re-run, PASS.

- [ ] **Step 9: Add to the script and commit**

Append ` && node tests/app-conta.test.mjs && node tests/app-a11y.test.mjs && node tests/app-api.test.mjs` to `test:app`.

```bash
git add lume/app lume/tests lume/package.json
git commit -m "feat(lume-app): add account deletion, a11y checks and API contract test

<trailers>"
```

---

### Task 11: Owner guide, test scripts and project docs

**Files:**
- Create: `lume/README-app.md`
- Modify: `lume/package.json`, `CLAUDE.md`

**Interfaces:**
- Consumes: every file above. No code changes.

- [ ] **Step 1: Wire the full test command**

`lume/package.json` `scripts` become exactly (keep the `test:app` chain built in Tasks 6–10):

```json
"test": "npm run test:db && npm run test:fn && npm run test:app && npm run test:landing",
"test:landing": "node tests/privacy.test.mjs && node tests/a11y.test.mjs && node tests/form.test.mjs",
"test:db": "bash supabase/tests/run.sh",
"test:fn": "node --experimental-strip-types supabase/functions/avisar-denuncia/handler.test.mjs",
"test:app": "node tests/app-shell.test.mjs && node tests/app-photo.test.mjs && node tests/app-perfil.test.mjs && node tests/app-descobrir.test.mjs && node tests/app-conversa.test.mjs && node tests/app-conta.test.mjs && node tests/app-a11y.test.mjs && node tests/app-api.test.mjs"
```

Run: `cd lume && npm run test:db && npm run test:fn && npm run test:app`
Expected: all green. (`npm test` ends in the landing's `form` suite, which stays red on purpose until the landing placeholders are replaced.)

- [ ] **Step 2: Write the owner guide**

`lume/README-app.md` (Portuguese, like the other Lume documents the owner reads):

````markdown
# Lume — app (fatia vertical)

Este guia é para você, dono do Lume. Siga na ordem. Nada aqui exige
programar; exige criar contas e copiar valores.

**Antes de convidar qualquer pessoa real: abra a pessoa jurídica.** O app
guarda dado sensível (gênero, interesse, fotos, conversas).

## 1. Criar o projeto no Supabase

1. Crie uma conta em supabase.com e um projeto gratuito. Região: São Paulo
   (`sa-east-1`), se disponível.
2. No projeto, abra **SQL Editor** e rode, um de cada vez e nesta ordem, o
   conteúdo dos arquivos:
   - `lume/supabase/migrations/001_profiles.sql`
   - `lume/supabase/migrations/002_discovery.sql`
   - `lume/supabase/migrations/003_chat_safety.sql`
   - `lume/supabase/migrations/004_storage.sql`
3. Em **Authentication → Sign In / Providers → Email**, mantenha e-mail
   ligado e **desligue "Allow new users to sign up"**.
4. Em **Authentication → URL Configuration**, ponha em **Site URL** o
   endereço onde o app vai ficar (passo 4), por exemplo
   `https://seudominio.com.br/app/`.

## 2. Aviso de denúncia por e-mail

1. Crie uma conta gratuita em resend.com **com o seu e-mail** (o aviso só
   pode ir para o e-mail dono da conta Resend). Gere uma API key.
2. Instale a Supabase CLI e, na pasta `lume/`, rode:
   ```
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase secrets set RESEND_API_KEY=... ADMIN_EMAIL=seu@email WEBHOOK_SECRET=uma-frase-longa-aleatoria
   supabase functions deploy avisar-denuncia --no-verify-jwt
   ```
3. Em **Database → Webhooks**, crie um webhook:
   - tabela `public.reports`, evento **Insert**;
   - tipo **Supabase Edge Functions**, função `avisar-denuncia`, método POST;
   - cabeçalho `x-webhook-secret` com o mesmo valor de `WEBHOOK_SECRET`.

## 3. Configurar o app

Em **Project Settings → API**, copie a **Project URL** e a chave **anon
public** para `lume/app/config.js`. A chave `service_role` **nunca** vai
para nenhum arquivo.

## 4. Publicar

Publique a pasta `lume/` inteira numa hospedagem estática gratuita (GitHub
Pages ou Cloudflare Pages). A landing fica na raiz e o app em `/app/`.

## 5. Teste manual antes do primeiro convite

Use dois e-mails seus (A e B). Convide os dois em **Authentication →
Users → Invite user**.

- [ ] A entra pelo link, vê o consentimento, aceita, cria perfil com foto.
- [ ] B faz o mesmo, com gêneros e interesses compatíveis com A.
- [ ] A vê o card de B com a foto **borrada**; curte. B curte A.
- [ ] Os dois veem o match com a foto **nítida**.
- [ ] A clica "Quero conversar": B **não** vê nada mudar. B clica: a conversa abre para os dois.
- [ ] Mensagens chegam em tempo real nos dois lados.
- [ ] B denuncia A: o e-mail de aviso chega, sem nome nem motivo. Em **Table Editor → reports** a denúncia aparece.
- [ ] Resolva: no SQL Editor, `select public.resolve_report(ID);`.
- [ ] Suspenda A: em **Table Editor → profiles**, mude `status` para `suspenso`. A vê "Sua conta está suspensa." Volte para `ativo`.
- [ ] A apaga a conta na tela Conta. Em **Authentication → Users**, A sumiu.
- [ ] Com só a chave anon, nada é legível:
  ```
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/profiles?select=*" -H "apikey: SUA_CHAVE_ANON"
  curl -s "https://SEU-PROJETO.supabase.co/rest/v1/messages?select=*" -H "apikey: SUA_CHAVE_ANON"
  ```
  As duas respostas precisam ser erro de permissão ou `[]`.

## Moderação no dia a dia

- Denúncia chega por e-mail. Abra **Table Editor → reports** e
  **messages** (filtre pelo `match_id`).
- Suspender: `status = 'suspenso'` em `profiles`.
- Encerrar a denúncia: `select public.resolve_report(ID);` — apaga a
  conversa e a denúncia.
- O teto é de 10 pessoas. Para mudar, edite `lume_max_users()` no SQL Editor.

## Testes automáticos

Na pasta `lume/`: `npm run test:db`, `npm run test:fn`, `npm run test:app`.
````

- [ ] **Step 3: Update `CLAUDE.md`**

Replace the "Repository state" section's tree and paragraph so it no longer says there is no code, and fill the empty sections. Use exactly:

In **Repository state**, replace the code block and the paragraph below it with:

```markdown
```
README.md             # title only
CLAUDE.md             # this file
.claude/              # Claude Code settings, plugins hook
docs/superpowers/     # specs and implementation plans
lume/                 # Lume: waitlist landing (root) and app (app/, supabase/)
```

Lume is the only project so far. Everything below describes it.
```

Fill **Stack and structure** with:

```markdown
- `lume/index.html`, `form.js`, `style.css`: static waitlist landing.
- `lume/app/`: no-build PWA, native ES modules. `js/api.js` is the only module
  that talks to Supabase; `vendor/supabase.js` is supabase-js 2.116.0 bundled
  with esbuild (regenerate, never hand-edit).
- `lume/supabase/migrations/`: all authorization lives here, as RLS policies
  and security definer functions.
- `lume/supabase/functions/avisar-denuncia/`: Deno Edge Function.
```

Fill **Commands** with:

```markdown
From `lume/`:

- `npm run test:db` — SQL tests on a throwaway local Postgres 16 with a Supabase shim.
- `npm run test:fn` — Edge Function handler test.
- `npm run test:app` — Playwright tests of the app against an in-memory fake API.
- `npm run test:landing` — landing tests. `form` fails on purpose until the
  four placeholders in `lume/index.html` are replaced.
- `npm test` — all of the above.
```

Fill **Conventions** with:

```markdown
- Every new permission is an RLS policy or SQL function plus a SQL test that
  tries to bypass it. The UI is never the only barrier.
- User-facing strings are Portuguese; Lume specs and the owner guide are
  Portuguese too, as a deliberate exception to the English rule.
- Render data with `textContent`, never `innerHTML`.
```

- [ ] **Step 4: Final run and commit**

Run: `cd lume && npm run test:db && npm run test:fn && npm run test:app`
Expected: all green.

```bash
git add lume/README-app.md lume/package.json CLAUDE.md
git commit -m "docs(lume-app): add owner deployment guide and project commands

<trailers>"
```
