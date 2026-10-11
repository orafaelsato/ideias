// lume/tests/app-perfil.test.mjs — validation, creation with photo, cap, editing.
import assert from 'node:assert/strict';
import { scenario, screen, calls, expectAviso, PERFIL } from './app/harness.mjs';

const YEAR = new Date().getFullYear();

async function preencher(page, birth = 1995) {
  await page.fill('#nickname', 'Ana');
  await page.fill('#birth_year', String(birth));
  await page.check('input[name=gender][value=mulher]');
  await page.check('input[name=interested_in][value=homem]');
  await page.fill('#answer_trust', 'Confio devagar.');
  await page.fill('#answer_conversation', 'Uma na praia.');
  await page.fill('#answer_sunday', 'Café e livro.');
}

async function pngFixture(page) {
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 300;
    const g = c.getContext('2d');
    g.fillStyle = '#7D2E40';
    g.fillRect(0, 0, 300, 300);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    let s = '';
    for (const x of new Uint8Array(await blob.arrayBuffer())) s += String.fromCharCode(x);
    return btoa(s);
  });
  return { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

async function irParaPerfilNovo(page) {
  await screen(page, 'consentimento');
  await page.click('#consentir');
  await screen(page, 'perfil');
}

await scenario('validation messages', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Escolha um apelido.');
  await preencher(page, YEAR - 18);
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, `Confira o ano de nascimento. O Lume aceita quem nasceu até ${YEAR - 19}.`);
  await page.fill('#birth_year', String(YEAR - 19));
  await page.uncheck('input[name=interested_in][value=homem]');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Marque por quem você se interessa.');
  await page.check('input[name=interested_in][value=homem]');
  await page.fill('#answer_sunday', '   ');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Responda as três perguntas.');
  await page.fill('#answer_sunday', 'Café e livro.');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'Escolha uma foto.');
  assert.ok(!(await calls(page)).some(c => c[0] === 'saveProfile'));
});

await scenario('new profile with photo', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await preencher(page);
  await page.setInputFiles('#foto', await pngFixture(page));
  await page.waitForFunction(() => {
    const img = document.querySelector('#previa-borrada');
    return !img.hidden && img.src.startsWith('blob:');
  });
  await page.click('#form-perfil button[type=submit]');
  await screen(page, 'descobrir');
  const c = await calls(page);
  assert.deepEqual(c.filter(x => x[0] === 'saveProfile'), [['saveProfile', {
    nickname: 'Ana', birth_year: 1995, gender: 'mulher', interested_in: ['homem'],
    answer_trust: 'Confio devagar.', answer_conversation: 'Uma na praia.', answer_sunday: 'Café e livro.',
  }, true]]);
  assert.deepEqual(c.filter(x => x[0] === 'uploadPhotos'), [['uploadPhotos', { sharpType: 'image/jpeg', blurType: 'image/jpeg' }]]);
});

await scenario('cap reached', { state: { profile: null, fail: { saveProfile: 'lotado' } } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await preencher(page);
  await page.setInputFiles('#foto', await pngFixture(page));
  await page.waitForSelector('#previa-borrada:not([hidden])');
  await page.click('#form-perfil button[type=submit]');
  await expectAviso(page, 'O Lume está lotado por enquanto.');
  await screen(page, 'perfil');
});

await scenario('unreadable image', { state: { profile: null } }, async ({ page }) => {
  await irParaPerfilNovo(page);
  await page.setInputFiles('#foto', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('não é imagem') });
  await expectAviso(page, 'Não foi possível ler essa imagem. Tente outra.');
});

await scenario('editing keeps the photo', { state: { profile: PERFIL }, hash: '#perfil' }, async ({ page }) => {
  await screen(page, 'perfil');
  assert.equal(await page.inputValue('#nickname'), 'Ana');
  assert.equal(await page.isChecked('input[name=gender][value=mulher]'), true);
  assert.equal(await page.isChecked('input[name=interested_in][value=homem]'), true);
  assert.equal(await page.inputValue('#answer_sunday'), 'Café e livro.');
  await page.fill('#nickname', 'Ana B');
  await page.click('#form-perfil button[type=submit]');
  await screen(page, 'descobrir');
  const c = await calls(page);
  const save = c.find(x => x[0] === 'saveProfile');
  assert.equal(save[1].nickname, 'Ana B');
  assert.equal(save[2], false);
  assert.ok(!c.some(x => x[0] === 'uploadPhotos'));
});

console.log('app-perfil: all assertions passed');
