// The only module that talks to Supabase. Every permission is enforced by the
// database; this file just calls it. tests/app/fake-api.js mirrors its exports.
import { createClient } from '../vendor/supabase.js';

const client = createClient(window.LUME_SUPABASE_URL, window.LUME_SUPABASE_ANON_KEY, {
  auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true },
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

// Uninvited and invited e-mails get the same answer; only failures that would
// also hit an invited e-mail reject (network, rate limit, server errors).
export async function sendLink(email) {
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
  });
  if (error && (!error.status || error.status === 429 || error.status >= 500)) throw new Error(error.message);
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
