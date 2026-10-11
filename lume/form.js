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

// One POST, one shape: JSON body, rejected on anything but a 2xx so the
// caller's catch covers a dead network and a refusing server alike.
function lumePost(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r;
  });
}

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

  // Nothing is cleared here, on either outcome: a failed send must leave what
  // the person typed exactly where it was so a retry is one click.
  status.textContent = 'Enviando…';
  lumePost(window.LUME_ENDPOINT, { email: email.value.trim(), city: city.value.trim() })
    .then(function () {
      status.textContent = 'Pronto, você está na lista. Avisaremos quando o Lume abrir na sua cidade.';
    })
    .catch(function () {
      status.textContent = 'Não conseguimos enviar agora. Tente de novo — o que você escreveu continua aqui.';
    });
});

// The optional gender counter. It lives outside #waitlist and posts only the
// bucket, so an answer can never be joined to an e-mail address.
document.getElementById('contador-genero').addEventListener('click', function (ev) {
  var botao = ev.target.closest('button[data-bucket]');
  if (!botao) return;
  var aviso = document.getElementById('contador-status');
  lumePost(window.LUME_COUNTER, { bucket: botao.dataset.bucket })
    .then(function () {
      aviso.textContent = 'Obrigado. Sua resposta foi contada sem nenhuma ligação com seu e-mail.';
    })
    .catch(function () {
      aviso.textContent = 'Não conseguimos registrar agora. Pode tentar de novo.';
    });
});
