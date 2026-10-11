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
