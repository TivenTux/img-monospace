// Core conversion: RGBA pixels -> 9-bit color (3 bits/channel) -> Space Engineers
// Monospace private-use characters U+E100..U+E1FF.
//   char = 0xE100 + (r3 << 6) + (g3 << 3) + b3
(function (IMC) {
  'use strict';

  const STEP = 255 / 7;
  const LEVELS = Array.from({ length: 8 }, (_, i) => Math.round(i * STEP));

  // Error-diffusion kernels: [dx, dy, weight], plus divisor.
  const KERNELS = {
    fs: { div: 16, k: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] },
    jjn: { div: 48, k: [
      [1, 0, 7], [2, 0, 5],
      [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3],
      [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]] },
    stucki: { div: 42, k: [
      [1, 0, 8], [2, 0, 4],
      [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2],
      [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]] },
    sierra3: { div: 32, k: [
      [1, 0, 5], [2, 0, 3],
      [-2, 1, 2], [-1, 1, 4], [0, 1, 5], [1, 1, 4], [2, 1, 2],
      [-1, 2, 2], [0, 2, 3], [1, 2, 2]] },
    sierra2: { div: 16, k: [
      [1, 0, 4], [2, 0, 3],
      [-2, 1, 1], [-1, 1, 2], [0, 1, 3], [1, 1, 2], [2, 1, 1]] },
    sierralite: { div: 4, k: [[1, 0, 2], [-1, 1, 1], [0, 1, 1]] },
    atkinson: { div: 8, k: [
      [1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] },
  };

  const BAYER4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5,
  ];

  const q = (v) => Math.max(0, Math.min(7, Math.round(v / STEP)));

  /**
   * Quantize an RGBA buffer to 9-bit color with optional dithering.
   * @param {Uint8ClampedArray} data RGBA, w*h*4
   * @returns {Uint16Array} 9-bit codes per pixel (r3<<6 | g3<<3 | b3)
   */
  function quantize(data, w, h, mode, serpentine) {
    const n = w * h;
    const codes = new Uint16Array(n);

    if (mode === 'none' || mode === 'bayer') {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x, p = i * 4;
          let off = 0;
          if (mode === 'bayer') off = ((BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * STEP;
          codes[i] = (q(data[p] + off) << 6) | (q(data[p + 1] + off) << 3) | q(data[p + 2] + off);
        }
      }
      return codes;
    }

    const kern = KERNELS[mode];
    const buf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      buf[i * 3] = data[i * 4];
      buf[i * 3 + 1] = data[i * 4 + 1];
      buf[i * 3 + 2] = data[i * 4 + 2];
    }

    for (let y = 0; y < h; y++) {
      const rev = serpentine && (y & 1);
      for (let xi = 0; xi < w; xi++) {
        const x = rev ? w - 1 - xi : xi;
        const i = y * w + x, b = i * 3;
        const r3 = q(buf[b]), g3 = q(buf[b + 1]), b3 = q(buf[b + 2]);
        codes[i] = (r3 << 6) | (g3 << 3) | b3;
        const er = buf[b] - LEVELS[r3];
        const eg = buf[b + 1] - LEVELS[g3];
        const eb = buf[b + 2] - LEVELS[b3];
        for (const [kdx, dy, wt] of kern.k) {
          const dx = rev ? -kdx : kdx;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= w || ny >= h) continue;
          const f = wt / kern.div, t = (ny * w + nx) * 3;
          buf[t] += er * f;
          buf[t + 1] += eg * f;
          buf[t + 2] += eb * f;
        }
      }
    }
    return codes;
  }

  function codesToString(codes, w, h) {
    const lines = new Array(h);
    for (let y = 0; y < h; y++) {
      let s = '';
      const row = codes.subarray(y * w, y * w + w);
      // Build in chunks to avoid argument-count limits on huge rows.
      for (let x = 0; x < w; x += 4096) {
        s += String.fromCharCode.apply(null, Array.from(row.subarray(x, x + 4096), (c) => 0xE100 + c));
      }
      lines[y] = s;
    }
    return lines.join('\n');
  }

  function codesToImageData(codes, w, h) {
    const img = new ImageData(w, h);
    const d = img.data;
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i];
      d[i * 4] = LEVELS[(c >> 6) & 7];
      d[i * 4 + 1] = LEVELS[(c >> 3) & 7];
      d[i * 4 + 2] = LEVELS[c & 7];
      d[i * 4 + 3] = 255;
    }
    return img;
  }

  IMC.converter = { quantize, codesToString, codesToImageData, LEVELS };
})((window.IMC = window.IMC || {}));
