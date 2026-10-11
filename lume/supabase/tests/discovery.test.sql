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
select test.expect_error(format('insert into public.likes (from_user, to_user) values (%L, %L)', :'ana', :'gina'), '42501', 'like on behalf of someone else (visible target)');
select test.expect_error(format('insert into public.passes (from_user, to_user) values (%L, %L)', :'ana', :'gina'), '42501', 'pass on behalf of someone else');
select test.expect_error(format('insert into public.passes (from_user, to_user) values (%L, %L)', :'beto', :'caio'), '42501', 'pass without mutual interest');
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
select test.expect_error(format('select public.is_blocked_with(%L)', :'hugo'), '42883', 'is_blocked_with is not in the API');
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

-- The deck returns at most five. Free four slots, then give hugo six eligible
-- targets: ana and five new women (gina is blocked, beto is suspended).
delete from public.profiles where nickname in ('Caio', 'Duda', 'Edu', 'Fabi');
select test.make_profile(test.new_user('w1@t'), 'W1', 'mulher', '{homem}');
select test.make_profile(test.new_user('w2@t'), 'W2', 'mulher', '{homem}');
select test.make_profile(test.new_user('w3@t'), 'W3', 'mulher', '{homem}');
select test.make_profile(test.new_user('w4@t'), 'W4', 'mulher', '{homem}');
select test.make_profile(test.new_user('w5@t'), 'W5', 'mulher', '{homem}');
set role authenticated;
set request.jwt.claim.sub = :'hugo';
select test.ok((select count(*) from public.deck()) = 5, 'deck returns five of six eligible');
reset role;
