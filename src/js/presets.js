// Space Engineers text-surface presets.
//
// Character grid at font size 0.1 (same math as Whip's Image Converter):
//   chars = round(surfacePx * (512 / min(textureX, textureY)) / 2.88)
(function (IMC) {
  'use strict';

  const CUSTOM = '(Custom)';
  const NATIVE = '(None – native size)';

  /** block name -> { tex: [x, y], surfaces: { name: [x, y] } } */
  const BLOCKS = {
    'LCD Panel':                { tex: [512, 512],  surfaces: { 'Main': [512, 512] } },
    'Wide LCD Panel':           { tex: [1024, 512], surfaces: { 'Main': [1024, 512] } },
    'Text Panel':               { tex: [512, 512],  surfaces: { 'Main': [512, 307.2] } },
    'Large Corner LCD':         { tex: [512, 512],  surfaces: { 'Main': [512, 86] } },
    'Small Corner LCD':         { tex: [512, 512],  surfaces: { 'Main': [512, 144] } },
    'Large Programmable Block': { tex: [512, 512],  surfaces: { 'Large Display': [512, 320], 'Keyboard': [512, 204.8] } },
    'Small Programmable Block': { tex: [256, 256],  surfaces: { 'Large Display': [256, 256], 'Keyboard': [256, 90.09] } },
    'Console Block':            { tex: [512, 512],  surfaces: { 'Projection Area': [512, 512] } },
    'Flight Seat':              { tex: [512, 512],  surfaces: { 'Main': [512, 113.78] } },
    'Control Station':          { tex: [512, 512],  surfaces: { 'Main': [512, 307.2] } },
  };

  const PX_PER_CHAR = 2.88;

  /** Character grid [w, h] for a block's surface. */
  function gridSize(block, surface) {
    const { tex, surfaces } = BLOCKS[block];
    const surf = surfaces[surface];
    const scale = 512 / Math.min(tex[0], tex[1]);
    return [
      Math.round((surf[0] * scale) / PX_PER_CHAR),
      Math.round((surf[1] * scale) / PX_PER_CHAR),
    ];
  }

  IMC.presets = {
    CUSTOM,
    NATIVE,
    BLOCKS,
    names: [...Object.keys(BLOCKS), CUSTOM, NATIVE],
    surfacesOf: (block) => (BLOCKS[block] ? Object.keys(BLOCKS[block].surfaces) : []),
    gridSize,
  };
})((window.IMC = window.IMC || {}));
