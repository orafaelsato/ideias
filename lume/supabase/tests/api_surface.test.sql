-- The client API is exactly the intended functions. Helpers live in schema
-- private, which PostgREST does not expose.
select test.ok((select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', p.oid, 'execute')) = '{block,deck,delete_my_account,is_active,lume_max_users,my_matches,report,touch,want_to_chat}', 'client API surface is exactly the intended functions');
select test.ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute')), 'anon cannot execute private helpers');
select test.ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon has no usage on private');
select test.ok(not has_function_privilege('authenticated', 'private.purge_blocked()', 'execute'), 'clients cannot trigger the purge directly');
