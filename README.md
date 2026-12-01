# Monospace Image Converter

A browser-only tool, inspired by Whip's Image Converter, that turns an image into text for Space Engineers LCDs. No build step and no server. Open `index.html` in a browser.

## Usage

1. Load an image: drag and drop it, click the drop zone, or paste it with Ctrl+V.
2. Pick the target block and surface, or choose **(Custom)** to enter a size in characters.
3. Adjust the fit, the color settings and the dithering. The preview updates as you change them.
4. Click **Copy to clipboard** and paste into the LCD.
5. In game, set the LCD to **Text and Images**, font **Monospace**, font size **0.1** and padding **0**.

## Encoding

Each pixel is reduced to 9-bit color (8 levels per channel) and written as one character:

```
char = U+E100 + (r3 << 6) + (g3 << 3) + b3     // r3, g3, b3 in 0..7
```

The rows are separated by `\n`.

## Files

- `converter.js`: color quantization, dithering kernels and character encoding.
- `app.js`: user interface, surface presets, image resizing and adjustments.
