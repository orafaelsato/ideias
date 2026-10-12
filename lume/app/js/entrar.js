import { NAO_FOI } from './ui.js';

export function init(ctx) {
  const form = document.getElementById('form-entrar');
  const status = document.getElementById('entrar-status');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = 'Digite um e-mail válido.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await ctx.api.sendLink(email);
      status.textContent = 'Se esse e-mail foi convidado, o link chega em instantes.';
    } catch (err) {
      console.error(err);
      status.textContent = NAO_FOI;
    } finally {
      button.disabled = false;
    }
  });
}

export function show() { document.getElementById('entrar-status').textContent = ''; }
