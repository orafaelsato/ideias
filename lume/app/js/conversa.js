import { aviso, NAO_FOI } from './ui.js';

// { matchId, partner, nome, lastId, vistos }
let atual = null;
// Bumped on every visit and on leaving, so a stale visit or fetch is ignored.
let seq = 0;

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
      // Refused because the chat is gone (e.g. blocked meanwhile): reload
      // server state. Any other failure keeps the draft and the messages.
      const gone = await chatFechado(ctx, atual?.matchId);
      if (gone) {
        ctx.state.flash = NAO_FOI;
        ctx.route();
      } else {
        aviso(NAO_FOI);
      }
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
    const button = denuncia.querySelector('button');
    button.disabled = true;
    try {
      await ctx.api.report(atual.matchId, reason);
      denuncia.motivo.value = '';
      ctx.state.flash = 'Denúncia enviada. Você não verá mais essa pessoa.';
      ctx.go('#matches');
    } catch (err) {
      console.error(err);
      aviso(NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });
}

export async function show(ctx, param) {
  const my = ++seq;
  // Leaving before the match list arrives must also invalidate this visit.
  ctx.state.cleanup = () => { atual = null; seq++; };
  const matchId = Number(param);
  document.getElementById('form-denuncia').hidden = true;
  document.getElementById('mensagens').replaceChildren();
  document.getElementById('conversa-nome').textContent = 'Conversa';
  document.getElementById('texto').value = '';
  document.getElementById('motivo').value = '';
  try {
    const matches = await ctx.api.myMatches();
    if (my !== seq) return;
    const m = matches.find(x => x.match_id === matchId && x.chat_open);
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
      seq++;
    };
    await buscar(ctx);
  } catch (e) {
    console.error(e);
    if (my === seq) aviso(NAO_FOI);
  }
}

async function chatFechado(ctx, matchId) {
  try {
    const m = (await ctx.api.myMatches()).find(x => x.match_id === matchId);
    return !m || !m.chat_open;
  } catch (e) {
    console.error(e);
    return false;
  }
}

async function buscar(ctx) {
  const cur = atual;
  if (!cur) return;
  const msgs = await ctx.api.messages(cur.matchId, cur.lastId);
  if (cur === atual) adicionar(ctx, msgs);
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
