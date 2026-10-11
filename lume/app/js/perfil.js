import { prepare } from './photo.js';
import { aviso, NAO_FOI } from './ui.js';

const RESPOSTAS = ['answer_trust', 'answer_conversation', 'answer_sunday'];
let fotos = null;

export function init(ctx) {
  const form = document.getElementById('form-perfil');
  const previa = document.getElementById('previa-borrada');

  form.foto.addEventListener('change', async () => {
    fotos = null;
    previa.hidden = true;
    const file = form.foto.files[0];
    if (!file) return;
    try {
      fotos = await prepare(file);
      previa.src = URL.createObjectURL(fotos.blur);
      previa.hidden = false;
    } catch (e) {
      console.error(e);
      aviso('Não foi possível ler essa imagem. Tente outra.');
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const erro = validar(form, ctx.state.profile);
    if (erro) return aviso(erro);
    const fields = {
      nickname: form.nickname.value.trim(),
      birth_year: Number(form.birth_year.value),
      gender: form.gender.value,
      interested_in: [...form.querySelectorAll('[name=interested_in]:checked')].map(i => i.value),
      answer_trust: form.answer_trust.value.trim(),
      answer_conversation: form.answer_conversation.value.trim(),
      answer_sunday: form.answer_sunday.value.trim(),
    };
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      await ctx.api.saveProfile(fields, !ctx.state.profile);
      if (fotos) await ctx.api.uploadPhotos(fotos);
      fotos = null;
      await ctx.reloadProfile();
      ctx.go('#descobrir');
    } catch (err) {
      console.error(err);
      // A new profile may exist without its photo; reload so routing knows.
      await ctx.reloadProfile().catch(console.error);
      aviso(err.message === 'lotado' ? 'O Lume está lotado por enquanto.' : NAO_FOI);
    } finally {
      button.disabled = false;
    }
  });
}

function validar(form, profile) {
  if (!form.nickname.value.trim()) return 'Escolha um apelido.';
  const ano = new Date().getFullYear();
  const idade = ano - Number(form.birth_year.value);
  if (!(idade >= 19 && idade <= 80)) return `Confira o ano de nascimento. O Lume aceita quem nasceu até ${ano - 19}.`;
  if (!form.gender.value) return 'Escolha seu gênero.';
  if (!form.querySelector('[name=interested_in]:checked')) return 'Marque por quem você se interessa.';
  if (RESPOSTAS.some(n => !form[n].value.trim())) return 'Responda as três perguntas.';
  if (!fotos && !profile?.has_photo) return 'Escolha uma foto.';
  return null;
}

export function show(ctx) {
  const p = ctx.state.profile;
  if (!p) return;
  const form = document.getElementById('form-perfil');
  form.nickname.value = p.nickname;
  form.birth_year.value = p.birth_year;
  for (const n of RESPOSTAS) form[n].value = p[n];
  for (const r of form.querySelectorAll('[name=gender]')) r.checked = r.value === p.gender;
  for (const c of form.querySelectorAll('[name=interested_in]')) c.checked = p.interested_in.includes(c.value);
}
