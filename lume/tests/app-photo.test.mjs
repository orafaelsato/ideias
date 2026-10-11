// lume/tests/app-photo.test.mjs — re-encoding strips EXIF; the blurred file keeps no detail.
import assert from 'node:assert/strict';
import { openApp } from './app/harness.mjs';

const { browser, page } = await openApp({ state: { userId: null } });
try {
  const r = await page.evaluate(async () => {
    const { prepare } = await import(new URL('js/photo.js', location.href));
    function checker(w, h, sq) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      for (let y = 0; y < h; y += sq) for (let x = 0; x < w; x += sq) {
        g.fillStyle = ((x / sq + y / sq) % 2) ? '#000' : '#fff';
        g.fillRect(x, y, sq, sq);
      }
      return c;
    }
    const toBlob = (c, type) => new Promise(ok => c.toBlob(ok, type));
    async function stats(blob) {
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let s = 0, s2 = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { s += d[i]; s2 += d[i] * d[i]; n++; }
      return { w: c.width, h: c.height, sd: Math.sqrt(s2 / n - (s / n) ** 2) };
    }
    const latin1 = async b => new TextDecoder('latin1').decode(await b.arrayBuffer());

    const square = await prepare(await toBlob(checker(960, 960, 10), 'image/png'));
    const wide = await prepare(await toBlob(checker(3000, 2000, 10), 'image/png'));

    // Splice an APP1 EXIF segment carrying a fake GPS tag right after SOI.
    const jpg = new Uint8Array(await (await toBlob(checker(200, 200, 10), 'image/jpeg')).arrayBuffer());
    const payload = new TextEncoder().encode('Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0GPSLAT-23.55');
    const seg = new Uint8Array(4 + payload.length);
    seg.set([0xFF, 0xE1, (payload.length + 2) >> 8, (payload.length + 2) & 255]);
    seg.set(payload, 4);
    const withExif = new Uint8Array(jpg.length + seg.length);
    withExif.set(jpg.subarray(0, 2));
    withExif.set(seg, 2);
    withExif.set(jpg.subarray(2), 2 + seg.length);
    const input = new Blob([withExif], { type: 'image/jpeg' });
    const cleaned = await prepare(input);
    const clean = async b => { const t = await latin1(b); return !t.includes('GPSLAT') && !t.includes('Exif'); };

    return {
      types: [square.sharp.type, square.blur.type],
      squareSharp: await stats(square.sharp),
      squareBlur: await stats(square.blur),
      wideSharp: await stats(wide.sharp),
      wideBlur: await stats(wide.blur),
      inputHasGps: (await latin1(input)).includes('GPSLAT'),
      sharpClean: await clean(cleaned.sharp),
      blurClean: await clean(cleaned.blur),
    };
  });

  assert.deepEqual(r.types, ['image/jpeg', 'image/jpeg']);
  assert.deepEqual([r.squareSharp.w, r.squareSharp.h], [960, 960], 'small photos keep their size');
  assert.ok(r.squareSharp.sd > 100, `sharp keeps detail (sd ${r.squareSharp.sd})`);
  assert.deepEqual([r.squareBlur.w, r.squareBlur.h], [480, 480]);
  assert.ok(r.squareBlur.sd < 12, `blur keeps no detail (sd ${r.squareBlur.sd})`);
  assert.deepEqual([r.wideSharp.w, r.wideSharp.h], [1080, 720], 'sharp is capped at 1080 on the long side');
  assert.deepEqual([r.wideBlur.w, r.wideBlur.h], [480, 320]);
  assert.ok(r.inputHasGps, 'the fixture really carries a GPS tag');
  assert.ok(r.sharpClean && r.blurClean, 'EXIF and GPS are gone after preparation');
} finally {
  await browser.close();
}
console.log('app-photo: all assertions passed');
