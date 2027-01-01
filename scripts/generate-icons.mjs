import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/icons');

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Renders an Apple-style squircle icon with a crisp open-book + AI 4-point spark glyph.
 * Uses 4x4 supersampling for smooth anti-aliased edges at 16px, 48px, and 128px.
 */
function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const invSamples = 1 / (samples * samples);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          // Normalized coordinates in [-1, 1]
          const u = ((px + (sx + 0.5) / samples) / size) * 2 - 1;
          const v = ((py + (sy + 0.5) / samples) / size) * 2 - 1;

          // Apple squircle (superellipse n = 4.6)
          const margin = 0.90;
          const superVal = Math.pow(Math.abs(u / margin), 4.6) + Math.pow(Math.abs(v / margin), 4.6);
          if (superVal > 1.0) continue;

          // Background gradient: iOS vibrant blue (#1488FF) to indigo (#5856D6)
          const gradT = clamp((u * 0.35 + v * 0.65 + 1) * 0.5, 0, 1);
          let r = lerp(20, 88, gradT);
          let g = lerp(136, 86, gradT);
          let b = lerp(255, 214, gradT);

          // Subtle top sheen
          const sheen = Math.max(0, 1 - (v + 0.95) * 1.1) * 0.16;
          r = lerp(r, 255, sheen);
          g = lerp(g, 255, sheen);
          b = lerp(b, 255, sheen);

          // Inner subtle rim highlight near edge
          if (superVal > 0.86) {
            const rim = ((superVal - 0.86) / 0.14) * 0.15;
            r = lerp(r, 255, rim);
            g = lerp(g, 255, rim);
            b = lerp(b, 255, rim);
          }

          // White minimalist JoyDict glyph:
          // 1) Open ring "O" / lens on center-left + crisp 4-point AI spark on top-right
          const ox = u + 0.04;
          const oy = v - 0.05;
          const distO = Math.hypot(ox, oy);
          const outerR = 0.44;
          const innerR = 0.24;

          // Leave a clean break on top-right of ring for the AI spark
          const inBreak = u > 0.04 && v < -0.02;
          let inGlyph = distO <= outerR && distO >= innerR && !inBreak;

          // 2) Crisp 4-point AI spark centered at (0.31, -0.31)
          const sxp = u - 0.31;
          const syp = v + 0.31;
          const sparkRadius = 0.25;
          const sparkMetric = Math.pow(Math.abs(sxp) / sparkRadius, 0.62) + Math.pow(Math.abs(syp) / sparkRadius, 0.62);
          if (sparkMetric <= 1.0) {
            inGlyph = true;
          }

          if (inGlyph) {
            r = 255;
            g = 255;
            b = 255;
          }

          rAcc += r;
          gAcc += g;
          bAcc += b;
          aAcc += 255;
        }
      }

      const idx = (py * size + px) * 4;
      if (aAcc > 0) {
        const count = aAcc / 255;
        rgba[idx] = Math.round(rAcc / count);
        rgba[idx + 1] = Math.round(gAcc / count);
        rgba[idx + 2] = Math.round(bAcc / count);
        rgba[idx + 3] = Math.round(aAcc * invSamples);
      }
    }
  }

  return encodePNG(size, size, rgba);
}

fs.mkdirSync(outDir, { recursive: true });
for (const size of [16, 48, 128]) {
  const png = renderIcon(size);
  const filePath = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Generated ${filePath} (${size}x${size})`);
}
