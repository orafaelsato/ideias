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
      await ctx.api.deleteAccount();
      // Set only after success: deleteAccount() signs out, which re-routes at
      // once, and the route triggered by go() below is the one that shows it.
      ctx.state.flash = 'Sua conta foi apagada.';
      form.confirmacao.value = '';
      ctx.go('#entrar');
    } catch (err) {
      console.error(err);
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
