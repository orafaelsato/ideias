import { aviso, NAO_FOI } from './ui.js';

let fila = [];
let seq = 0;

export function init(ctx) {
  document.getElementById('curtir').addEventListener('click', () => decidir(ctx, 'like'));
  document.getElementById('passar').addEventListener('click', () => decidir(ctx, 'pass'));
}

export async function show(ctx) {
  const my = ++seq;
  // Nothing from a previous visit or account may stay visible or clickable while loading.
  fila = [];
  document.getElementById('card').hidden = true;
  document.getElementById('deck-vazio').hidden = true;
  document.getElementById('card-foto').removeAttribute('src');
  try {
    const nova = await ctx.api.deck();
    if (my !== seq) return;
    fila = nova;
    await mostrar(ctx);
  } catch (e) {
    console.error(e);
    if (my === seq) aviso(NAO_FOI);
  }
}

async function decidir(ctx, acao) {
  const atual = fila[0];
  if (!atual) return;
  const my = ++seq;
  const botoes = document.querySelectorAll('#card button');
  botoes.forEach(b => { b.disabled = true; });
  try {
    await ctx.api[acao](atual.id);
    if (my !== seq) return;
    fila.shift();
    if (!fila.length) {
      try {
        const nova = await ctx.api.deck();
        if (my !== seq) return;
        fila = nova;
      } catch (e) {
        // The decision went through; do not leave the answered card on screen.
        console.error(e);
        if (my !== seq) return;
        fila = [];
        await mostrar(ctx);
        aviso(NAO_FOI);
        return;
      }
    }
    await mostrar(ctx);
  } catch (e) {
    console.error(e);
    if (my === seq) aviso(NAO_FOI);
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
