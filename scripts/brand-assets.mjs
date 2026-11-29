// Vız işaretinden (assets/brand/viz-mark.svg) tüm mağaza ikonlarını üretir.
// Kullanım: node scripts/brand-assets.mjs  (sharp gerekir: npm i -D sharp)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const sharp = require(process.env.SHARP_PATH ?? 'sharp');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => path.join(root, 'assets', 'images', f);
const mark = readFileSync(path.join(root, 'assets', 'brand', 'viz-mark.svg'), 'utf8');
const inner = mark.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

const CREAM = '#FFF4DC';

/** İşareti 1024'lük bir kareye `scale` oranında ortalayarak yerleştirir. */
function compose({ bg, scale, monochrome = false }) {
  const s = scale;
  const offset = (1024 - 1024 * s) / 2;
  // Monokrom (Android tema ikonu): renkli dolgular boşaltılır, çizgiler ve koyu parçalar kalır → yüz okunur.
  const body = monochrome
    ? inner.replace(/fill="#(?!2A2430)[0-9A-Fa-f]{6}"/g, 'fill="none"').replace(/#2A2430/g, '#000000')
    : inner;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
    ${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}
    ${bg ? `<circle cx="512" cy="540" r="400" fill="#FFE7A6" opacity=".55"/>` : ''}
    <g transform="translate(${offset} ${offset + 20}) scale(${s})">${body}</g>
  </svg>`);
}

const jobs = [
  // iOS / App Store: 1024, opak (alfa kanalı yok), mağaza köşeleri kendisi yuvarlar
  { file: 'icon.png', svg: compose({ bg: CREAM, scale: 0.86 }), size: 1024, flatten: CREAM },
  // Android adaptif ikon: ön plan güvenli alanın (%66) içinde kalmalı
  { file: 'android-icon-foreground.png', svg: compose({ scale: 0.62 }), size: 1024 },
  { file: 'android-icon-background.png', svg: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${CREAM}"/><circle cx="512" cy="540" r="330" fill="#FFE7A6" opacity=".55"/></svg>`), size: 1024 },
  { file: 'android-icon-monochrome.png', svg: compose({ scale: 0.62, monochrome: true }), size: 1024 },
  // Açılış ekranı ve web
  { file: 'splash-icon.png', svg: compose({ scale: 1 }), size: 1024 },
  { file: 'favicon.png', svg: compose({ bg: CREAM, scale: 0.92 }), size: 48, flatten: CREAM },
  { file: 'logo-mark.png', svg: compose({ scale: 1 }), size: 512 },
];

for (const j of jobs) {
  let img = sharp(j.svg, { density: 300 }).resize(j.size, j.size);
  if (j.flatten) img = img.flatten({ background: j.flatten });
  await img.png().toFile(out(j.file));
  console.log('✓', j.file, `${j.size}px`);
}
