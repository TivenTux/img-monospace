# Monospace Image Converter

A browser-only tool, inspired by [Whip's Image Converter](https://github.com/Whiplash141/Whips-Image-Converter), that turns an image into [monospaced text](https://en.wikipedia.org/wiki/Monospaced_font) that can be used on Space Engineers LCDs.

There's no build step and no server. Clone repo and open `index.html` in a browser.

![Screenshot: a photo converted for a Wide LCD Panel (356×178 characters)](src/demo/screenshot1.png)

## Usage

1. Load an image: drag and drop it, click the drop zone, or paste it with Ctrl+V.
2. Pick the target block and surface, or choose **(Custom)** to enter a size in characters.
3. Adjust the fit, the position (offset and scale), the colors and the dithering.
4. To move the image, drag the preview. To zoom, scroll over it.
5. Click **Copy to clipboard** and paste into the LCD.
6. In game, set the LCD to **Text and Images**, font **Monospace**, font size **0.1** and padding **0**.

## Encoding

Each pixel is reduced to 9-bit color (8 levels per channel) and written as one character:

```
char = U+E100 + (r3 << 6) + (g3 << 3) + b3     // r3, g3, b3 in 0..7
```

The rows are separated by `\n`.

## Project layout

```
index.html            page markup and entry point
src/
  css/style.css       styles
  js/presets.js       LCD block/surface presets and character-grid math
  js/converter.js     9-bit quantization, dithering kernels, character encoding
  js/imaging.js       image loading, rotate/flip, framing/resampling, color adjustments
  js/app.js           UI wiring and render pipeline
  demo/               screenshots for this README
```

The scripts are plain `<script>` files, not ES modules, because browsers block modules on `file://` pages. Each script adds itself to the global `window.IMC` namespace. Load them in the order listed in `index.html`.
