// README'nin hareketli görsellerini üretir (docs/readme/*.svg). Arı, uygulamadaki Vız çiziminin aynısıdır.
// GitHub SVG içindeki CSS animasyonlarını oynatır; "hareketi azalt" ayarı açık olan kişide görsel durur.
// Kullanım: npm run gen:readme-art
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs/readme');
const font = readFileSync(path.join(out, 'baloo2-subset.woff')).toString('base64');
const INK = '#2A2430', HONEY = '#FFC531', DEEP = '#F0A20C', CREAM = '#FFF4DC';
const f1 = (n) => Number(n.toFixed(1));

const FONT = `@font-face{font-family:'Baloo';src:url(data:font/woff;base64,${font}) format('woff')}text{font-family:'Baloo','Trebuchet MS',sans-serif;font-weight:800;fill:${INK}}`;
const CALM = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

/** Vız: 1024'lük çizim. Kanatlar çırpar, göz kırpar. */
const bee = `<g transform="translate(-512 -480)" stroke-linejoin="round" stroke-linecap="round">
<g stroke="${INK}" stroke-width="22"><g class="w1"><ellipse cx="330" cy="330" rx="150" ry="98" transform="rotate(-38 330 330)" fill="#DDEFFA"/></g><g class="w2"><ellipse cx="470" cy="300" rx="128" ry="86" transform="rotate(-8 470 300)" fill="#EEF7FD"/></g>
<path d="M205 708L148 742L214 748Z" fill="${INK}" stroke-width="16"/><ellipse cx="410" cy="610" rx="235" ry="190" transform="rotate(-18 410 610)" fill="${HONEY}"/></g>
<g clip-path="url(#abd)" fill="${INK}"><path d="M250 380L330 360L420 860L330 880Z"/><path d="M110 440L190 420L280 900L190 920Z"/></g>
<ellipse cx="410" cy="610" rx="235" ry="190" transform="rotate(-18 410 610)" fill="none" stroke="${INK}" stroke-width="22"/>
<g stroke="${INK}" stroke-width="22" fill="none"><path d="M600 300C585 220 545 175 490 150"/><path d="M720 296C745 215 790 175 850 160"/></g>
<circle cx="482" cy="146" r="34" fill="${INK}"/><circle cx="858" cy="156" r="34" fill="${INK}"/>
<circle cx="660" cy="480" r="220" fill="${HONEY}" stroke="${INK}" stroke-width="22"/>
<ellipse cx="545" cy="565" rx="44" ry="27" fill="#FF8F73" opacity=".75"/><ellipse cx="800" cy="565" rx="44" ry="27" fill="#FF8F73" opacity=".75"/>
<g class="eyes"><ellipse cx="600" cy="465" rx="50" ry="60" fill="#fff" stroke="${INK}" stroke-width="14"/><ellipse cx="735" cy="465" rx="50" ry="60" fill="#fff" stroke="${INK}" stroke-width="14"/><circle cx="612" cy="478" r="31" fill="${INK}"/><circle cx="747" cy="478" r="31" fill="${INK}"/><circle cx="624" cy="462" r="11" fill="#fff"/><circle cx="759" cy="462" r="11" fill="#fff"/></g>
<path d="M622 580Q672 630 722 580" fill="none" stroke="${INK}" stroke-width="20"/></g>`;
const BEE_DEFS = '<clipPath id="abd"><ellipse cx="410" cy="610" rx="235" ry="190" transform="rotate(-18 410 610)"/></clipPath>';
const BEE_CSS = `.w1,.w2{transform-box:fill-box;transform-origin:85% 90%;animation:flap .16s ease-in-out infinite alternate}.w2{animation-delay:-.08s}@keyframes flap{from{transform:rotate(-14deg) scaleY(1)}to{transform:rotate(12deg) scaleY(.72)}}.eyes{transform-box:fill-box;transform-origin:center;animation:blink 4.2s infinite}@keyframes blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}`;

const hex = (x, y, r, attr) => `<path d="M${[0, 1, 2, 3, 4, 5].map((i) => `${f1(x + r * Math.cos((Math.PI / 3) * i))} ${f1(y + r * Math.sin((Math.PI / 3) * i))}`).join('L')}Z" ${attr}/>`;

/** Kontrol noktalarından geçen yumuşak eğri (Catmull-Rom), eşit aralıklı örneklenir. */
function sample(points, count) {
  const dense = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let s = 0; s < 40; s++) {
      const t = s / 40;
      dense.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
    }
  }
  dense.push(points.at(-1));
  const len = [0];
  for (let i = 1; i < dense.length; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  let j = 0;
  return { total: len.at(-1), pts: Array.from({ length: count + 1 }, (_, i) => {
    const want = (len.at(-1) * i) / count;
    while (j < len.length - 2 && len[j + 1] < want) j++;
    const t = (want - len[j]) / (len[j + 1] - len[j] || 1);
    return [0, 1].map((k) => dense[j][k] + (dense[j + 1][k] - dense[j][k]) * t);
  }) };
}

function hero(file, tagline, alt) {
  const W = 1200, H = 440, T = 13; // saniye
  // Soldan girer, başlığın üstünden süzülür, takla atar, kavanoza uğrar ve sağdan çıkar
  const route = [[-90, 330], [70, 250], [190, 90], [360, 62], [520, 92], [640, 170], [722, 262], [806, 226], [790, 128], [706, 116], [682, 206], [760, 300], [870, 250], [960, 120], [1050, 96], [1150, 170], [1300, 110]];
  const N = 72, { pts, total } = sample(route, N);
  const FLY = 88; // döngünün yüzde kaçı uçuş
  const frames = pts.map(([x, y], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], dir = dx < -2 ? -1 : 1;
    const tilt = Math.max(-28, Math.min(28, (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI)) * 0.6;
    return `${f1((i / N) * FLY)}%{transform:translate(${f1(x)}px,${f1(y)}px) scale(${dir},1) rotate(${f1(tilt)}deg)}`;
  }).join('');
  const d = `M${pts.map((p) => p.map(f1).join(' ')).join('L')}`;
  const cells = [];
  const R = 38, dx = R * 1.5, dy = R * Math.sqrt(3);
  for (let c = 0; c < 24; c++) for (let r = -1; r < 8; r++) {
    const x = c * dx - 10, y = r * dy + (c % 2 ? dy / 2 : 0);
    const edge = Math.min(x + y * 0.55, W - x + (H - y) * 0.45);
    if (edge > 165) continue;
    const k = (c * 7 + r * 13 + 70) % 9;
    cells.push(hex(x, y, R - 3, `class="c" style="animation-delay:-${f1(k * 0.7)}s" fill="${k % 3 === 0 ? HONEY : k % 3 === 1 ? '#FFD978' : '#FFE7AE'}"`));
  }
  const flower = (x, y, s, col, del) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="sway" style="animation-delay:-${del}s"><path d="M0 0C-4 -30 4 -50 0 -78" stroke="#1F9E73" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M0 -30C18 -46 30 -40 34 -32C22 -22 10 -22 0 -30Z" fill="#1F9E73"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-100" rx="13" ry="20" fill="${col}" transform="rotate(${a} 0 -82)"/>`).join('')}<circle cx="0" cy="-82" r="11" fill="${HONEY}"/></g></g>`;
  const jar = `<g transform="translate(948 188)">
<clipPath id="jar"><path d="M14 40Q0 48 0 70V176Q0 204 28 204H132Q160 204 160 176V70Q160 48 146 40Z"/></clipPath>
<path d="M14 40Q0 48 0 70V176Q0 204 28 204H132Q160 204 160 176V70Q160 48 146 40Z" fill="#fff" opacity=".85"/>
<g clip-path="url(#jar)"><g class="fill"><path class="wave" d="M-160 96Q-140 84 -120 96T-80 96T-40 96T0 96T40 96T80 96T120 96T160 96T200 96T240 96T280 96T320 96V260H-160Z" fill="${DEEP}"/><path class="wave b" d="M-160 104Q-140 92 -120 104T-80 104T-40 104T0 104T40 104T80 104T120 104T160 104T200 104T240 104T280 104T320 104V260H-160Z" fill="${HONEY}"/></g></g>
<path d="M14 40Q0 48 0 70V176Q0 204 28 204H132Q160 204 160 176V70Q160 48 146 40Z" fill="none" stroke="${INK}" stroke-width="7"/>
<rect x="8" y="14" width="144" height="28" rx="10" fill="#E8603F" stroke="${INK}" stroke-width="7"/><path d="M22 74V120" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".9"/>
<g transform="translate(80 144)">${hex(0, 0, 30, `fill="${CREAM}" stroke="${INK}" stroke-width="5"`)}<path d="M-11 3L-3 11L13 -8" fill="none" stroke="#1F9E73" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g></g>`;
  const drops = [0, 1, 2].map((i) => `<path class="drop" style="animation-delay:-${f1(i * 1.1)}s" d="M1028 0C1040 20 1044 28 1044 36A16 16 0 0 1 1012 36C1012 28 1016 20 1028 0Z" fill="${DEEP}" stroke="${INK}" stroke-width="4"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${alt}"><title>${alt}</title><defs>${BEE_DEFS}<clipPath id="card"><rect width="${W}" height="${H}" rx="32"/></clipPath><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFBF1"/><stop offset="1" stop-color="${CREAM}"/></linearGradient><mask id="reveal" maskUnits="userSpaceOnUse" x="-120" y="0" width="1500" height="${H}"><path class="ink" d="${d}" fill="none" stroke="#fff" stroke-width="16"/></mask></defs>
<style>${FONT}${BEE_CSS}
.fly{animation:fly ${T}s linear infinite}@keyframes fly{${frames}100%{transform:translate(1300px,110px)}}
.bob{animation:bob 1.1s ease-in-out infinite alternate}@keyframes bob{from{transform:translateY(-5px)}to{transform:translateY(6px)}}
.ink{stroke-dasharray:${Math.ceil(total)} ${Math.ceil(total)};animation:ink ${T}s linear infinite}@keyframes ink{0%{stroke-dashoffset:${Math.ceil(total)}}${FLY}%{stroke-dashoffset:0}100%{stroke-dashoffset:0}}
.trail{animation:trail ${T}s linear infinite}@keyframes trail{0%,80%{opacity:.75}94%,100%{opacity:0}}
.c{animation:glow 5.6s ease-in-out infinite}@keyframes glow{0%,100%{opacity:.5}50%{opacity:1}}
.sway{animation:sway 3.4s ease-in-out infinite alternate}@keyframes sway{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.wave{animation:wave 3.2s linear infinite}.wave.b{animation-duration:2.3s;animation-direction:reverse}@keyframes wave{to{transform:translateX(80px)}}
.fill{animation:fill ${T}s ease-in-out infinite}@keyframes fill{0%{transform:translateY(74px)}85%{transform:translateY(-30px)}100%{transform:translateY(74px)}}
.drop{animation:drop 3.3s cubic-bezier(.5,0,.9,.6) infinite}@keyframes drop{0%{transform:translateY(-60px);opacity:0}15%{opacity:1}72%{transform:translateY(142px);opacity:1}78%,100%{transform:translateY(150px);opacity:0}}
.l{animation:hop ${T}s ease-in-out infinite}@keyframes hop{0%,14%{transform:translateY(0)}17%{transform:translateY(-16px)}21%,100%{transform:translateY(0)}}${CALM}</style>
<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#bg)"/>${cells.join('')}
<path d="M0 404Q150 372 320 398T660 394T980 396T1200 386V440H0Z" fill="#CFEBD9"/><path d="M0 420Q200 396 420 416T840 412T1200 408V440H0Z" fill="#A9DCC0"/>
${flower(214, 416, 0.9, '#F48FB1', 0.4)}${flower(300, 424, 0.62, '#C3A6F2', 1.6)}${flower(640, 420, 0.55, '#7FB7E8', 0.9)}${flower(858, 420, 0.8, '#FF8F73', 2.2)}${flower(1140, 414, 0.7, '#F48FB1', 1.1)}
${drops}${jar}
<g font-size="112">${[...'Homeaner'].reduce((acc, ch) => { const adv = { H: 80, o: 66, m: 98, e: 63, a: 62, n: 65, r: 46 }[ch]; acc.s += `<text class="l" style="animation-delay:${f1(acc.i * 0.12)}s" x="${acc.x}" y="238">${ch}</text>`; acc.x += adv; acc.i++; return acc; }, { s: '', x: 196, i: 0 }).s}</g>
<text x="200" y="292" font-size="32" style="fill:#7A5A10">${tagline}</text>
<g mask="url(#reveal)"><path class="trail" d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 15"/></g>
<g class="fly"><g class="bob"><g transform="scale(.125)">${bee}</g></g></g></g></svg>`;
  writeFileSync(path.join(out, file), svg);
  return svg.length;
}

/** "Nasıl çalışır": dört adım, aralarında uçan küçük arı. */
function flow(file, steps, alt) {
  const W = 1200, H = 210, T = 8;
  const icon = [
    `<rect x="-24" y="-28" width="48" height="58" rx="9" fill="#fff" stroke="${INK}" stroke-width="5"/><path d="M-12 -10H12M-12 4H12M-12 18H4" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`,
    `<rect x="-32" y="-20" width="64" height="46" rx="11" fill="#fff" stroke="${INK}" stroke-width="5"/><path d="M-12 -20L-6 -30H6L12 -20" fill="#fff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><circle cy="4" r="13" fill="#DDEFFA" stroke="${INK}" stroke-width="5"/>`,
    `<circle r="28" fill="#1F9E73" stroke="${INK}" stroke-width="5"/><path d="M-12 1L-3 10L14 -9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M0 -34C18 -8 24 2 24 12A24 24 0 0 1 -24 12C-24 2 -18 -8 0 -34Z" fill="${DEEP}" stroke="${INK}" stroke-width="5"/><path d="M-11 12A11 11 0 0 0 -2 22" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  ];
  const X = [150, 450, 750, 1050];
  const kf = [];
  X.forEach((x, i) => { const a = (i / 4) * 100; kf.push(`${f1(a + 3)}%,${f1(a + 17)}%{transform:translate(${x}px,34px)}`); if (i < 3) kf.push(`${f1(a + 22.5)}%{transform:translate(${x + 150}px,14px) rotate(8deg)}`); });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${alt}"><title>${alt}</title><defs>${BEE_DEFS}</defs><style>${FONT}${BEE_CSS}
.fly{animation:fly ${T}s ease-in-out infinite}@keyframes fly{0%{transform:translate(-60px,20px)}${kf.join('')}97%,100%{transform:translate(1270px,10px)}}
.s{transform-box:fill-box;transform-origin:center;animation:pop ${T}s ease-in-out infinite}@keyframes pop{0%,2%{transform:scale(1)}7%{transform:scale(1.13)}16%{transform:scale(1.08)}22%,100%{transform:scale(1)}}
.dash{stroke-dasharray:3 14;animation:dash 1s linear infinite}@keyframes dash{to{stroke-dashoffset:-17}}${CALM}</style>
${X.slice(0, 3).map((x) => `<path class="dash" d="M${x + 62} 108H${x + 238}" stroke="${DEEP}" stroke-width="6" stroke-linecap="round"/>`).join('')}
${X.map((x, i) => `<g transform="translate(${x} 108)"><g class="s" style="animation-delay:${(i * T) / 4}s">${hex(0, 0, 58, `fill="${i % 2 ? '#FFE7AE' : HONEY}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"`)}${icon[i]}</g></g><rect x="${x - 92}" y="172" width="184" height="36" rx="18" fill="${CREAM}"/><text x="${x}" y="198" font-size="23" text-anchor="middle">${steps[i]}</text>`).join('')}
<g class="fly"><g transform="scale(.062)">${bee}</g></g></svg>`;
  writeFileSync(path.join(out, file), svg);
  return svg.length;
}

/** Mimari: kutular ve aralarında akan bal damlaları. */
function arch(file, n, alt) {
  const box = ([x, y, w, title, sub, fill]) => `<g transform="translate(${x} ${y})"><rect width="${w}" height="92" rx="22" fill="${fill}" stroke="${INK}" stroke-width="5"/><text x="${w / 2}" y="42" font-size="27" text-anchor="middle">${title}</text><text x="${w / 2}" y="70" font-size="18" text-anchor="middle" style="fill:#5C4A1E">${sub}</text></g>`;
  const boxes = [
    [20, 124, 260, n.app, 'iOS · Android · web', HONEY],
    [470, 20, 280, n.gate, n.gateSub, '#FFE7AE'],
    [940, 20, 240, 'Claude Haiku', n.claude, '#FFD9CC'],
    [470, 228, 280, 'Supabase', n.db, '#BFE8D3'],
    [940, 174, 240, n.push, n.pushSub, '#DDEFFA'],
    [940, 292, 240, 'RevenueCat', n.rc, '#E9DEFB'],
  ];
  const wires = ['M280 160C370 160 370 66 470 66', 'M750 66H940', 'M280 180C370 180 370 274 470 274', 'M610 112V228', 'M750 258C840 258 850 220 940 220', 'M940 338C850 338 840 296 750 296'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 404" role="img" aria-label="${alt}"><title>${alt}</title><style>${FONT}
.w{fill:none;stroke:${DEEP};stroke-width:6;stroke-linecap:round;stroke-dasharray:2 15;animation:go 1s linear infinite}@keyframes go{to{stroke-dashoffset:-17}}${CALM}</style>${wires.map((d) => `<path class="w" d="${d}"/>`).join('')}${boxes.map(box).join('')}</svg>`;
  writeFileSync(path.join(out, file), svg);
  return svg.length;
}

const sizes = [
  arch('arch.svg', { app: 'Uygulama', gate: 'Vız kapısı', gateSub: 'kota ve maliyet kontrolü', claude: 'yorum yapar', db: 'aileler birbirini görmez', push: 'Bildirimler', pushSub: 'zamanlanmış işler', rc: 'abonelik' }, 'Uygulama, Vız kapısı üzerinden Claude ile, doğrudan Supabase ile konuşur; RevenueCat aboneliği, zamanlanmış işler bildirimleri yönetir'),
  arch('arch.en.svg', { app: 'App', gate: 'Vız gateway', gateSub: 'quota and cost control', claude: 'reviews', db: 'families kept apart', push: 'Notifications', pushSub: 'scheduled jobs', rc: 'subscriptions' }, 'The app talks to Claude through the Vız gateway and directly to Supabase; RevenueCat handles subscriptions and scheduled jobs send notifications'),
  hero('hero.svg', 'Ev işleri aile oyununa dönüşsün.', 'Homeaner: uçan arı Vız, bal kavanozu ve petekler'),
  hero('hero.en.svg', 'Family chores, turned into a game.', 'Homeaner: Vız the bee flying past a honey jar'),
  flow('flow.svg', ['Görev ver', 'Fotoğrafla', 'Onayla', 'Bal kazan'], 'Nasıl çalışır: görev ver, fotoğrafla, onayla, bal kazan'),
  flow('flow.en.svg', ['Assign', 'Snap', 'Approve', 'Earn honey'], 'How it works: assign, snap, approve, earn honey'),
];
console.log('docs/readme hazır:', sizes.map((s) => `${Math.round(s / 1024)} KB`).join(', '));
