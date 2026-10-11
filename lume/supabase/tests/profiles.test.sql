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
