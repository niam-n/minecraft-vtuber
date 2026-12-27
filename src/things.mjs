// What stands in the detective's office, by the names an agent uses for it, and where: x, y, z in skin pixels, the model at 0, 0 and facing +z
// as it does at first (scene-src/office/build.py). scripts/check-turning.mjs checks that something is there.
export const THINGS = {
  // the window side
  window: [-16, 32, -48], desk: [-18, 12, -21], lamp: [-8.5, 24.5, -28], typewriter: [-24, 20, -25], 'case file': [-12.5, 16, -23], 'magnifying glass': [-2, 16, -24], telephone: [-33.5, 22, -23], coffee: [-14.5, 18, -29.5],
  'desk chair': [-17, 25, -42], certificate: [24, 37.5, -46], bookcase: [56, 24, -38], strongbox: [59.5, 5, -40], skull: [49.5, 18, -40], hourglass: [52, 39.5, -42], 'little cat': [62.5, 30, -41],
  // the case board side
  'case board': [70, 33.5, -14], 'filing cabinet': [57, 9, -27], hat: [63.5, 20, -27.5], plant: [63, 17, -12], cushion: [49.5, 3, -23.5], bowl: [47.5, 2, -10.5], wool: [55, 3, -10], globe: [62, 18, 25], map: [70, 34.5, 27],
  // the fireplace side
  fireplace: [-69, 7, 0], candle: [-67.5, 32, -12.5], painting: [-70, 40, 0], clock: [-63, 36, -37], armchair: [-53, 13, 36],
  // the door side
  door: [0, 24, 63], 'coat stand': [32, 40, 58], coat: [28.5, 28, 55], scarf: [35.5, 32, 55], 'low bookcase': [-41, 10, 53], newspaper: [-40, 34, 62],
};
