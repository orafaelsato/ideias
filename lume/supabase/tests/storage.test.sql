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
select test.expect_error(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'fotos', :'ana' || '/x/borrada.jpg'), '42501', 'nested path');
select test.ok((select count(*) from storage.objects) = 2, 'owner reads own photos');
reset role;
insert into storage.objects (bucket_id, name) values ('fotos', :'beto' || '/borrada.jpg'), ('fotos', :'beto' || '/nitida.jpg');

set role authenticated;
set request.jwt.claim.sub = :'ana';
update storage.objects set name = name where name = :'beto' || '/borrada.jpg';
select test.expect_error(format('update storage.objects set name = %L where name = %L', :'ana' || '/outra.png', :'ana' || '/borrada.jpg'), '42501', 'rename to a disallowed name');
select test.expect_error(format('update storage.objects set name = %L where name = %L', :'beto' || '/borrada.jpg', :'ana' || '/borrada.jpg'), '42501', 'move into another folder');
reset role;
select test.ok(exists (select 1 from storage.objects where name = :'beto' || '/borrada.jpg')
           and exists (select 1 from storage.objects where name = :'beto' || '/nitida.jpg')
           and exists (select 1 from storage.objects where name = :'ana' || '/borrada.jpg'), 'failed moves change no names');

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
select test.expect_error(format('update storage.objects set name = name where name = %L', :'beto' || '/borrada.jpg'), '42501', 'suspended overwrites own photo');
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
