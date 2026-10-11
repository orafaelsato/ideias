export const NAO_FOI = 'Não foi possível fazer isso agora.';

export function showScreen(name) {
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== `tela-${name}`;
  const h = document.querySelector(`#tela-${name} h1`);
  if (h) {
    h.tabIndex = -1;
    h.focus();
  }
}

export function aviso(text) {
  const el = document.getElementById('aviso');
  el.textContent = text;
  el.hidden = false;
}

export function limparAviso() {
  const el = document.getElementById('aviso');
  el.textContent = '';
  el.hidden = true;
}
