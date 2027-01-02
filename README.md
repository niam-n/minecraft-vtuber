# Minecraft VTuber Engine

Webcam face and arm tracking that drives a 3D voxel model built from any Minecraft skin. It runs in your browser from a
small local server, and works **fully offline** after the first install: the tracking models and engine are stored in the
project folder, and your webcam and mic are processed on your computer.

Prefer an installed app? The same features ship as **MC Skin VTuber Studio** for Windows, macOS and Linux on itch.io.

*NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.*

## Images
<img width="92" height="80" alt="image" src="https://github.com/user-attachments/assets/fd60c484-dc3f-41b7-8514-1bd04814c425" />
<img width="120" height="80" alt="image" src="https://github.com/user-attachments/assets/eafa9cbd-6fe8-44a0-8ac4-7f2d9d412561" />
<img width="60" height="80" alt="image" src="https://github.com/user-attachments/assets/b40a3961-f3f7-4953-ab58-ebafadf1cfad" />
<img width="120" height="80" alt="image" src="https://github.com/user-attachments/assets/14dfa413-58ae-456d-98e7-da8efba5872e" />
<img width="120" height="80" alt="image" src="https://github.com/user-attachments/assets/0592ae00-1aea-41c3-95f1-8f397b822f93" />



<img width="2529" height="1350" alt="image" src="https://github.com/user-attachments/assets/a177f481-4ecb-45d1-bc90-542a954ee5c8" />




## Installation

### Requirements
- **[Node.js](https://nodejs.org/) 18 or newer.** It's used only to install the libraries and run a small local web server. Choose the LTS installer, and check it worked with `node --version`.
- **Google Chrome or Microsoft Edge.** Other browsers haven't been tested.
- **A webcam.** A **microphone** is optional, for mouth movement.
- **An internet connection for the first install**, to download the libraries and the tracking models. After that it runs offline.

### Steps
1. **Get the code.** Clone the repository, or download it as a ZIP and extract it somewhere, for example `Documents\Minecraft VTuber`.
   ```
   git clone https://github.com/niam-n/minecraft-vtuber.git "Minecraft VTuber"
   cd "Minecraft VTuber"
   ```
2. **Install** the libraries (three.js, MediaPipe, lil-gui and Mediabunny go into `node_modules/`) and the tracking models (into `models/`):
   ```
   npm install
   ```
   On Windows and Linux you can skip this step, because `start.bat` and `start.sh` run it automatically every time they
   start. Models already in `models/` aren't downloaded again.

### Running it
- **Windows:** double-click **`start.bat`**. It starts the server and opens the app in its own Chrome or Edge window. That window keeps running at full speed when a fullscreen game covers it (see *Fullscreen games* below). It uses its own browser profile, stored in `data/browser`, so the first time it asks again for camera and mic permission.
- **Linux:** run **`./start.sh`** in a terminal. It does the same as `start.bat`: installs, starts the server and opens the app in its own Chrome, Chromium or Edge window, with its own profile in `data/browser` and the same full-speed flags. Ctrl+C stops the server; the window stays open. Another port: `PORT=9000 ./start.sh`.
- **Any system:** run `npm start`, then open http://localhost:8417.

Keep the terminal window open while you use the app, and press Ctrl+C in it to stop. The first time you start the webcam and microphone, the browser asks for permission. Click **Allow**.

You must open the page through the server. Opening `index.html` directly won't work, because browsers only allow webcam access on `localhost` or `https`.

### Updating
Pull or download the new version, run `npm install` again, then restart. Your settings, skin, painted faces and background are kept.

### Troubleshooting
- **`EADDRINUSE` error when starting:** another copy is probably already running (or the MC Skin VTuber Studio app), so close it. Or use a different port: `PORT=9000 npm start` (macOS/Linux) or `set PORT=9000 && npm start` (Windows Command Prompt).
- **Webcam permission denied:** click the camera icon in the address bar, allow the camera and the microphone, then reload.
- **Webcam is black or won't start:** another app (OBS, Discord, Zoom, Teams) may be using it. Close that app, or in OBS use the overlay instead of capturing the webcam directly.
- **"Face tracking failed to load":** the models aren't in `models/`. Connect to the internet and run `npm install` again.
- **Fullscreen games (e.g. Minecraft) stop the tracking:** when a window is covered, Windows tells the browser it's hidden, and the browser slows down or pauses that page, including the webcam. Open the app with `start.bat`, whose window is launched with that turned off. If you open the app in a normal browser tab instead, put it on a second monitor, or play in windowed or borderless mode. If Windows or another app does switch the webcam off, the app reconnects to it by itself.
- **Low FPS:** turn on *Performance → Show FPS counter* and try *Fast preset*, and make sure hardware acceleration is on in your browser settings.

## Using it
- **Skin:** drag a skin PNG onto the page or use *Upload skin PNG*. 64×64, legacy 64×32 and HD skins all work, and slim
  arms are detected automatically. Transparent pixels show as holes, on both layers, and
  semi-transparent ones on the outer layer are see-through. Minecraft draws the inner layer solid, so
  if a skin gets holes it shouldn't have, turn off *Model → Transparent pixels*.
- **CPM models:** *CPM model → Upload CPM model…* (or drop the file on the page) wears a
  [Customizable Player Models](https://github.com/tom5454/CustomPlayerModels) project instead of your skin. It takes the
  editor's `.cpmproject` file, up to 2 MB, not `.cpmmodel` exports. Head and arm tracking, preset poses and OBS work the same;
  the arms are one piece, without elbows. Its idle animations play by themselves, its blink follows your eyes, and its
  gestures, poses and layers are buttons and sliders under *Animations*. *Designed face on this model* puts the face
  from the face designer on the model's head, wrapped around its shape, in place of the model's own eyes and mouth (found by
  their names: *Show / hide parts* hides any it misses). Armour, elytra, held items and the model's in-game size are ignored.
- **Cape:** *Cape → Choose cape…* opens the cape menu. *Upload your own* takes a 64×32 (vanilla layout, plus HD multiples),
  46×22 (OptiFine) or 22×17 PNG and works fully offline. **Load capes** is the only online feature: it downloads the
  list of official capes (Migrator, Vanilla, MINECON, Mojang and more) from Mojang's servers and MineSkin's public list,
  with previews and a search box. Capes are saved in `data/capes/`, so ones you've loaded keep working offline;
  **Reload capes** (at the bottom of the menu) checks again. *Hang angle* and *Swing* control how the cape sits and how
  much it swings when you turn. Dropping a 46×22 or 22×17 cape onto the page works too; a 64×32 cape is the same size
  as an old-style skin, so use *Upload cape PNG…* for those.
- **Tracking:** press **Start webcam**, look straight at the camera, then press **Calibrate** (or **C**).
- **Faces:** *Expressions → Open face editor* paints the face for *Normal*, *Eyes closed*, *Talking* and *Loud*.
- **Face designer:** *Expressions → Open face designer* builds a Story Mode-style face from separate parts: eyes, pupils
  that follow where you look, a closed eye, eyebrows that rise and lower with yours, and a mouth that smiles, frowns and
  opens as you talk (built from settings, or painted shapes). Each part has its own pixel grid; drag it into place on the
  face and scroll to resize it. New setups start with it on (the default design is made for the default skin); turn off
  *Use designed eyes* or *Use designed mouth* to go back to the simple eyes (blink) or mouth (talking faces); mix them
  freely, e.g. designed eyes with the simple mouth. Settings saved by older versions keep it off.
- **One eye:** if you have one eye, set *Accessibility → Eye tracking* to *My left eye only* or *My right eye only* (your own
  side, whether or not *Mirror* is on). That eye then drives blinks and pupils for both of the avatar's eyes, and the other
  side of your face is ignored for them. Press **Calibrate** again after changing it.
- **Text size:** *Accessibility → Text size* zooms the settings panel.
- **Mouth:** *Mouth (mic + face)* picks whether the mic, your mouth, or both open it.
- **Body type:** *Model → Body type* gives any skin Steve's normal (4px) or Alex's slim (3px) arms, like in Minecraft. A skin painted for
  the other type is refitted. (*Skin → Arm width* is how the skin itself is painted, if it's detected wrong.)
- **Nametag:** *Nametag → Show nametag* puts a Minecraft-style name above the head ("Player" until you type a *Name*).
  *Attach mode* makes it face the camera, turn with the head, or sit fixed on the head in 3D. *Text sharpness* only changes
  how crisp the text is; use *Size* to make it bigger.
- **Emotes:** click one in the *Emotes* grid, or press its hotkey (**Q W E R T Y U I** by default), to pop a heart,
  anger mark, sweat drop, question mark, exclamation mark, music note, zzz or sparkle up by your head, in OBS too. **+** at
  the end of the grid (or *Open emote editor*) makes a new one; the editor also changes these, or uploads a PNG, on a grid
  of up to 512×512 (*Grid*; scroll to zoom, middle-drag to move around). *Center* picks the point it's placed by and grows
  from: a pixel, or between pixels (click near a corner). It also sets where each shows, its size, how many seconds it
  lasts, how it appears (pop, float up, float down, fade, bounce) and whether it stacks with others; *Play* previews it on
  this screen only, and *Reset* puts a built-in one back. On touch screens they're in the *Poses* bar.
- **Hair motion:** *Model → Hair motion* (on by default) lets the head's outer layer hang from the top of the head and trail a little
  behind when you turn or nod. *Hair motion amount* sets how far.
- **Clothes motion:** *Model → Clothes motion* (off by default) lets the jacket and sleeves (the body's and arms' outer layers) trail a
  little when you lean, turn or move your arms. *Clothes motion amount* sets how far. Something on the jacket that shouldn't move, or a whole
  sleeve? Paint it red in *Choose which clothes move…*.
- **Background:** upload an image or a looping video, or use a colour or green screen.
- **Poses:** click a pose in the *Preset poses* grid, or press its hotkey (**1–8** by default).
- **Hotkeys and Stream Deck:** under *Preset poses → Hotkeys* or *Emotes → Hotkeys*, click a box and press the new key or
  combo (or the Stream Deck button that sends it); Backspace clears it. Each hotkey does one thing: giving it to another
  pose or emote moves it. They work while the page is focused; the MC Skin VTuber Studio app can also use
  them while another app, like your game, is focused.
- **Your own poses:** with the webcam on, click **+** at the end of the grid, then get into position: after the countdown
  (*+ countdown*, 3 s by default) the app saves where your arms are as a new pose. Rename or delete it under *My poses*, and
  give it a hotkey like the built-in ones.
- **Recording:** **● Record** (or its hotkey, **Shift+R** by default; change it under *Recording*) records the avatar's motion,
  the emotes you play (shown as markers on the timeline) and your mic if it's on; press again to stop.
  **Timeline** opens a floating panel (drag its top bar to move it, its corner to resize it) with your recordings. Play
  one back and it drives the avatar and the OBS overlay. Drag the ruler to scrub, drag on a track to select a range,
  drag a clip to move it; *Split*, *Trim start/end* (at the playhead), *Delete selection* and *Undo* edit it; scroll
  zooms, Shift+scroll pans. *Export* saves a video (WebM or MP4, with sound, at the window's size or the one picked next to it: 720p, 1080p,
  1440p, 4K, vertical, square or custom; it plays through once in real time and
  uses the scene's background, except an image background), the sound as WAV, or the motion as JSON, which
  *Import JSON…* loads back. Recordings are kept on your computer.
- **H** hides all UI. Drag to orbit, scroll to zoom, right-drag to pan.
- **Settings search:** type in the search box at the top of the panel to find a setting.
- **Language:** the menu at the top of the settings panel. It follows your system language until you pick one.

## Getting the model into your stream or call
1. **OBS / Streamlabs Browser Source (recommended, transparent):** *Sources → + → Browser*, URL
   `http://localhost:8417/overlay`, width/height = your canvas (e.g. 1920 × 1080). Leave *Shutdown source when not
   visible* and *Refresh browser when scene becomes active* unchecked. The control page's *OBS* section then shows
   **1 connected**. Keep the control page running while you stream: it does the tracking.
2. **Output window, for anything that captures windows** (OBS Window Capture, Discord or Zoom screen share): in the
   *OBS* section, click **Open output window**. It shows only the model, on green, and follows the main window live.
   In OBS, add a **Chroma Key** filter to remove the green.
3. **Discord / Zoom / Teams as your camera, through OBS Virtual Camera:** set up option 1 in an OBS scene, click
   **Start Virtual Camera** in OBS, then pick **OBS Virtual Camera** as your camera in Discord (*Settings → Voice & Video*)
   or Zoom. The call shows the whole OBS scene, so add a background behind the model in OBS.

Settings, skin, painted faces and background are stored by the server in `data/`, which is how the OBS overlay (with its
own browser storage) gets them. Use *Save / load files* to export everything to a file, or to move your setup to or from
the MC Skin VTuber Studio app.

## Development
`npm run check` runs the tests (translations, poses, emotes, overlay relay, face tracking, capes, timeline, CPM models and more).

### Translating
The app's text is in English; the language menu is at the top of the settings panel. Each language is one file in
`src/lang/` (Persian: `fa.json`), with the English on the left and the translation on the right:
```
"Start webcam": "روشن کردن وبکم",
```
- Fill in the right-hand side. An empty one shows the English, so a half-done file still works.
- Keep `{name}`-style words as they are: the app puts a name or number there.
- After changing any English text in the code, run `npm run lang`: it adds the new text to every language file and drops
  text the app no longer uses. `npm run check` fails until the files are up to date.
- A new language: add it to `LANGS` in `src/i18n.js` (and to `RTL` there if it's written right to left), then
  `echo {} > src/lang/<code>.json` and `npm run lang`.

## Files
- `server.js`: local server. It serves the page, stores shared state in `data/` and relays tracking to the OBS overlay
- `src/`: the page (tracking, model, face designer, UI), shared with the MC Skin VTuber Studio app
- `src/cape.js` / `src/capepicker.js` / `src/capes.json`: cape loading, the cape menu and the built-in list of official capes
- `src/lang/`: the translations
- `scripts/get-models.js`: downloads the tracking models into `models/` (run by `npm install`)
- `scripts/check-*.mjs`: the tests
- `start.bat`: Windows launcher (installs, starts the server, opens the full-speed browser window)
- `start.sh`: the same launcher for Linux
- `src/fonts/Monocraft.ttf`: the nametag's Minecraft-style font, [Monocraft](https://github.com/IdreesInc/Monocraft) by Idrees
  Hassan, under the SIL Open Font License 1.1 (`src/fonts/Monocraft-LICENSE.txt`)
