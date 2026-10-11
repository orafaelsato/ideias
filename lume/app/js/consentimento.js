// Consent lives in memory until the first profile save, which records
// consented_at in the database. Nothing is written before that.
export function init(ctx) {
  document.getElementById('consentir').addEventListener('click', () => {
    ctx.state.consentiu = true;
    ctx.go('#perfil');
  });
  document.getElementById('recusar').addEventListener('click', () => ctx.api.signOut());
}

export function show() {}
