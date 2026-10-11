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
