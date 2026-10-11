'use strict';
function lumeValidate(email, city) {
  var e = String(email == null ? '' : email).trim();
  var c = String(city == null ? '' : city).trim();
  if (!e) return { ok: false, erro: 'Escreva seu e-mail para entrar na lista.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) {
    return { ok: false, erro: 'Esse e-mail parece incompleto. Confira se tem @ e o domínio.' };
  }
  if (!c) return { ok: false, erro: 'Diga sua cidade para avisarmos quando abrirmos aí.' };
  return { ok: true, erro: null };
}
window.lumeValidate = lumeValidate;

document.getElementById('waitlist').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var status = document.getElementById('status');
  var r = lumeValidate(
    document.getElementById('email').value,
    document.getElementById('city').value
  );
  if (!r.ok) { status.textContent = r.erro; return; }
  if (!document.getElementById('consent').checked) {
    status.textContent = 'Marque a caixa de consentimento para entrar na lista.';
    return;
  }
  // The actual send belongs to Task 5.
  status.textContent = 'Pronto, você está na lista. Avisaremos quando o Lume abrir na sua cidade.';
});
