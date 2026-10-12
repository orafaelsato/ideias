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
export async function getMyProfile() {
  rec('getMyProfile');
  const ms = F.state.delay?.getMyProfile;
  if (ms) await new Promise(r => setTimeout(r, ms));
  return F.state.profile ? structuredClone(F.state.profile) : null;
}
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
