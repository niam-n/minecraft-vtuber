// Where the app's files are and what it can count on. This is the version for the local server; a website build
// (scripts/build-web.mjs) gets its own. Workers import it too, so no `window` here.
export const SITE = {
  web: false,        // true on a website: no server behind it, and no controls but remote.js
  root: '/',         // config.js is here
  models: '/models/',
  wasm: '/vendor/@mediapipe/tasks-vision/wasm',   // the tracking engine: its loaders (.js) ...
  wasmFiles: '',     // ... and its .wasm files, when they aren't next to the loaders
  skins: '',         // folder with skins.json, which says what new visitors wear (skin.js)
  first: null,       // the website's look: settings on top of the usual ones
};
