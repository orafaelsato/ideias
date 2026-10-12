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

// The endpoints are set in index.html and replaced at deploy time. Posting to
// an unset or still-placeholder URL would hit the host's own path: on a host
// with an SPA catch-all that answers 200, the person would be told they joined
// a list that recorded nothing. So refuse, loudly, and never silently succeed.
function lumeConfigurado(url) {
  return typeof url === 'string' && url !== '' && url.indexOf('AQUI') === -1;
}
var NAO_CONFIGURADO = 'Esta página ainda não está configurada para receber cadastros. '
  + 'Nada foi enviado.';

// One POST, one shape: JSON body, rejected on anything but a 2xx so the
// caller's catch covers a dead network and a refusing server alike. The
// timeout keeps a hanging request from leaving "Enviando…" on screen forever.
function lumePost(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r;
  });
}

function lumeMark(field, invalid) {
  if (invalid) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

// One flight at a time. Three fast clicks used to mean three list entries, and
// the success criterion is a count.
var enviando = false;
var contando = false;

document.getElementById('waitlist').addEventListener('submit', function (ev) {
  ev.preventDefault();
  if (enviando) return;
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
  if (!lumeConfigurado(window.LUME_ENDPOINT)) {
    console.error('LUME_ENDPOINT is unset or still a placeholder:', window.LUME_ENDPOINT);
    status.textContent = NAO_CONFIGURADO;
    return;
  }

  // Nothing is cleared here, on either outcome: a failed send must leave what
  // the person typed exactly where it was so a retry is one click.
  enviando = true;
  status.textContent = 'Enviando…';
  lumePost(window.LUME_ENDPOINT, { email: email.value.trim(), city: city.value.trim() })
    .then(function () {
      status.textContent = 'Pronto, você está na lista. Avisaremos quando o Lume abrir na sua cidade.';
    })
    .catch(function (e) {
      // Four causes land here — a refused CORS preflight, a 4xx/5xx, the
      // 15 s timeout and an offline visitor — and retrying only helps the
      // last one. The console line is how the owner tells them apart.
      console.error(e);
      status.textContent = 'Não conseguimos enviar agora. Tente de novo — o que você escreveu continua aqui.';
    })
    .then(function () { enviando = false; });
});

// The optional gender counter. It lives outside #waitlist and posts only the
// bucket, so an answer is never serialised next to an e-mail address. Whatever
// receives both POSTs still sees one IP minutes apart, which is why the page
// promises separation rather than impossibility.
document.getElementById('contador-genero').addEventListener('click', function (ev) {
  var botao = ev.target.closest('button[data-bucket]');
  if (!botao || contando) return;
  var aviso = document.getElementById('contador-status');
  var botoes = document.querySelectorAll('#contador-genero button[data-bucket]');
  if (!lumeConfigurado(window.LUME_COUNTER)) {
    console.error('LUME_COUNTER is unset or still a placeholder:', window.LUME_COUNTER);
    aviso.textContent = NAO_CONFIGURADO;
    return;
  }
  contando = true;
  lumePost(window.LUME_COUNTER, { bucket: botao.dataset.bucket })
    .then(function () {
      // One answer per visit: the 40% is a proportion, so a held-down button
      // would move the number the decision turns on.
      botao.setAttribute('aria-pressed', 'true');
      for (var i = 0; i < botoes.length; i++) botoes[i].disabled = true;
      aviso.textContent = 'Obrigado. Sua resposta foi contada separadamente do cadastro, '
        + 'sem o seu e-mail.';
    })
    .catch(function (e) {
      console.error(e);
      aviso.textContent = 'Não conseguimos registrar agora. Pode tentar de novo.';
      contando = false;
    });
});
