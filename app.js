(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  // ---- Surface presets ------------------------------------------------------
  // Character grid = round(surfacePx * (512 / min(textureX, textureY)) / 2.88)
  // at font size 0.1 (same math as Whip's Image Converter).
  const PRESETS = {
    'LCD Panel': { tex: [512, 512], surfaces: { 'Main': [512, 512] } },
    'Wide LCD Panel': { tex: [1024, 512], surfaces: { 'Main': [1024, 512] } },
    'Text Panel': { tex: [512, 512], surfaces: { 'Main': [512, 307.2] } },
    'Large Corner LCD': { tex: [512, 512], surfaces: { 'Main': [512, 86] } },
    'Small Corner LCD': { tex: [512, 512], surfaces: { 'Main': [512, 144] } },
    'Large Programmable Block': { tex: [512, 512], surfaces: { 'Large Display': [512, 320], 'Keyboard': [512, 204.8] } },
    'Small Programmable Block': { tex: [256, 256], surfaces: { 'Large Display': [256, 256], 'Keyboard': [256, 90.09] } },
    'Console Block': { tex: [512, 512], surfaces: { 'Projection Area': [512, 512] } },
    'Flight Seat': { tex: [512, 512], surfaces: { 'Main': [512, 113.78] } },
    'Control Station': { tex: [512, 512], surfaces: { 'Main': [512, 307.2] } },
    '(Custom)': null,
    '(None – native size)': null,
  };
  const charsFor = (tex, surf) => {
    const scale = 512 / Math.min(tex[0], tex[1]);
    return [Math.round(surf[0] * scale / 2.88), Math.round(surf[1] * scale / 2.88)];
  };

  // ---- Elements -------------------------------------------------------------
  const el = {
    drop: $('drop'), file: $('file'), invert: $('invert'),
    block: $('block'), surface: $('surface'), w: $('w'), h: $('h'), surfaceNote: $('surfaceNote'),
    keepAspect: $('keepAspect'), fitMode: $('fitMode'), bg: $('bg'), resample: $('resample'),
    brightness: $('brightness'), contrast: $('contrast'), saturation: $('saturation'),
    dither: $('dither'), serpentine: $('serpentine'), footer: $('footer'),
    preview: $('preview'), previewWrap: $('previewWrap'), zoom: $('zoom'), empty: $('empty'),
    out: $('out'), stats: $('stats'), copy: $('copy'), download: $('download'), toast: $('toast'),
  };

  let source = null; // HTMLCanvasElement holding the oriented source image
  let lastText = '';

  // ---- Presets UI -----------------------------------------------------------
  for (const name of Object.keys(PRESETS)) el.block.add(new Option(name, name));

  function onBlockChange() {
    const p = PRESETS[el.block.value];
    el.surface.innerHTML = '';
    if (p) for (const s of Object.keys(p.surfaces)) el.surface.add(new Option(s, s));
    el.surface.disabled = !p;
    onSurfaceChange();
  }

  function onSurfaceChange() {
    const name = el.block.value;
    const p = PRESETS[name];
    const custom = name === '(Custom)';
    const native = name.startsWith('(None');
    el.w.disabled = el.h.disabled = !custom;
    if (p) {
      const [cw, ch] = charsFor(p.tex, p.surfaces[el.surface.value]);
      el.w.value = cw; el.h.value = ch;
      el.surfaceNote.textContent = '';
    } else if (native) {
      if (source) { el.w.value = source.width; el.h.value = source.height; }
      el.surfaceNote.textContent = 'Uses the image\'s own pixel size. Large images produce very long strings.';
    } else {
      el.surfaceNote.textContent = 'At font size 0.1, a 512 px wide surface fits ~178 characters.';
    }
    schedule();
  }

  el.block.addEventListener('change', onBlockChange);
  el.surface.addEventListener('change', onSurfaceChange);

  // ---- Loading --------------------------------------------------------------
  function loadBlob(blob) {
    if (!blob || !blob.type.startsWith('image/')) return;
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      source = c;
      el.empty.hidden = true;
      if (el.block.value.startsWith('(None')) onSurfaceChange(); else schedule();
    };
    img.onerror = () => { URL.revokeObjectURL(url); alert('Could not read that image.'); };
    img.src = url;
  }

  el.drop.addEventListener('click', () => el.file.click());
  el.drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') el.file.click(); });
  el.file.addEventListener('change', () => { loadBlob(el.file.files[0]); el.file.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => {
    e.preventDefault(); el.drop.classList.add('over');
  }));
  ['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => {
    e.preventDefault(); el.drop.classList.remove('over');
  }));
  document.addEventListener('drop', (e) => loadBlob(e.dataTransfer.files[0]));
  document.addEventListener('paste', (e) => {
    for (const item of e.clipboardData.items) {
      if (item.type.startsWith('image/')) { loadBlob(item.getAsFile()); e.preventDefault(); return; }
    }
  });

  // ---- Orientation ops ------------------------------------------------------
  document.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => {
    if (!source) return;
    const op = b.dataset.op;
    const rot = op === 'rotl' || op === 'rotr';
    const c = document.createElement('canvas');
    c.width = rot ? source.height : source.width;
    c.height = rot ? source.width : source.height;
    const ctx = c.getContext('2d');
    if (op === 'rotr') { ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); }
    if (op === 'rotl') { ctx.translate(0, c.height); ctx.rotate(-Math.PI / 2); }
    if (op === 'flipx') { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    if (op === 'flipy') { ctx.translate(0, c.height); ctx.scale(1, -1); }
    ctx.drawImage(source, 0, 0);
    source = c;
    if (rot && el.block.value.startsWith('(None')) onSurfaceChange(); else schedule();
  }));

  // ---- Adjustments ----------------------------------------------------------
  for (const id of ['brightness', 'contrast', 'saturation']) {
    el[id].addEventListener('input', () => { $(id + 'V').textContent = el[id].value; schedule(); });
  }
  $('resetAdj').addEventListener('click', () => {
    for (const id of ['brightness', 'contrast', 'saturation']) { el[id].value = 0; $(id + 'V').textContent = '0'; }
    schedule();
  });

  // ---- Position (offset / scale) --------------------------------------------
  const pos = { offX: $('offX'), offY: $('offY'), scale: $('scale') };
  function syncPosLabels() {
    $('offXV').textContent = pos.offX.value;
    $('offYV').textContent = pos.offY.value;
    $('scaleV').textContent = pos.scale.value + '%';
  }
  function updateOffsetRanges() {
    const W = clampInt(el.w.value, 1, 4000), H = clampInt(el.h.value, 1, 4000);
    pos.offX.min = -W; pos.offX.max = W;
    pos.offY.min = -H; pos.offY.max = H;
    syncPosLabels();
  }
  for (const k in pos) pos[k].addEventListener('input', () => { syncPosLabels(); schedule(); });
  $('resetPos').addEventListener('click', () => {
    pos.offX.value = 0; pos.offY.value = 0; pos.scale.value = 100;
    syncPosLabels(); schedule();
  });

  // Drag preview to pan, wheel to scale.
  let drag = null;
  el.preview.addEventListener('pointerdown', (e) => {
    if (!source) return;
    el.preview.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ox: +pos.offX.value, oy: +pos.offY.value };
  });
  el.preview.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const px = el.preview.getBoundingClientRect().width / el.preview.width; // screen px per char
    pos.offX.value = Math.round(drag.ox + (e.clientX - drag.x) / px);
    pos.offY.value = Math.round(drag.oy + (e.clientY - drag.y) / px);
    syncPosLabels(); schedule();
  });
  ['pointerup', 'pointercancel'].forEach((t) => el.preview.addEventListener(t, () => (drag = null)));
  el.preview.addEventListener('wheel', (e) => {
    if (!source) return;
    e.preventDefault();
    const v = +pos.scale.value * (e.deltaY < 0 ? 1.05 : 1 / 1.05);
    pos.scale.value = Math.round(Math.max(+pos.scale.min, Math.min(+pos.scale.max, v)));
    syncPosLabels(); schedule();
  }, { passive: false });

  [el.invert, el.keepAspect, el.fitMode, el.bg, el.resample, el.dither, el.serpentine, el.footer]
    .forEach((x) => x.addEventListener('input', schedule));
  [el.w, el.h].forEach((x) => x.addEventListener('input', schedule));
  el.keepAspect.addEventListener('change', () => { el.fitMode.disabled = !el.keepAspect.checked; });

  // ---- Rendering pipeline ---------------------------------------------------
  let timer = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(render, 40); }

  // Downscale in halving steps so large reductions stay smooth.
  function stepDown(src, tw, th) {
    let cur = src;
    while (cur.width / 2 >= tw && cur.height / 2 >= th) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, cur.width >> 1); c.height = Math.max(1, cur.height >> 1);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cur, 0, 0, c.width, c.height);
      cur = c;
    }
    return cur;
  }

  function render() {
    updateOffsetRanges();
    if (!source) return;
    const W = clampInt(el.w.value, 1, 4000), H = clampInt(el.h.value, 1, 4000);

    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = el.bg.value;
    ctx.fillRect(0, 0, W, H);

    // Destination rect
    let dx = 0, dy = 0, dw = W, dh = H;
    if (el.keepAspect.checked) {
      const s = el.fitMode.value === 'cover'
        ? Math.max(W / source.width, H / source.height)
        : Math.min(W / source.width, H / source.height);
      dw = source.width * s; dh = source.height * s;
      dx = (W - dw) / 2; dy = (H - dh) / 2;
    }
    // User scale (around frame center) and offset
    const us = +pos.scale.value / 100;
    dx = W / 2 - (W / 2 - dx) * us + +pos.offX.value;
    dy = H / 2 - (H / 2 - dy) * us + +pos.offY.value;
    dw *= us; dh *= us;

    const nearest = el.resample.value === 'nearest';
    ctx.imageSmoothingEnabled = !nearest;
    ctx.imageSmoothingQuality = 'high';
    const src = nearest ? source : stepDown(source, Math.ceil(dw), Math.ceil(dh));
    ctx.drawImage(src, dx, dy, dw, dh);

    const img = ctx.getImageData(0, 0, W, H);
    adjust(img.data);

    const codes = Converter.quantize(img.data, W, H, el.dither.value, el.serpentine.checked);

    // Preview
    el.preview.width = W; el.preview.height = H;
    el.preview.getContext('2d').putImageData(Converter.codesToImageData(codes, W, H), 0, 0);
    sizePreview();

    // Text
    let text = Converter.codesToString(codes, W, H);
    if (el.footer.checked) {
      text += `\nMonospace Image Converter - Dither: ${el.dither.selectedOptions[0].text} - ${W}x${H} px`;
    }
    lastText = text;
    el.out.value = text.length > 2e6 ? text.slice(0, 2e6) + '\n… (truncated in view; Copy/Download use the full text)' : text;
    el.stats.textContent = `${W}×${H} chars · ${text.length.toLocaleString()} characters`;
    el.copy.disabled = el.download.disabled = false;
  }

  function adjust(d) {
    const inv = el.invert.checked;
    const br = +el.brightness.value * 2.55;
    const ct = +el.contrast.value;
    const cf = (259 * (ct * 2.55 + 255)) / (255 * (259 - ct * 2.55));
    const sat = 1 + +el.saturation.value / 100;
    if (!inv && !br && !ct && sat === 1) return;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (inv) { r = 255 - r; g = 255 - g; b = 255 - b; }
      if (sat !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      }
      if (ct) { r = cf * (r - 128) + 128; g = cf * (g - 128) + 128; b = cf * (b - 128) + 128; }
      d[i] = r + br; d[i + 1] = g + br; d[i + 2] = b + br; // Uint8Clamped clamps
    }
  }

  function clampInt(v, lo, hi) { v = Math.round(+v) || lo; return Math.max(lo, Math.min(hi, v)); }

  // ---- Preview sizing -------------------------------------------------------
  function sizePreview() {
    const W = el.preview.width, H = el.preview.height;
    let s;
    if (el.zoom.value === 'fit') {
      const r = el.previewWrap.getBoundingClientRect();
      s = Math.min((r.width - 16) / W, (r.height - 16) / H);
    } else {
      s = +el.zoom.value;
    }
    el.preview.style.width = Math.max(1, Math.floor(W * s)) + 'px';
    el.preview.style.height = Math.max(1, Math.floor(H * s)) + 'px';
  }
  el.zoom.addEventListener('change', sizePreview);
  window.addEventListener('resize', sizePreview);

  // ---- Output ---------------------------------------------------------------
  el.copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lastText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = lastText; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    toast('Copied to clipboard');
  });

  el.download.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lastText], { type: 'text/plain;charset=utf-8' }));
    a.download = `lcd-image-${el.w.value}x${el.h.value}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  let toastTimer = 0;
  function toast(msg) {
    el.toast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.toast.textContent = ''), 1800);
  }

  onBlockChange();
})();
