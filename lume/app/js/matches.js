import { aviso, NAO_FOI } from './ui.js';

let seq = 0;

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
  const my = ++seq;
  const ul = document.getElementById('lista-matches');
  // Nothing from a previous visit or account may stay visible or clickable while loading.
  ul.replaceChildren();
  document.getElementById('matches-vazio').hidden = true;
  let lista;
  try {
    lista = await ctx.api.myMatches();
  } catch (e) {
    console.error(e);
    if (my === seq) aviso(NAO_FOI);
    return;
  }
  if (my !== seq) return;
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
