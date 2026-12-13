import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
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
  return Buffer.concat([len, combined, crcBuf]);
}

function createJarvisIconPng(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 0.92;
  const maxR = (size / 2) * scale;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      let r = 3;
      let g = 8;
      let b = 22;
      const a = 255;

      // Subtle radial backdrop glow
      const bgGlow = Math.max(0, 1 - dist / (maxR * 1.1));
      r += Math.round(bgGlow * 8);
      g += Math.round(bgGlow * 28);
      b += Math.round(bgGlow * 62);

      // Outer orbit ring
      if (Math.abs(dist - maxR * 0.88) < size * 0.012) {
        r = 14;
        g = 165;
        b = 233;
      }

      // Segmented cyan ring
      const seg = Math.sin(angle * 6) > -0.3;
      if (seg && Math.abs(dist - maxR * 0.68) < size * 0.018) {
        r = 34;
        g = 211;
        b = 238;
      }

      // Inner ring
      if (Math.abs(dist - maxR * 0.44) < size * 0.015) {
        r = 56;
        g = 189;
        b = 248;
      }

      // Glowing core
      if (dist < maxR * 0.24) {
        const coreRatio = 1 - dist / (maxR * 0.24);
        r = Math.round(34 + coreRatio * 180);
        g = Math.round(211 + coreRatio * 44);
        b = 255;
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = Math.min(255, r);
      raw[idx + 1] = Math.min(255, g);
      raw[idx + 2] = Math.min(255, b);
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), createJarvisIconPng(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), createJarvisIconPng(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), createJarvisIconPng(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), createJarvisIconPng(180, false));
console.log('Generated JARVIS PNG icons in public/');
