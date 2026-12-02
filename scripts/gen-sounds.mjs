// Ses efektlerini kodla üretir (telif yok, dosya küçük): zil ve Vız'ın vızıltısı.
// Kullanım: node scripts/gen-sounds.mjs  → assets/sounds/*.wav
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/sounds');

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767 * 0.9, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

// Küçük zil: iki vuruş, metalik (uyumsuz kısmi sesler), sönümlenen
function bell() {
  const len = Math.round(RATE * 1.3);
  const s = new Float32Array(len);
  const partials = [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]];
  for (const [start, f0] of [[0, 1318.5], [0.16, 1568]]) {
    const off = Math.round(start * RATE);
    for (let i = 0; i + off < len; i++) {
      const t = i / RATE;
      let v = 0;
      for (const [m, a] of partials) v += a * Math.sin(2 * Math.PI * f0 * m * t) * Math.exp(-t * (3 + m * 1.5));
      s[i + off] += v * 0.32 * Math.min(1, t * 400);
    }
  }
  return s;
}

// Vızıltı: kanat çırpışı gibi titreşen alçak ses, yükselip alçalan
function buzz() {
  const len = Math.round(RATE * 1.1);
  const s = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / RATE;
    const f = 210 + 35 * Math.sin(2 * Math.PI * 2.2 * t);
    phase += f / RATE;
    const saw = 2 * (phase % 1) - 1;
    const flutter = 0.65 + 0.35 * Math.sin(2 * Math.PI * 38 * t);
    const env = Math.sin(Math.PI * Math.min(1, t / 1.1));
    s[i] = saw * flutter * env * 0.22;
  }
  // Sert kenarları yumuşat (basit alçak geçiren)
  for (let i = 1; i < len; i++) s[i] = s[i - 1] * 0.6 + s[i] * 0.4;
  return s;
}

mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'bell.wav'), wav(bell()));
writeFileSync(path.join(out, 'buzz.wav'), wav(buzz()));
console.log('yazıldı: assets/sounds/bell.wav, buzz.wav');
