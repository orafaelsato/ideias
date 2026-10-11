import { aviso, NAO_FOI } from './ui.js';

export function init(ctx) {
  for (const b of document.querySelectorAll('.sair')) {
    b.addEventListener('click', () => ctx.api.signOut().catch(console.error));
  }

  const form = document.getElementById('form-apagar');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (form.confirmacao.value.trim().toLowerCase() !== 'apagar') {
      return aviso('Digite apagar para confirmar.');
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      ctx.state.flash = 'Sua conta foi apagada.';
      await ctx.api.deleteAccount();
      // The sign-out re-route may already have shown and consumed the flash,
      // and the route triggered by go() clears the notice: set it again.
      ctx.state.flash = 'Sua conta foi apagada.';
      form.confirmacao.value = '';
      ctx.go('#entrar');
    } catch (err) {
      console.error(err);
      ctx.state.flash = null;
      aviso(NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });
}

// No leftover confirmation from a previous visit or account.
export function show() {
  document.getElementById('confirmacao').value = '';
}
