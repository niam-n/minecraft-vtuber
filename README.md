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
2. **Install** the libraries (three.js, MediaPipe and lil-gui go into `node_modules/`) and the tracking models (into `models/`):
   ```
   npm install
   ```
   On Windows you can skip this step, because `start.bat` runs it automatically every time it starts. Models already in
   `models/` aren't downloaded again.

### Running it
- **Windows:** double-click **`start.bat`**. It starts the server and opens the app in its own Chrome or Edge window. That window keeps running at full speed when a fullscreen game covers it (see *Fullscreen games* below). It uses its own browser profile, stored in `data/browser`, so the first time it asks again for camera and mic permission.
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
- **Low FPS:** turn on *Performance → Show FPS counter* and try *Fast preset*, and make sure hardware acceleration is on in your browser settings. With 8 or more processor cores the face and body trackers run on the processor, next to the drawing instead of in turns with it; *Performance → Tracking runs on* changes that.

## Using it
- **Skin:** drag a skin PNG onto the page or use *Upload skin PNG*. 64×64, legacy 64×32 and HD skins all work, and slim
  arms are detected automatically. Transparent pixels show as holes, on both layers. Minecraft draws the inner layer solid, so
  if a skin gets holes it shouldn't have, turn off *Model → Transparent pixels*.
- **Cape:** *Cape → Choose cape…* opens a menu of the official capes (Migrator, Vanilla, MINECON, Mojang and more) with previews and a search box. *Upload cape PNG…* uses your own: 64×32 (vanilla layout) and HD multiples, 46×22 (OptiFine) and 22×17 all work. *Hang angle* and *Swing* control how the cape sits and how much it swings when you turn. **The official cape list needs an internet connection**: capes are downloaded from Mojang's servers the first time you pick or preview them and cached in `data/capes/`, so ones you've used keep working offline. Offline, the menu still opens straight away and shows cached capes. **Uploaded capes work fully offline.** Dropping a 46×22 or 22×17 cape PNG onto the page works too; a 64×32 cape is the same size as an old-style skin, so use *Upload cape PNG…* for those.
- **Tracking:** press **Start webcam**, sit straight, look at the camera, then press **Calibrate** (or **C**).
- **Shoulders and arms:** *Body, arm & hand tracking* turns and tilts the avatar's shoulders with yours. Arms are followed
  even when an elbow or hand is outside the picture (the tracker estimates it), but keep both shoulders in view. When you
  turn so far that the face is lost, the body tracker keeps turning the head. *Shoulders turn with you* and *Shoulder joint
  movement* set how much; *Model → Bendy waist* lets the body twist and bend. *Full* tracks turns and arms better than *Lite*.
  A hand behind your head goes behind the avatar's too: keep that elbow raised and in the picture.
- **Faces:** *Expressions → Open face editor* paints the face for *Normal*, *Eyes closed*, *Talking* and *Loud*.
- **Face designer:** *Expressions → Open face designer* builds a Story Mode-style face from separate parts: eyes, pupils
  that follow where you look, a closed eye, eyebrows that rise and lower with yours, and a mouth that smiles, frowns and
  opens as you talk (built from settings, or painted shapes). Each part has its own pixel grid; drag it into place on the
  face and scroll to resize it. The default design is made for `src/default-skin.png`; new setups start with only its mouth
  on, as a sticker mouth. Turn off *Use designed eyes* or *Use designed mouth* to go back to the simple eyes (blink) or mouth (talking faces); mix them
  freely, e.g. designed eyes with the simple mouth. Settings saved by older versions keep it off.
- **Sticker mouth:** skins with no room for a pixel mouth can use a small one made of finer blocks: pick a look (*Smile*, *Cat (ω)*,
  *Little fang*) under *Expressions → Sticker mouth*. It opens as far as you do and follows your smile and lips. *Face
  designer → Mouth* moves and resizes it. Its colours come from your skin; turn off *Colours from the skin* there to pick your own. **Calibrate** with your mouth relaxed, so it rests shut.
- **Blinks:** the eyelids slide shut and open again instead of switching. *Face tracking → Blink softness* sets how long that takes.
- **One eye:** if you have one eye, set *Accessibility → Eye tracking* to *My left eye only* or *My right eye only* (your own
  side, whether or not *Mirror* is on). That eye then drives blinks and pupils for both of the avatar's eyes, and the other
  side of your face is ignored for them. Press **Calibrate** again after changing it.
- **Text size:** *Accessibility → Text size* zooms the settings panel.
- **Mouth:** *Mouth (mic + face)* picks whether the mic, your mouth, or both open it.
- **Nametag:** *Nametag → Show nametag* puts a Minecraft-style name above the head ("Player" until you type a *Name*).
  *Attach mode* makes it face the camera, turn with the head, or sit fixed on the head in 3D. *Text sharpness* only changes
  how crisp the text is; use *Size* to make it bigger.
- **Accessories:** *Accessories* adds cat ears, a tail, a huge bow on the hair or the back and a bell, in 3D and swinging along, on
  any skin. *Ribbon colour* and *Fur colour* match them to it. They are drawn in `src/accessories.mjs`, one character per block.
- **Hair motion:** *Model → Hair motion* (on by default) lets the front half of the head's outer layer hang from the top of the
  head and trail a little behind when you turn or nod; the back half stays still. The hair slides along the head and
  lifts off it, but never goes into it. *Hair motion amount* sets how far, *Hair softness* how loosely it swings.
- **Background:** upload an image or a looping video, or use a colour or green screen.
- **Room:** *Scene & camera → Room* puts the model in a detective's office made of blocks. The wall between the camera and the
  model opens as you orbit. The OBS overlay leaves the room out while *Transparent background in OBS* is on.
- **Settings search:** type in the search box at the top of the panel to find a setting.
- **H** hides all UI. Drag to orbit, scroll to zoom, right-drag to pan.
- **Camera during a movement:** the camera moves back by itself so that a whole-body movement fits in the picture. Move it yourself
  meanwhile (scroll, drag) and it's yours: the app leaves it alone until you pick a camera preset or reload.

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
`npm run check` runs the tests (poses, movements, an agent's movements, overlay relay, the office, face tracking sides, body and arm tracking, sticker mouth, follow camera).

## Files
- `server.js`: local server. It serves the page, stores shared state in `data/` and relays tracking to the OBS overlay
- `src/`: the page (tracking, model, face designer, UI), shared with the MC Skin VTuber Studio app
- `src/trackengine.js` / `src/trackworker.js`: the face and body trackers, and the workers they run in
- `src/moves.js`: whole-body movements. [MOVEMENTS.md](MOVEMENTS.md) lists them all and says where each one comes from
  (`node scripts/list-moves.mjs` updates it). The idle ones go on in the background, below your tracked arms, the poses
  and the other movements, also after a restart
  - `src/moves-own.mjs` / `src/dances.mjs`: the app's own, written in code; `src/choreo.mjs` explains how and works them out
  - `src/moves-data.js`: from [Emotecraft's emote collection](https://github.com/KosmX/Emotecraft-emotes) and Quaternius's
    Universal Animation Library [1](https://quaternius.com/packs/universalanimationlibrary.html) and
    [2](https://quaternius.com/packs/universalanimationlibrary2.html), all CC0, made by `scripts/build-moves.mjs`
    (`scripts/moves-list.json` says which)
- [AGENT.md](AGENT.md): what a language model is told so that it can use the avatar as its body: the movements there are, and how to make new
  ones (the website's `/arii` does this). `src/agent-read.mjs` has its two tools and reads its calls, `src/turning.mjs` turns it round on its feet and makes it point
  at things in the office (`src/things.mjs` says where they are: change it along with `scene-src/office/build.py`), `src/agent.mjs` turns what it wrote
  into a movement and keeps it possible; the page plays it with `window.vtuber.perform(...)` (`src/remote.js`)
- `src/model.js`: builds the model from a skin. [HIPS.md](HIPS.md) has the rules for how the legs join the body
- `src/cape.js` / `src/capepicker.js` / `src/capes.json`: cape loading, the cape menu and the built-in list of official capes
- `scripts/build-web.mjs`: makes a website version: only the model in its office, driven by the page around it through
  `src/remote.js` (movements, uploading a skin, turning through the website's skins, an agent's movements and voice); `src/site.js` says where the app's files are
- `scripts/get-models.js`: downloads the tracking models into `models/` (run by `npm install`)
- `scripts/check-*.mjs`: the tests
- `src/office.js`: the detective's office. Its picture (`src/office.png`, with the light painted on, so it costs nothing and leaves
  the skin's colours alone) and its surfaces (`src/office-data.js`) are made by `scene-src/office/build.py` (Python with numpy and
  Pillow): change that, not them
- `src/arii.png`: the skin new setups start with, Arii the detective cat, drawn by `skin-src/arii/build.py`.
  `src/default-skin.png`, by NiamN, was it before
- `skins/`: our own skins, Arii and her detective Ope Watson (three outfits, drawn by `skin-src/ope-watson/build.py`). Skins by
  others that you put there stay out of git
- `start.bat`: Windows launcher (installs, starts the server, opens the full-speed browser window)
- `src/fonts/Monocraft.ttf`: the nametag's Minecraft-style font, [Monocraft](https://github.com/IdreesInc/Monocraft) by Idrees
  Hassan, under the SIL Open Font License 1.1 (`src/fonts/Monocraft-LICENSE.txt`)
