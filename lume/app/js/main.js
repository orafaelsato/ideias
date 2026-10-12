import { showScreen, aviso, limparAviso, NAO_FOI } from './ui.js';
import * as entrar from './entrar.js';
import * as consentimento from './consentimento.js';
import * as perfil from './perfil.js';
import * as descobrir from './descobrir.js';
import * as matches from './matches.js';
import * as conversa from './conversa.js';
import * as conta from './conta.js';

const telas = { entrar, consentimento, perfil, descobrir, matches, conversa, conta };
const ROTAS = ['descobrir', 'matches', 'conversa', 'conta', 'perfil'];

// The screens are hidden, not removed: after sign-out nothing of the previous
// account may stay in the DOM for the next person on this device.
function limparDados() {
  for (const f of document.forms) f.reset();
  for (const id of ['mensagens', 'lista-matches']) document.getElementById(id).replaceChildren();
  for (const id of ['card-nome', 'card-trust', 'card-conversation', 'card-sunday']) document.getElementById(id).textContent = '';
  document.getElementById('conversa-nome').textContent = 'Conversa';
  for (const id of ['card-foto', 'previa-borrada']) document.getElementById(id).removeAttribute('src');
  for (const id of ['card', 'previa-borrada', 'form-denuncia']) document.getElementById(id).hidden = true;
}

const configurado = [window.LUME_SUPABASE_URL, window.LUME_SUPABASE_ANON_KEY]
  .every(v => typeof v === 'string' && v !== '' && !v.includes('AQUI'));

if (configurado) start().catch(e => { console.error(e); showScreen('erro'); });
else showScreen('config');

async function start() {
  // Loaded only when configured, so a placeholder config makes no request.
  const api = await import('./api.js');
  const state = { userId: null, profile: undefined, consentiu: false, flash: null, cleanup: null };
  let seq = 0;
  const ctx = {
    api,
    state,
    go(hash) {
      if (location.hash === hash) route();
      else location.hash = hash;
    },
    async reloadProfile() { state.profile = await api.getMyProfile(); },
    route,
  };

  for (const t of Object.values(telas)) t.init(ctx);

  const offline = document.getElementById('offline');
  offline.hidden = navigator.onLine;
  window.addEventListener('offline', () => { offline.hidden = false; });
  window.addEventListener('online', () => { offline.hidden = true; });
  window.addEventListener('hashchange', route);
  api.onSignedOut(() => {
    state.userId = null;
    state.profile = undefined;
    state.consentiu = false;
    limparDados();
    route();
  });
  route();

  async function route() {
    const my = ++seq;
    try {
      state.cleanup?.();
      state.cleanup = null;
      limparAviso();
      const userId = await api.getUserId();
      if (my !== seq) return;
      state.userId = userId;
      if (!state.userId) return render('entrar');
      if (state.profile === undefined) {
        const profile = await api.getMyProfile();
        if (my !== seq) return;
        state.profile = profile;
        api.touch().catch(console.error);
      }
      const p = state.profile;
      if (p?.status === 'suspenso') return render('suspensa');
      if (!p) return render(state.consentiu ? 'perfil' : 'consentimento');
      if (!p.has_photo) return render('perfil');
      const [name, param] = location.hash.slice(1).split('/');
      return render(ROTAS.includes(name) ? name : 'descobrir', param);
    } catch (e) {
      console.error(e);
      if (my === seq) {
        render('erro');
        aviso(NAO_FOI);
      }
    }
  }

  function render(name, param) {
    const p = state.profile;
    document.getElementById('nav').hidden = !(p && p.has_photo && p.status === 'ativo');
    showScreen(name);
    if (state.flash) {
      aviso(state.flash);
      state.flash = null;
    }
    Promise.resolve(telas[name]?.show(ctx, param)).catch(e => { console.error(e); aviso(NAO_FOI); });
  }
}
