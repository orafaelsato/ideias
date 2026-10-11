// Re-encoding through a canvas drops EXIF, including GPS. The blurred file is
// built from a 24 px version, so no detail survives to be recovered.
export const SHARP_MAX = 1080;
export const BLUR_BASE = 24;
export const BLUR_OUT = 480;

function fit(w, h, side) {
  const s = side / Math.max(w, h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

function draw(source, [w, h]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, w, h);
  return c;
}

const jpeg = c => new Promise((ok, fail) =>
  c.toBlob(b => (b ? ok(b) : fail(new Error('toBlob failed'))), 'image/jpeg', 0.85));

export async function prepare(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width: w, height: h } = bmp;
  const sharp = draw(bmp, fit(w, h, Math.min(SHARP_MAX, Math.max(w, h))));
  const tiny = draw(bmp, fit(w, h, BLUR_BASE));
  const blur = draw(tiny, fit(w, h, BLUR_OUT));
  bmp.close();
  return { sharp: await jpeg(sharp), blur: await jpeg(blur) };
}
