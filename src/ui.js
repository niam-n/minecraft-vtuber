// Settings panel (lil-gui). Every change writes into app.settings and calls back into the app.
import GUI from 'lil-gui';
import { hotkey, isGlobalKey, otherAppsKey } from './poses.js';
import { ask } from './dialog.js';
import { t, fold, LANGS, choice, lang, setLang } from './i18n.js';

export function buildGui(app) {
  const s = app.settings;
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const gui = new GUI({ title: touch ? 'MC Skin VTuber Studio' : `MC Skin VTuber Studio  ·  ${t('H to hide')}`, width: 320 });
  gui.domElement.style.setProperty('--empty', JSON.stringify(t('Empty')));   // lil-gui's own text for a section with nothing in it (index.html)
  // Small screens: start with the panel collapsed (tap its title to open). Rebuilds keep its state.
  if (!app.gui && matchMedia('(max-width: 600px)').matches) gui.close();
  const rebuild = () => { app.rebuildModel(); app.save(); };
  const relight = () => { app.applyLighting(); app.save(); };
  const rescene = () => { app.applyScene(); app.save(); };
  const save = () => app.save();
  // Language first, and named in English too, so it can be found in a language you can't read.
  gui.add({ lang: choice }, 'lang', { [t('Auto (system language)')]: '', ...Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [v, k])) })
    .name(lang === 'en' ? 'Language' : `${t('Language')} (Language)`).onChange(setLang);

  // ---- Inputs (webcam and microphone)
  const fIn = gui.addFolder(t('Inputs'));
  const restartCam = () => { save(); if (app.tracker.running) app.startCamera(); };
  app.deviceCtrl = fIn.add(s.tracking, 'deviceId', app.camOptions || { [t('Default camera')]: '' }).name(t('Camera')).onChange(restartCam);
  fIn.add(s.perf, 'cameraFps', { [t('30 fps')]: 30, [t('60 fps (if your webcam supports it)')]: 60 }).name(t('Webcam frame rate')).onChange(restartCam);
  fIn.add(s.perf, 'cameraRes', { [t('640×480 (faster)')]: '480p', [t('1280×720')]: '720p' }).name(t('Webcam resolution')).onChange(restartCam);
  app.micDeviceCtrl = fIn.add(s.audio, 'deviceId', app.micOptions || { [t('Default microphone')]: '' }).name(t('Microphone')).onChange(() => { save(); if (app.mic.running) app.startMic(); });
  app.micButton = fIn.add({ toggle: () => app.toggleMic() }, 'toggle').name(app.mic.running ? t('Stop microphone') : t('Start microphone'));
  fIn.add(s.audio, 'noiseSuppression').name(t('Noise suppression')).onChange(() => { save(); if (app.mic.running) app.startMic(); });

  // ---- Skin
  const fSkin = gui.addFolder(t('Skin'));
  fSkin.add({ upload: () => app.pickSkinFile() }, 'upload').name(t('Upload skin PNG…'));
  fSkin.add(s.skin, 'arms', { [t('Auto-detect')]: 'auto', [t('Classic (4px)')]: 'classic', [t('Slim (3px)')]: 'slim' }).name(t('Arm width')).onChange(rebuild);
  fSkin.add({ reset: () => app.resetSkin() }, 'reset').name(t('Use default skin'));

  // ---- CPM model (cpm.js), worn instead of the skin
  const fCpm = gui.addFolder(t('CPM model'));
  fCpm.add({ upload: () => app.pickCpmFile() }, 'upload').name(t('Upload CPM model (.cpmproject)…'));
  fCpm.add(s.cpm, 'name').name(t('Model')).disable().listen();
  const cpmOn = fCpm.add(s.cpm, 'enabled').name(t('Use CPM model')).onChange(() => app.cpmSwitched());
  const cpmIdle = fCpm.add(s.cpm, 'idle').name(t('Idle animations')).onChange(save);
  const cpmBlink = fCpm.add(s.cpm, 'blink').name(t('Blink with my eyes')).onChange(save);
  const cpmTalk = fCpm.add(s.cpm, 'talk', { [t("The model's own")]: '' }).name(t('While talking, play')).onChange(save);
  // The designed face (Expressions) goes on the model's head, over its own eyes and mouth.
  const fCpmFace = fCpm.addFolder(t('Designed face on this model'));
  app.rigCtrls = [fCpmFace.add(s.face.rig, 'useEyes').name(t('Use designed eyes')).onChange(() => syncRig()), fCpmFace.add(s.face.rig, 'useMouth').name(t('Use designed mouth')).onChange(() => syncRig())];
  const syncRig = () => { app.rigCtrls.forEach((c) => c.updateDisplay()); save(); };
  fCpmFace.add(s.cpm, 'faceX', -8, 8, 0.05).name(t('Left / right')).onChange(save);
  fCpmFace.add(s.cpm, 'faceY', -8, 8, 0.05).name(t('Up / down')).onChange(save);
  fCpmFace.add(s.cpm, 'faceSize', 0.25, 3, 0.01).name(t('Size')).onChange(save);
  fCpmFace.add({ open: () => app.studio.toggle(true) }, 'open').name(t('Open face designer'));
  const cpmCtrls = [cpmOn, cpmIdle, cpmTalk, fCpm.add({ remove: () => app.removeCpm() }, 'remove').name(t('Remove CPM model'))];
  const fCpmAnim = fCpm.addFolder(t('Animations'));
  // Made here: `grid` and `tile` (below) don't exist yet, and this section comes first.
  const cpmGrid = Object.assign(document.createElement('div'), { className: 'pose-grid' });
  fCpmAnim.$children.append(cpmGrid);
  app.updateCpmButtons = () => {
    const on = (a) => (a.type === 'layer' ? s.cpm.layers[a.id] ?? !!a.value : s.cpm[a.type] === a.id);
    cpmGrid.replaceChildren(...(app.avatar.cpmModel?.animator.list ?? []).filter((a) => a.type !== 'value').map((a) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: a.name, title: a.name });   // names come from the file: text, never HTML
      b.classList.toggle('on', on(a));
      b.setAttribute('aria-pressed', String(on(a)));
      b.onclick = () => app.playCpm(a.id);
      return b;
    }));
  };
  const fCpmParts = fCpm.addFolder(t('Show / hide parts'));
  // Called when a model is loaded, removed or switched on or off.
  app.cpmChanged = () => {
    const anim = app.avatar.cpmModel?.animator, list = anim?.list ?? [];
    for (const c of cpmCtrls) c.disable(!app.cpm);
    cpmBlink.disable(!anim?.blinks);
    cpmTalk.options({ [t("The model's own")]: '', ...Object.fromEntries(list.filter((a) => a.type === 'gesture').map((a) => [a.name, a.id])) });
    for (const c of [...fCpmAnim.controllers]) c.destroy();
    for (const a of list) if (a.type === 'value') { s.cpm.layers[a.id] ??= a.value; fCpmAnim.add(s.cpm.layers, a.id, 0, 1, 0.01).name(a.name).onChange(save); }
    app.updateCpmButtons();
    fCpmAnim.show(list.length > 0);
    for (const c of [...fCpmParts.controllers]) c.destroy();
    const parts = app.avatar.cpmModel?.parts ?? [];
    for (const p of parts) {   // indented under the part they hang from
      const item = { get on() { return !s.cpm.off[p.id]; }, set on(v) { if (v) delete s.cpm.off[p.id]; else s.cpm.off[p.id] = true; } };
      fCpmParts.add(item, 'on').name(`${'\u2003'.repeat(Math.min(p.depth, 4))}${p.name}`).onChange(save);
    }
    fCpmParts.show(parts.length > 0);
    fCpmFace.show(!!anim);
  };
  app.cpmChanged();

  // ---- Cape
  const fCape = gui.addFolder(t('Cape'));
  fCape.add({ open: () => app.capePicker.toggle(true) }, 'open').name(t('🧥 Choose cape…'));
  fCape.add({ upload: () => app.pickCapeFile() }, 'upload').name(t('📁 Upload cape PNG…'));
  fCape.add(s.cape, 'name').name(t('Wearing')).disable().listen();
  fCape.add(s.cape, 'show').name(t('Show cape')).onChange(save);
  fCape.add(s.cape, 'tilt', 0, 30, 0.5).name(t('Hang angle (°)')).onChange(save);
  fCape.add(s.cape, 'thickness', 0, 2, 0.05).name(t('Thickness (px)')).onChange(save);
  fCape.add(s.cape, 'physics', 0, 3, 0.05).name(t('Swing (0 = stiff)')).onChange(save);
  fCape.add({ remove: () => app.removeCape() }, 'remove').name(t('Remove cape'));

  // ---- Model
  const fModel = gui.addFolder(t('Model'));
  fModel.add(s.model, 'showOuter').name(t('Outer layer (hat/jacket)')).onChange(rebuild);
  fModel.add(s.model, 'transparent').name(t('Transparent pixels')).onChange(rebuild);
  fModel.add(s.model, 'outerStyle', { [t('3D voxels')]: 'voxel', [t('Flat (vanilla)')]: 'flat' }).name(t('Outer layer style')).onChange(rebuild);
  fModel.add(s.model, 'outerThickness', 0.25, 2, 0.05).name(t('Outer layer depth')).onChange(() => app.rebuildModel()).onFinishChange(rebuild);
  fModel.add(s.model, 'shading', { [t('Lit')]: 'lit', [t('Unlit (flat colours)')]: 'unlit' }).name(t('Shading')).onChange(rebuild);
  fModel.add(s.model, 'roughness', 0, 1, 0.01).name(t('Surface roughness')).onChange(rebuild);
  fModel.add(s.model, 'showLegs').name(t('Show legs')).onChange(rebuild);
  fModel.add(s.model, 'body', { [t('Same as the skin')]: 'skin', [t('Steve (normal arms)')]: 'steve', [t('Alex (slim arms)')]: 'alex' }).name(t('Body type')).onChange(rebuild);
  fModel.add(s.model, 'elbows').name(t('Bendable elbows')).onChange(rebuild);
  fModel.add(s.model, 'elbowRow', 1, 10, 1).name(t('Elbow joint row (0 = shoulder)')).onChange(rebuild);
  fModel.add(s.model, 'hair').name(t('Hair motion (head outer layer)')).onChange(rebuild);
  fModel.add(s.model, 'hairAmount', 0, 3, 0.05).name(t('Hair motion amount')).onChange(save);
  // Which outer-layer pixels trail: e.g. glasses or a mask stay put while the hair swings.
  fModel.add({ open: () => app.hairEditor.show('head') }, 'open').name(t('Choose which pixels move…'));
  fModel.add(s.model, 'cloth').name(t('Clothes motion (jacket, sleeves)')).onChange(rebuild);
  fModel.add(s.model, 'clothAmount', 0, 2, 0.05).name(t('Clothes motion amount')).onChange(save);
  fModel.add({ open: () => app.hairEditor.show('body') }, 'open').name(t('Choose which clothes move…'));
  fModel.add(s.model, 'scale', 0.3, 3, 0.01).name(t('Model scale')).onChange(rebuild);

  // ---- Faces
  const fFace = gui.addFolder(t('Expressions (faces)'));
  fFace.add({ open: () => app.studio.toggle(true) }, 'open').name(t('Open face designer'));
  app.rigCtrls.push(fFace.add(s.face.rig, 'useEyes').name(t('Use designed eyes')).onChange(syncRig), fFace.add(s.face.rig, 'useMouth').name(t('Use designed mouth')).onChange(syncRig));
  fFace.add({ open: () => app.editor.toggle(true) }, 'open').name(t('Simple face editor (paints the skin)'));


  // ---- Nametag
  const fTag = gui.addFolder(t('Nametag'));
  fTag.add(s.nametag, 'enabled').name(t('Show nametag')).onChange(save);
  fTag.add(s.nametag, 'text').name(t('Name')).onChange(save);
  fTag.add(s.nametag, 'mode', {
    [t('Static (billboard)')]: 'static',
    [t('Rotate (follow head yaw)')]: 'rotate',
    [t('Flat 3D (attached to head)')]: 'flat3d',
  }).name(t('Attach mode')).onChange(save);
  fTag.add(s.nametag, 'font', { [t('Minecraft')]: 'minecraft', [t('Clean')]: 'clean' }).name(t('Font')).onChange(save);
  fTag.add(s.nametag, 'scale', 0.3, 3, 0.05).name(t('Size')).onChange(save);
  fTag.add(s.nametag, 'offsetY', 0, 24, 0.5).name(t('Height above head')).onChange(save);
  fTag.add(s.nametag, 'fontSize', 16, 128, 1).name(t('Text sharpness')).onChange(save);
  fTag.addColor(s.nametag, 'color').name(t('Text colour')).onChange(save);
  fTag.addColor(s.nametag, 'bgColor').name(t('Background colour')).onChange(save);
  fTag.add(s.nametag, 'bgAlpha', 0, 1, 0.01).name(t('Background opacity')).onChange(save);
  fTag.add(s.nametag, 'shadow').name(t('Text drop shadow')).onChange(save);
  fTag.close();

  const fMic = gui.addFolder(t('Mouth (mic + face)'));
  fMic.add(s.audio, 'mouthOff').name(t('Disable mouth')).onChange(save);
  fMic.add(s.audio, 'source', {
    [t('Mic or face (either opens it)')]: 'either',
    [t('Mic and face must agree')]: 'both',
    [t('Microphone only')]: 'mic',
    [t('Face tracking only')]: 'face',
  }).name(t('Mouth source')).onChange(save);
  fMic.add(s.audio, 'gain', -20, 30, 0.5).name(t('Mic boost (dB)')).onChange(save);
  fMic.add(s.audio, 'quietDb', -90, -5, 0.5).name(t('Talking threshold (dB)')).onChange(save);
  fMic.add(s.audio, 'loudDb', -80, 0, 0.5).name(t('Loud threshold (dB)')).onChange(save);
  fMic.add(s.audio, 'faceQuiet', 0.02, 0.9, 0.01).name(t('Face: talking threshold')).onChange(save);
  fMic.add(s.audio, 'faceLoud', 0.05, 1, 0.01).name(t('Face: wide-open threshold')).onChange(save);
  fMic.add(s.audio, 'holdMs', 0, 500, 10).name(t('Keep mouth open (ms)')).onChange(save);

  // ---- Tracking
  const fTrack = gui.addFolder(t('Face tracking'));
  fTrack.add(s.tracking, 'showPreview').name(t('Show webcam preview')).onChange(() => { app.applyScene(); save(); });
  fTrack.add(s.tracking, 'overlay', { [t('Face outline')]: 'contours', [t('Full mesh')]: 'mesh', [t('Points')]: 'points', [t('Off')]: 'off' }).name(t('Tracking overlay')).onChange(save);
  fTrack.add(s.tracking, 'previewSize', { [t('Small')]: 'small', [t('Medium')]: 'medium', [t('Large')]: 'large' }).name(t('Preview size')).onChange(() => { app.applyScene(); save(); });
  fTrack.add(s.tracking, 'previewOnStream').name(t('Keep preview when UI hidden')).onChange(() => { app.applyScene(); save(); });
  fTrack.add(s.tracking, 'mirror').name(t('Mirror (like a mirror)')).onChange(save);
  fTrack.add(s.tracking, 'smoothing', 0, 0.95, 0.01).name(t('Smoothing')).onChange(save);
  fTrack.add(s.tracking, 'headSensitivity', 0.2, 2.5, 0.05).name(t('Head sensitivity')).onChange(save);
  fTrack.add(s.tracking, 'tiltAmount', 0, 2, 0.05).name(t('Tilt amount (ear to shoulder)')).onChange(save);
  fTrack.add(s.tracking, 'maxSpeed', 1, 20, 0.5).name(t('Max head turn speed')).onChange(save);
  fTrack.add(s.tracking, 'returnAfter', 0, 30, 0.5).name(t('Face lost: re-centre after (s, 0 = never)')).onChange(save);
  fTrack.add(s.tracking, 'pitchInvert').name(t('Invert nod')).onChange(save);
  fTrack.add(s.tracking, 'bodyFollow', 0, 0.8, 0.01).name(t('Body follows head')).onChange(save);
  fTrack.add(s.tracking, 'lean', 0, 3, 0.05).name(t('Lean amount')).onChange(save);
  fTrack.add(s.tracking, 'blinkThreshold', 0.1, 0.9, 0.01).name(t('Blink threshold')).onChange(save);
  const winksCtrl = fTrack.add(s.tracking, 'winks').name(t('Separate eyes (winks)')).onChange(save);
  fTrack.add(s.tracking, 'autoBlink').name(t('Auto-blink')).onChange(save);
  fTrack.add(s.tracking, 'detectBlinks').name(t('Detect my blinks')).onChange(save);

  // ---- Arms
  const fArms = gui.addFolder(t('Arm & hand tracking'));
  const reArms = () => { save(); app.applyArms(); };
  fArms.add(s.arms, 'enabled').name(t('Track arms')).onChange(reArms);
  fArms.add(s.arms, 'quality', { [t('Lite (fast)')]: 'lite', [t('Full (more accurate)')]: 'full' }).name(t('Body tracker')).onChange(reArms);
  fArms.add(s.arms, 'aim', { [t('Shoulder -> wrist')]: 'wrist', [t('Shoulder -> elbow')]: 'elbow' }).name(t('No elbows: arm points at')).onChange(save);
  fArms.add(s.arms, 'handTwist').name(t('Hand rotation twists arm')).onChange(save);
  fArms.add(s.arms, 'twistAmount', 0, 1.5, 0.05).name(t('Twist amount')).onChange(save);
  fArms.add(s.arms, 'twistOffset', -180, 180, 5).name(t('Hand twist offset (°)')).onChange(save);
  fArms.add(s.arms, 'depth', 0, 1.5, 0.05).name(t('Forward/back reach')).onChange(save);
  fArms.add(s.arms, 'smoothing', 0, 0.95, 0.01).name(t('Arm smoothing')).onChange(save);
  fArms.add(s.arms, 'minVisibility', 0.2, 0.95, 0.01).name(t('Visibility needed')).onChange(save);
  fArms.close();

  // ---- Hotkeys, for poses and emotes alike. Click a box, then press the key or combo (or the Stream Deck button
  // that sends it); Backspace clears it. In the desktop app they also work while another app is focused, most of them
  // with Ctrl+Shift held (otherAppsKey). A hotkey does one thing: giving it to another pose or emote moves it there.
  const electron = /Electron\//.test(navigator.userAgent);
  // While you press a new hotkey, the desktop app lets go of the global ones, so pressing one records it instead.
  const pauseGlobal = (paused) => { if (electron) app.link?.send({ type: 'hotkeys', paused }); };
  const keyLabel = (k) => (k?.length === 1 ? k.toUpperCase() : k);   // older saves: 'q'
  const owners = () => [...app.allPoses().map((p) => [s.poses.keys, p.id, p.label]), ...s.emotes.list.map((e) => [s.emotes.keys, e.id, e.name]),
    ...app.allCameras().map((c) => [s.cameras.keys, c.id, c.label]), [s.recording, 'key', t('Record / stop')]];
  app.refreshKeys = () => {
    for (const c of gui.controllersRecursive()) if ([s.poses.keys, s.emotes.keys, s.cameras.keys, s.recording, s.hotkeys].includes(c.object)) c.updateDisplay();
    app.updatePoseButtons?.(); app.updateEmoteButtons?.(); app.updateCameraButtons?.(); app.updateRecName?.();
  };
  // The same choice in every list of hotkeys.
  let otherApps = s.hotkeys.otherApps;   // the last one agreed to
  const otherAppsBox = (folder) => {
    if (!electron) return;
    const c = folder.add(s.hotkeys, 'otherApps', { [t('Ctrl + Shift + the hotkey')]: 'Ctrl+Shift', [t('Ctrl + Alt + the hotkey')]: 'Ctrl+Alt', [t('Alt + the hotkey')]: 'Alt', [t('Just the hotkey')]: 'plain', [t('Nothing (off)')]: '' }).name(t('In other apps, press'));
    c.onChange(async (v) => {
      if (v === 'plain') {
        s.hotkeys.otherApps = otherApps; app.refreshKeys();   // not until you've said yes
        if (!(await ask(t("Your hotkeys won't type or do anything in other apps while this app is open. In Minecraft, 1-8, W, E and Q would stop working unless you change your hotkeys here. Use them alone anyway?"), { ok: t('Use them alone'), danger: true }))) return;
      }
      s.hotkeys.otherApps = otherApps = v;
      app.refreshKeys(); save();
    });
  };
  const keyBox = (folder, keys, id, label) => {
    keys[id] ??= '';
    const ctrl = folder.add(keys, id).name(label);
    ctrl.$input.readOnly = true;
    ctrl.$input.placeholder = t('click, then press keys');
    ctrl.$input.addEventListener('focus', () => pauseGlobal(true));
    ctrl.$input.addEventListener('blur', () => pauseGlobal(false));
    ctrl.$input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      const key = e.key === 'Backspace' || e.key === 'Delete' ? '' : hotkey(e);
      if (key === null) return;   // only modifiers so far: wait for the key
      if (/^[HC]$/.test(key)) return app.toast(t('{key} is already used (H hides the panel, C calibrates)', { key }), true);
      const other = key && owners().find(([ks, oid]) => !(ks === keys && oid === id) && ks[oid]?.toLowerCase() === key.toLowerCase());
      if (other) { other[0][other[1]] = ''; app.toast(t('{key} moved from "{name}"', { key, name: t(other[2]) })); }
      keys[id] = key;
      if (key && electron && !isGlobalKey(key)) {
        const there = otherAppsKey(key, s.hotkeys.otherApps);
        app.toast(there ? t('In other apps, press {key}', { key: there }) : t('{key} works while the app is focused. For other apps or a Stream Deck, add Ctrl or Alt', { key }));
      }
      app.refreshKeys(); save();
      ctrl.$input.blur();   // one press sets it
    });
  };
  // A grid of big buttons (poses, emotes), each with its hotkey in the corner.
  const tile = (text, title, onclick, key) => {
    const b = document.createElement('button');
    const there = electron && !isGlobalKey(key) && keyLabel(otherAppsKey(key, s.hotkeys.otherApps));
    b.type = 'button'; b.textContent = text; b.title = `${title}${key ? `  [${key}]` : ''}${there ? `\n${t('In other apps, press {key}', { key: there })}` : ''}`; b.onclick = onclick;
    if (key) b.append(Object.assign(document.createElement('kbd'), { textContent: key }));
    return b;
  };
  const grid = (folder) => { const g = document.createElement('div'); g.className = 'pose-grid'; folder.$children.append(g); return g; };

  // ---- Preset poses: yours after the built-in ones, and + to save your current pose.
  const fPoses = gui.addFolder(t('Preset poses'));
  const poseGrid = grid(fPoses);
  app.updatePoseButtons = () => poseGrid.replaceChildren(...app.allPoses().map((p) => {
    const on = app.poses.active === p.id, b = tile(t(p.short || p.label), on ? t('Stop: {name}', { name: t(p.label) }) : t(p.label), () => app.togglePose(p.id), keyLabel(s.poses.keys[p.id]));
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    return b;
  }), Object.assign(tile(app.capLeft != null ? String(app.capLeft) : '+',
    app.capLeft != null ? t('Saving your pose… click to cancel') : t('Save your current pose (after {n} s)', { n: s.poses.captureDelay }),
    () => app.addPose()), { className: 'add' }));
  fPoses.add(s.poses, 'captureDelay', 0, 15, 1).name(t('+ countdown (seconds)')).onChange(() => { save(); app.updatePoseButtons(); });
  const fMine = fPoses.addFolder(t('My poses'));
  const fKeys = fPoses.addFolder(t('Hotkeys'));
  // Rebuilt when you add, rename or delete one of your poses.
  app.renderPoseSettings = () => {
    for (const f of [fMine, fKeys]) for (const c of [...f.controllers]) c.destroy();
    fMine.show(s.poses.custom.length > 0);
    for (const p of s.poses.custom) {
      fMine.add(p, 'label').name(t('Name')).onFinishChange(() => { p.label = p.label.trim() || t('My pose'); app.posesChanged(); });
      fMine.add({ x: () => app.deletePose(p.id) }, 'x').name(t('Delete "{name}"', { name: p.label }));
    }
    otherAppsBox(fKeys);
    for (const p of app.allPoses()) keyBox(fKeys, s.poses.keys, p.id, t(p.label));
  };
  app.renderPoseSettings();
  app.updatePoseButtons();

  // ---- Emotes (emotes.js): a grid like the poses; + makes a new one in the emote editor.
  const fEmo = gui.addFolder(t('Emotes'));
  const emoteGrid = grid(fEmo);
  app.updateEmoteButtons = () => emoteGrid.replaceChildren(
    ...s.emotes.list.map((e) => tile(t(e.name), t('Play "{name}"', { name: t(e.name) }), () => app.playEmote(e.id), keyLabel(s.emotes.keys[e.id]))),
    Object.assign(tile('+', t('Make a new emote'), () => app.emoteEditor.create()), { className: 'add' }));
  fEmo.add({ open: () => app.emoteEditor.toggle(true) }, 'open').name(t('Open emote editor'));
  const fEmoKeys = fEmo.addFolder(t('Hotkeys'));
  // Rebuilt when the emote editor adds, removes or renames one.
  app.renderEmotes = () => {
    for (const c of [...fEmoKeys.controllers]) c.destroy();
    otherAppsBox(fEmoKeys);
    for (const e of s.emotes.list) keyBox(fEmoKeys, s.emotes.keys, e.id, t(e.name));
    app.updateEmoteButtons();
    app.renderPoseBar?.();
  };
  app.renderEmotes();

  // ---- Recording (recorder.js, tlpanel.js)
  const fRec = gui.addFolder(t('Recording'));
  const recBtn = fRec.add({ x: () => app.rec.toggleRecord() }, 'x');
  app.updateRecName = () => {
    const key = keyLabel(s.recording.key);
    recBtn.name(`${t('Record / stop')}${key ? `  [${key}]` : ''}`);
    document.getElementById('btn-rec').title = key ? t('Record your motion and mic. Hotkey: {key}', { key }) : t('Record your motion and mic');
  };
  fRec.add({ x: () => app.timeline.show() }, 'x').name(t('Show / hide timeline'));
  keyBox(fRec, s.recording, 'key', t('Record / stop hotkey'));
  otherAppsBox(fRec);
  app.updateRecName();

  // ---- Animation
  const fAnim = gui.addFolder(t('Idle animation'));
  fAnim.add(s.animation, 'breathing', 0, 3, 0.05).name(t('Breathing')).onChange(save);
  fAnim.add(s.animation, 'idleSway', 0, 3, 0.05).name(t('Arm sway')).onChange(save);
  fAnim.add(s.animation, 'talkBob', 0, 3, 0.05).name(t('Talking head bob')).onChange(save);
  fAnim.add(s.animation, 'elbowBend', 0, 120, 1).name(t('Resting elbow bend (°)')).onChange(save);
  fAnim.close();

  // ---- Lighting
  const fLight = gui.addFolder(t('Lighting'));
  fLight.add(s.lighting, 'exposure', 0.2, 2.5, 0.01).name(t('Exposure')).onChange(relight);
  fLight.addColor(s.lighting, 'ambientColor').name(t('Ambient colour')).onChange(relight);
  fLight.add(s.lighting, 'ambientIntensity', 0, 3, 0.01).name(t('Ambient intensity')).onChange(relight);
  fLight.addColor(s.lighting, 'skyColor').name(t('Sky colour')).onChange(relight);
  fLight.addColor(s.lighting, 'groundColor').name(t('Ground bounce colour')).onChange(relight);
  fLight.add(s.lighting, 'hemiIntensity', 0, 3, 0.01).name(t('Sky/ground intensity')).onChange(relight);
  fLight.add(s.lighting, 'shadows').name(t('Shadows')).onChange(relight);
  fLight.add(s.lighting, 'shadowStrength', 0, 1, 0.01).name(t('Shadow strength')).onChange(relight);
  fLight.add(s.lighting, 'showHelpers').name(t('Show light positions')).onChange(relight);
  fLight.add({ add: () => addLight('directional') }, 'add').name(t('+ Add directional light'));
  fLight.add({ add: () => addLight('point') }, 'add').name(t('+ Add point light'));
  const lightFolders = [];
  function addLight(type) {
    s.lighting.lights.push({ name: type === 'point' ? t('Point light {n}', { n: s.lighting.lights.length + 1 }) : t('Directional light {n}', { n: s.lighting.lights.length + 1 }), type, color: '#ffffff', intensity: type === 'point' ? 1.5 : 1, x: 20, y: 30, z: 30, castShadow: false, range: 0 });
    relight(); renderLights();
  }
  function renderLights() {
    while (lightFolders.length) lightFolders.pop().destroy();
    s.lighting.lights.forEach((l, i) => {
      if (l.enabled === undefined) l.enabled = true;
      const f = fLight.addFolder(t('Light: {name}', { name: t(l.name) }));
      lightFolders.push(f);
      f.add(l, 'enabled').name(t('On')).onChange(relight);
      f.addColor(l, 'color').name(t('Colour')).onChange(relight);
      f.add(l, 'intensity', 0, 6, 0.01).name(t('Intensity')).onChange(relight);
      f.add(l, 'x', -100, 100, 0.5).name(t('Position X (left/right)')).onChange(relight);
      f.add(l, 'y', -20, 120, 0.5).name(t('Position Y (height)')).onChange(relight);
      f.add(l, 'z', -100, 100, 0.5).name(t('Position Z (front/back)')).onChange(relight);
      f.add(l, 'castShadow').name(t('Casts shadows')).onChange(relight);
      if (l.type === 'point') f.add(l, 'range', 0, 200, 1).name(t('Range (0 = infinite)')).onChange(relight);
      f.add({ rm: () => { s.lighting.lights.splice(i, 1); relight(); renderLights(); } }, 'rm').name(t('Remove light'));
      f.close();
    });
  }
  app.renderLights = renderLights;
  renderLights();
  fLight.close();

  // ---- Scene
  const fScene = gui.addFolder(t('Scene & camera'));
  fScene.add(s.scene, 'background', { [t('Solid colour')]: 'color', [t('Image / video')]: 'image', [t('Green screen')]: 'green', [t('Transparent')]: 'transparent' }).name(t('Background')).onChange((v) => { rescene(); if (v === 'image' && !app.bg.hasSource(s.scene)) app.pickBackgroundFile(); });
  fScene.addColor(s.scene, 'bgColor').name(t('Background colour')).onChange(rescene);
  fScene.add({ up: () => app.pickBackgroundFile() }, 'up').name(t('Upload background image / video…'));
  fScene.add(s.scene, 'bgFit', { [t('Fill (crop)')]: 'cover', [t('Fit (letterbox)')]: 'contain', [t('Stretch')]: 'stretch', [t('Centre (original size)')]: 'center', [t('Tile')]: 'tile' }).name(t('Image fit')).onChange(rescene);
  fScene.add(s.scene, 'bgBlur', 0, 30, 0.5).name(t('Image blur')).onChange(rescene);
  fScene.add(s.scene, 'bgDim', 0, 0.9, 0.01).name(t('Image darken')).onChange(rescene);
  fScene.add({ rm: () => app.removeBackground() }, 'rm').name(t('Remove background image'));
  fScene.add(s.scene, 'floor').name(t('Floor shadow')).onChange(rescene);
  fScene.add(s.scene, 'fov', 10, 70, 1).name(t('Field of view')).onChange(rescene);
  fScene.add(s.scene, 'lockCamera').name(t('Lock camera (no drag)')).onChange(rescene);
  app.followCtrl = fScene.add(s.scene, 'follow').name(t('Camera follows your face')).onChange((v) => {
    if (v) app.anchorFollow(); else s.scene.camera = app.stage.getCamera();
    rescene();
  });
  fScene.close();

  // ---- Camera presets: the built-in views, then yours; + saves the camera as it is now (place, field of view, face follow).
  const fCams = gui.addFolder(t('Camera presets'));
  const camGrid = grid(fCams);
  app.updateCameraButtons = () => camGrid.replaceChildren(
    ...app.allCameras().map((c) => tile(t(c.label), c.title || t(c.label), () => app.useCamera(c.id), keyLabel(s.cameras.keys[c.id]))),
    Object.assign(tile('+', t('Save the current camera'), () => app.addCamera()), { className: 'add' }));
  const fMyCams = fCams.addFolder(t('My camera presets'));
  const fCamKeys = fCams.addFolder(t('Hotkeys'));
  // Rebuilt when you add, rename or delete one of your camera presets.
  app.renderCameraSettings = () => {
    for (const f of [fMyCams, fCamKeys]) for (const c of [...f.controllers]) c.destroy();
    fMyCams.show(s.cameras.custom.length > 0);
    for (const c of s.cameras.custom) {
      fMyCams.add(c, 'label').name(t('Name')).onFinishChange(() => { c.label = c.label.trim() || t('My camera'); app.camerasChanged(); });
      fMyCams.add({ x: () => app.deleteCamera(c.id) }, 'x').name(t('Delete "{name}"', { name: c.label }));
    }
    otherAppsBox(fCamKeys);
    for (const c of app.allCameras()) keyBox(fCamKeys, s.cameras.keys, c.id, t(c.label));
  };
  app.renderCameraSettings();
  app.updateCameraButtons();

  // ---- Performance
  const fPerf = gui.addFolder(t('Performance'));
  const perf = () => { app.applyPerf(); save(); };
  fPerf.add(s.perf, 'showFps').name(t('Show FPS counter')).onChange(perf);
  fPerf.add({ go: () => app.fastPreset() }, 'go').name(t('Fast preset (slower PCs)'));
  fPerf.add(s.perf, 'bodyEvery', { [t('Every frame')]: 1, [t('Every 2nd frame')]: 2, [t('Every 3rd frame')]: 3 }).name(t('Arm tracking runs')).onChange(perf);
  fPerf.add(s.perf, 'renderScale', 0.25, 1, 0.05).name(t('Render resolution')).onChange(perf);
  fPerf.add(s.perf, 'fpsCap', 30, 240, 5).name(t('Max render FPS')).onChange(perf);
  fPerf.add(s.perf, 'shadowSize', { [t('Low (512)')]: 512, [t('Medium (1024)')]: 1024, [t('High (2048)')]: 2048, [t('Ultra (4096)')]: 4096 }).name(t('Shadow quality')).onChange(relight);
  fPerf.close();

  // ---- OBS
  const fObs = gui.addFolder(t('OBS (Browser Source)'));
  const obsInfo = { status: '', url: '' };
  const statusCtrl = fObs.add(obsInfo, 'status').name(t('Overlays in OBS')).disable();
  const urlCtrl = fObs.add(obsInfo, 'url').name(t('Browser Source URL')).disable();
  app.obsStatus = () => {
    const l = app.link;
    if (!l) obsInfo.status = app.hostedObs ? t('off until you copy the overlay URL') : t('needs the local server');
    else if (!l.connected && !app.overlays) obsInfo.status = l.constructor.name === 'Link' ? t('server not reachable') : t('connecting…');
    else if (!app.overlays) obsInfo.status = t('none connected');
    else {
      const n = app.overlays;
      obsInfo.status = l.direct === undefined ? t('{n} connected', { n }) : l.direct >= n ? t('{n} connected (direct)', { n }) : t('{n} connected (relayed, lower frame rate)', { n });
    }
    obsInfo.url = app.overlayUrl || (app.hostedObs ? t('(press Copy overlay URL)') : t('(run the local server)'));
    statusCtrl.updateDisplay(); urlCtrl.updateDisplay();
  };
  app.obsStatus();
  fObs.add({ copy: () => app.copyOverlayUrl() }, 'copy').name(t('Copy overlay URL'));
  if (app.hostedObs) fObs.add({ x: () => app.newOverlayLink() }, 'x').name(t('New overlay link (if it leaked)'));
  fObs.add(s.obs, 'transparent').name(t('Transparent background in OBS')).onChange(save);
  // The overlay in its own window, on green, for Window Capture (OBS, Discord, Zoom, ...).
  fObs.add({ x: () => window.open('/overlay?green', 'output', 'width=1280,height=720') }, 'x').name(t('Open output window'));

  // ---- Accessibility
  const fA11y = gui.addFolder(t('Accessibility'));
  // Zooms the whole panel (index.html: --ui-scale), so controls grow with their text and stay usable.
  // Clamped: a settings file with a huge size would push the slider (and Reset) off the screen.
  const textSize = () => document.documentElement.style.setProperty('--ui-scale', Math.min(2, Math.max(0.8, +s.accessibility.textSize || 1)));
  fA11y.add(s.accessibility, 'textSize', 0.8, 2, 0.05).name(t('Text size')).onChange(() => { textSize(); save(); });
  textSize();
  // For people with one eye: it drives both of the avatar's eyes, so there are no separate winks to track.
  const oneEye = () => winksCtrl.disable(!!s.accessibility.oneEye);
  fA11y.add(s.accessibility, 'oneEye', { [t('Both eyes')]: '', [t('My left eye only')]: 'left', [t('My right eye only')]: 'right' })
    .name(t('Eye tracking')).onChange(() => { oneEye(); save(); });
  oneEye();
  if (electron && /Windows/.test(navigator.userAgent)) fA11y.add(s.accessibility, 'minimizeToTray').name(t('Minimize to system tray')).onChange(save);

  // ---- Presets
  const fPre = gui.addFolder(t('Save / load files'));
  fPre.add({ x: () => app.exportSettings() }, 'x').name(t('Export settings file'));
  fPre.add({ x: () => app.importSettings() }, 'x').name(t('Import settings file'));
  fPre.add({ x: () => app.resetAll() }, 'x').name(t('Reset everything'));
  fPre.close();

  // Every section starts closed.
  for (const f of gui.foldersRecursive()) f.close();
  addSearch(gui);
  return gui;
}

/** A search box at the top: shows only settings (or whole sections) whose name matches, with their sections open. */
function addSearch(gui) {
  const box = document.createElement('input');
  box.type = 'search'; box.className = 'gui-search'; box.placeholder = t('Search settings…');
  box.setAttribute('aria-label', t('Search settings'));
  gui.$children.prepend(box);
  let wasOpen = null;   // which sections were open before searching, to put back when the box is cleared
  // hit: this folder's title (or a parent's) matched, so everything inside shows.
  const filter = (folder, q, hit) => {
    let any = false;
    for (const f of folder.folders) {
      const self = hit || fold(f._title).includes(q), v = filter(f, q, self) || self;
      f.show(v); f.open(v); any ||= v;
    }
    for (const c of folder.controllers) { const v = hit || fold(c._name).includes(q); c.show(v); any ||= v; }
    return any;
  };
  box.addEventListener('input', () => {
    const q = fold(box.value.trim());
    if (q) { wasOpen ||= new Map(gui.foldersRecursive().map((f) => [f, !f._closed])); filter(gui, q, false); return; }
    for (const c of gui.controllersRecursive()) c.show();
    for (const f of gui.foldersRecursive()) f.show().open(wasOpen?.get(f) ?? false);
    wasOpen = null;
  });
}
