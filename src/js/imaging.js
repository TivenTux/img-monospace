// Canvas helpers: orientation, framing/resampling and color adjustments.
(function (IMC) {
  'use strict';

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /** Decode a Blob into a canvas holding the image at native size. */
  function loadImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = makeCanvas(img.naturalWidth, img.naturalHeight);
        c.getContext('2d').drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve(c);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read that image.'));
      };
      img.src = url;
    });
  }

  /** Return a new canvas with `op` applied: rotl | rotr | flipx | flipy. */
  function transform(src, op) {
    const rot = op === 'rotl' || op === 'rotr';
    const c = makeCanvas(rot ? src.height : src.width, rot ? src.width : src.height);
    const ctx = c.getContext('2d');
    switch (op) {
      case 'rotr': ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); break;
      case 'rotl': ctx.translate(0, c.height); ctx.rotate(-Math.PI / 2); break;
      case 'flipx': ctx.translate(c.width, 0); ctx.scale(-1, 1); break;
      case 'flipy': ctx.translate(0, c.height); ctx.scale(1, -1); break;
    }
    ctx.drawImage(src, 0, 0);
    return c;
  }

  /** Halve repeatedly so large reductions stay smooth, then let drawImage finish. */
  function stepDown(src, tw, th) {
    let cur = src;
    while (cur.width / 2 >= tw && cur.height / 2 >= th) {
      const c = makeCanvas(Math.max(1, cur.width >> 1), Math.max(1, cur.height >> 1));
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cur, 0, 0, c.width, c.height);
      cur = c;
    }
    return cur;
  }

  /**
   * Where the source lands inside a W×H frame.
   * opts: { keepAspect, fit: 'contain'|'cover', scale (1 = 100%), offX, offY }
   */
  function placement(srcW, srcH, W, H, opts) {
    let dw = W, dh = H;
    if (opts.keepAspect) {
      const s = opts.fit === 'cover'
        ? Math.max(W / srcW, H / srcH)
        : Math.min(W / srcW, H / srcH);
      dw = srcW * s;
      dh = srcH * s;
    }
    dw *= opts.scale;
    dh *= opts.scale;
    return {
      x: (W - dw) / 2 + opts.offX,
      y: (H - dh) / 2 + opts.offY,
      w: dw,
      h: dh,
    };
  }

  /**
   * Draw the source into a W×H frame and return its ImageData.
   * opts: placement opts + { background, nearest }
   */
  function frame(src, W, H, opts) {
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, W, H);

    const r = placement(src.width, src.height, W, H, opts);
    ctx.imageSmoothingEnabled = !opts.nearest;
    ctx.imageSmoothingQuality = 'high';
    const img = opts.nearest ? src : stepDown(src, Math.ceil(r.w), Math.ceil(r.h));
    ctx.drawImage(img, r.x, r.y, r.w, r.h);

    return ctx.getImageData(0, 0, W, H);
  }

  /**
   * In-place color adjustments on RGBA data.
   * adj: { invert, brightness, contrast, saturation } — sliders in -100..100.
   */
  function adjust(d, adj) {
    const { invert, brightness, contrast, saturation } = adj;
    if (!invert && !brightness && !contrast && !saturation) return;

    const br = brightness * 2.55;
    const c255 = contrast * 2.55;
    const cf = (259 * (c255 + 255)) / (255 * (259 - c255));
    const sat = 1 + saturation / 100;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (invert) { r = 255 - r; g = 255 - g; b = 255 - b; }
      if (saturation) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      }
      if (contrast) {
        r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; b = cf * (b - 128) + 128;
      }
      // Uint8ClampedArray clamps and rounds on assignment.
      d[i] = r + br; d[i + 1] = g + br; d[i + 2] = b + br;
    }
  }

  IMC.imaging = { loadImage, transform, frame, adjust };
})((window.IMC = window.IMC || {}));
