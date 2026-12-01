// UI wiring: reads controls, runs the pipeline, shows preview + output text.
(function (IMC) {
  'use strict';

  const { presets, imaging, converter } = IMC;
  const $ = (id) => document.getElementById(id);

  const MAX_DIM = 4000;
  const MAX_VIEW_CHARS = 2e6; // textarea gets sluggish beyond this
  const RENDER_DELAY = 40;

  const el = {
    drop: $('drop'), file: $('file'), invert: $('invert'),
    block: $('block'), surface: $('surface'), w: $('w'), h: $('h'), surfaceNote: $('surfaceNote'),
    keepAspect: $('keepAspect'), fitMode: $('fitMode'), bg: $('bg'), resample: $('resample'),
    offX: $('offX'), offY: $('offY'), scale: $('scale'), resetPos: $('resetPos'),
    brightness: $('brightness'), contrast: $('contrast'), saturation: $('saturation'), resetAdj: $('resetAdj'),
    dither: $('dither'), serpentine: $('serpentine'), footer: $('footer'),
    preview: $('preview'), previewWrap: $('previewWrap'), zoom: $('zoom'), empty: $('empty'),
    out: $('out'), stats: $('stats'), copy: $('copy'), download: $('download'), toast: $('toast'),
  };

  const state = {
    source: null, // canvas holding the (rotated/flipped) source image
    text: '',
  };

  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v) || lo));
  const gridW = () => clampInt(el.w.value, 1, MAX_DIM);
  const gridH = () => clampInt(el.h.value, 1, MAX_DIM);
  const isNative = () => el.block.value === presets.NATIVE;

  // ---- Range sliders: <output for="id"> shows the value ---------------------
  function syncOutput(input) {
    const out = document.querySelector(`output[for="${input.id}"]`);
    if (out) out.textContent = input.value + (input.dataset.unit || '');
  }
  function setRange(input, value) {
    input.value = value;
    syncOutput(input);
  }
  document.querySelectorAll('input[type=range]').forEach((r) => {
    syncOutput(r);
    r.addEventListener('input', () => { syncOutput(r); schedule(); });
  });

  // ---- Target surface -------------------------------------------------------
  function onBlockChange() {
    el.surface.replaceChildren(...presets.surfacesOf(el.block.value).map((s) => new Option(s, s)));
    el.surface.disabled = !el.surface.options.length;
    onSurfaceChange();
  }

  function onSurfaceChange() {
    const block = el.block.value;
    el.w.disabled = el.h.disabled = block !== presets.CUSTOM;

    if (presets.BLOCKS[block]) {
      [el.w.value, el.h.value] = presets.gridSize(block, el.surface.value);
      el.surfaceNote.textContent = '';
    } else if (isNative()) {
      if (state.source) [el.w.value, el.h.value] = [state.source.width, state.source.height];
      el.surfaceNote.textContent = "Uses the image's own pixel size. Large images produce very long strings.";
    } else {
      el.surfaceNote.textContent = 'At font size 0.1, a 512 px wide surface fits ~178 characters.';
    }
    onGridChange();
  }

  function onGridChange() {
    // Offsets can move the image fully out of frame in either direction.
    const W = gridW(), H = gridH();
    Object.assign(el.offX, { min: -W, max: W });
    Object.assign(el.offY, { min: -H, max: H });
    syncOutput(el.offX);
    syncOutput(el.offY);
    schedule();
  }

  el.block.replaceChildren(...presets.names.map((n) => new Option(n, n)));
  el.block.addEventListener('change', onBlockChange);
  el.surface.addEventListener('change', onSurfaceChange);
  el.w.addEventListener('input', onGridChange);
  el.h.addEventListener('input', onGridChange);

  // ---- Source image ---------------------------------------------------------
  function setSource(canvas) {
    state.source = canvas;
    el.empty.hidden = true;
    if (isNative()) onSurfaceChange(); else schedule();
  }

  async function loadBlob(blob) {
    if (!blob || !blob.type.startsWith('image/')) return;
    try {
      setSource(await imaging.loadImage(blob));
    } catch (err) {
      alert(err.message);
    }
  }

  el.drop.addEventListener('click', () => el.file.click());
  el.drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') el.file.click();
  });
  el.file.addEventListener('change', () => {
    loadBlob(el.file.files[0]);
    el.file.value = '';
  });

  for (const t of ['dragenter', 'dragover']) {
    document.addEventListener(t, (e) => { e.preventDefault(); el.drop.classList.add('over'); });
  }
  for (const t of ['dragleave', 'drop']) {
    document.addEventListener(t, (e) => { e.preventDefault(); el.drop.classList.remove('over'); });
  }
  document.addEventListener('drop', (e) => loadBlob(e.dataTransfer.files[0]));
  document.addEventListener('paste', (e) => {
    const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); loadBlob(item.getAsFile()); }
  });

  document.querySelectorAll('[data-op]').forEach((btn) => btn.addEventListener('click', () => {
    if (state.source) setSource(imaging.transform(state.source, btn.dataset.op));
  }));

  // ---- Position: buttons, drag to pan, wheel to scale -----------------------
  el.resetPos.addEventListener('click', () => {
    setRange(el.offX, 0);
    setRange(el.offY, 0);
    setRange(el.scale, 100);
    schedule();
  });

  let drag = null;
  el.preview.addEventListener('pointerdown', (e) => {
    if (!state.source) return;
    el.preview.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, offX: +el.offX.value, offY: +el.offY.value };
  });
  el.preview.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const screenPxPerChar = el.preview.getBoundingClientRect().width / el.preview.width;
    setRange(el.offX, Math.round(drag.offX + (e.clientX - drag.x) / screenPxPerChar));
    setRange(el.offY, Math.round(drag.offY + (e.clientY - drag.y) / screenPxPerChar));
    schedule();
  });
  for (const t of ['pointerup', 'pointercancel']) {
    el.preview.addEventListener(t, () => { drag = null; });
  }
  el.preview.addEventListener('wheel', (e) => {
    if (!state.source) return;
    e.preventDefault();
    const next = +el.scale.value * (e.deltaY < 0 ? 1.05 : 1 / 1.05);
    setRange(el.scale, clampInt(next, +el.scale.min, +el.scale.max));
    schedule();
  }, { passive: false });

  // ---- Other controls -------------------------------------------------------
  el.resetAdj.addEventListener('click', () => {
    [el.brightness, el.contrast, el.saturation].forEach((r) => setRange(r, 0));
    schedule();
  });
  el.keepAspect.addEventListener('change', () => { el.fitMode.disabled = !el.keepAspect.checked; });
  [el.invert, el.keepAspect, el.fitMode, el.bg, el.resample, el.dither, el.serpentine, el.footer]
    .forEach((x) => x.addEventListener('input', schedule));

  // ---- Pipeline -------------------------------------------------------------
  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, RENDER_DELAY);
  }

  function render() {
    if (!state.source) return;
    const W = gridW(), H = gridH();

    const img = imaging.frame(state.source, W, H, {
      keepAspect: el.keepAspect.checked,
      fit: el.fitMode.value,
      scale: +el.scale.value / 100,
      offX: +el.offX.value,
      offY: +el.offY.value,
      background: el.bg.value,
      nearest: el.resample.value === 'nearest',
    });
    imaging.adjust(img.data, {
      invert: el.invert.checked,
      brightness: +el.brightness.value,
      contrast: +el.contrast.value,
      saturation: +el.saturation.value,
    });

    const codes = converter.quantize(img.data, W, H, el.dither.value, el.serpentine.checked);

    el.preview.width = W;
    el.preview.height = H;
    el.preview.getContext('2d').putImageData(converter.codesToImageData(codes, W, H), 0, 0);
    sizePreview();

    let text = converter.codesToString(codes, W, H);
    if (el.footer.checked) {
      text += `\nMonospace Image Converter - Dither: ${el.dither.selectedOptions[0].text} - ${W}x${H} px`;
    }
    showText(text, W, H);
  }

  function showText(text, W, H) {
    state.text = text;
    el.out.value = text.length > MAX_VIEW_CHARS
      ? text.slice(0, MAX_VIEW_CHARS) + '\n… (truncated in view; Copy/Download use the full text)'
      : text;
    el.stats.textContent = `${W}×${H} chars · ${text.length.toLocaleString()} characters`;
    el.copy.disabled = el.download.disabled = false;
  }

  function sizePreview() {
    const W = el.preview.width, H = el.preview.height;
    let s = +el.zoom.value;
    if (el.zoom.value === 'fit') {
      const r = el.previewWrap.getBoundingClientRect();
      s = Math.min((r.width - 16) / W, (r.height - 16) / H);
    }
    el.preview.style.width = Math.max(1, Math.floor(W * s)) + 'px';
    el.preview.style.height = Math.max(1, Math.floor(H * s)) + 'px';
  }
  el.zoom.addEventListener('change', sizePreview);
  window.addEventListener('resize', sizePreview);

  // ---- Output ---------------------------------------------------------------
  el.copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(state.text);
    } catch {
      // Fallback for browsers that block the async clipboard API on file://
      const ta = document.createElement('textarea');
      ta.value = state.text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast('Copied to clipboard');
  });

  el.download.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([state.text], { type: 'text/plain;charset=utf-8' }));
    a.download = `lcd-image-${gridW()}x${gridH()}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  let toastTimer = 0;
  function toast(msg) {
    el.toast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.textContent = ''; }, 1800);
  }

  onBlockChange();
})(window.IMC);
