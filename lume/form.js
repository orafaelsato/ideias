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

function lumeMark(field, invalid) {
  if (invalid) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

document.getElementById('waitlist').addEventListener('submit', function (ev) {
  ev.preventDefault();
  var status = document.getElementById('status');
  var email = document.getElementById('email');
  var city = document.getElementById('city');
  var consent = document.getElementById('consent');

  var r = lumeValidate(email.value, city.value);
  if (!r.ok) {
    // Ask the validator which field is at fault instead of restating its rules:
    // with a valid city supplied, a remaining failure can only be the e-mail.
    var culprit = lumeValidate(email.value, 'Cidade').ok ? city : email;
    lumeMark(email, culprit === email);
    lumeMark(city, culprit === city);
    lumeMark(consent, false);
    status.textContent = r.erro;
    culprit.focus();
    return;
  }
  lumeMark(email, false);
  lumeMark(city, false);
  if (!consent.checked) {
    lumeMark(consent, true);
    status.textContent = 'Marque a caixa de consentimento para entrar na lista.';
    consent.focus();
    return;
  }
  lumeMark(consent, false);
  // The actual send belongs to Task 5.
  status.textContent = 'Pronto, você está na lista. Avisaremos quando o Lume abrir na sua cidade.';
});
