// Renderer, camera, background, floor and the configurable light rig.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Office } from './office.js';

export const CAMERA_PRESETS = {
  head:  { pos: [0, 28, 40],  target: [0, 28, 0] },
  upper: { pos: [0, 23, 62],  target: [0, 21, 0] },
  full:  { pos: [0, 18, 100], target: [0, 16, 0] },
};

// Camera follow: the camera's place is stored relative to the head as if it faced forward, then turned with it.
/** The head's turn: yaw and pitch in the head's rotation order (model.js), without roll or the talking nod. */
export const headTurn = (pose) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.headPitch || 0, pose.headYaw || 0, 0, 'YXZ'));
/** { pos, target } relative to the head at pivot turned by q, as if it faced forward. */
export function anchorView(pos, target, pivot, q) {
  const inv = q.clone().invert(), local = (v) => v.clone().sub(pivot).applyQuaternion(inv).toArray().map((n) => +n.toFixed(3));
  return { pos: local(pos), target: local(target) };
}
/** Move pos and target (Vector3s, in place) to where view puts them for the head at pivot turned by q. */
export function placeView(view, pivot, q, pos, target) {
  pos.fromArray(view.pos).applyQuaternion(q).add(pivot);
  target.fromArray(view.target).applyQuaternion(q).add(pivot);
}

const FIT = 0.94;   // of the picture, for what has to fit
/** How far to move the camera (x: to its right, y: up, z: back; 0: not at all) until the picture shows a whole Box3. */
export function fitView(box, camera) {
  camera.updateMatrixWorld();
  const tan = FIT * Math.tan((camera.fov * Math.PI) / 360), slope = { x: tan * camera.aspect, y: tan }, move = new THREE.Vector3();
  const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
    .applyMatrix4(camera.matrixWorldInverse));
  // From z further back, a corner shows if it is less than slope * (z - corner.z) from the middle: that leaves lo - slope * z ... hi + slope * z to stand at.
  const lo = (a) => Math.max(...corners.map((c) => c[a] + slope[a] * c.z)), hi = (a) => Math.min(...corners.map((c) => c[a] - slope[a] * c.z));
  move.z = Math.max(0, ...['x', 'y'].map((a) => (lo(a) - hi(a)) / (2 * slope[a])));
  for (const a of ['x', 'y']) move[a] = Math.max(lo(a) - slope[a] * move.z, Math.min(0, hi(a) + slope[a] * move.z));
  return move;
}
const NO_MOVE = new THREE.Vector3(), _own = new THREE.Vector3(), _step = new THREE.Vector3();

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 1000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 5;               // not into the character: from inside, it takes ages to scroll out again
    this.framing = new THREE.Vector3();          // how far frame() has moved the camera
    this.framed = false;                         // it is keeping something in the picture
    this.own = false;                            // the user moved the camera meanwhile: it is theirs from then on
    this.held = false;                           // the user is dragging it right now
    this.glide = null;                           // on its own way to a view (glideTo)
    this.controls.addEventListener('start', () => { this.held = true; });
    this.controls.addEventListener('end', () => { this.held = false; });
    this.controls.addEventListener('change', () => { if (this.held && !this.glide) this.takeCamera(); });

    this.ambient = new THREE.AmbientLight('#ffffff', 0.5);
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#3b2f2a', 0.6);
    this.scene.add(this.ambient, this.hemi);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.35 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.lightObjs = [];
    this.helpers = new THREE.Group();
    this.scene.add(this.helpers);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** scale: 0.25..1 of the display's pixel density (capped at 2x). */
  setRenderScale(scale) {
    const ratio = Math.min(window.devicePixelRatio, 2) * scale;
    if (ratio !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(ratio);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setCamera(view) {
    this.camera.position.fromArray(view.pos);
    this.controls.target.fromArray(view.target);
    if ((this.own = !!view.own)) this.framing.set(0, 0, 0);   // (an overlay hears that the user took it)
    this.controls.update();
  }

  getCamera() {
    const view = { pos: this.camera.position.toArray().map((v) => +v.toFixed(2)), target: this.controls.target.toArray().map((v) => +v.toFixed(2)) };
    return this.own ? { ...view, own: true } : view;
  }

  /** Takes the camera to a view, around the model and not through it. The user has it back when it is there and they have let go. */
  glideTo(view, secs = 0.9) {
    this.controls.enableDamping = false; this.controls.update(); this.controls.enableDamping = true;   // nothing left of their last swing
    this.controls.enabled = this.own = false;
    const place = (pos, target) => ({ target, ...new THREE.Spherical().setFromVector3(pos.clone().sub(target)) });
    const from = place(this.camera.position, this.controls.target.clone()), to = place(new THREE.Vector3(...view.pos), new THREE.Vector3(...view.target));
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));   // the short way round
    this.glide = { view, from, to, k: 0, secs };
  }
  glideOn(dt) {
    const g = this.glide;
    if (!g) return;
    g.k = Math.min(1, g.k + dt / g.secs);
    const f = g.k * g.k * (3 - 2 * g.k), at = (key) => g.from[key] + (g.to[key] - g.from[key]) * f;
    this.controls.target.lerpVectors(g.from.target, g.to.target, f);
    this.camera.position.setFromSphericalCoords(at('radius'), at('phi'), at('theta')).add(this.controls.target);
    if (g.k === 1 && !this.held) { this.glide = null; this.controls.enabled = !this.locked; }
  }
  /** Where the picture is taken from: the user's camera, and how far frame() has moved it. */
  eye(out = new THREE.Vector3()) { return out.copy(this.framing).applyQuaternion(this.camera.quaternion).add(this.camera.position); }

  /** The same, or where it is on its way to. */
  bound() { return this.glide ? new THREE.Vector3(...this.glide.view.pos) : this.eye(); }

  applyScene(s) {
    const sc = s.scene;
    // 'image': the page draws the picture behind a transparent canvas.
    if (sc.background === 'transparent' || sc.background === 'image') { this.scene.background = null; this.renderer.setClearColor(0x000000, 0); }
    else this.scene.background = new THREE.Color(sc.background === 'green' ? '#00ff00' : sc.bgColor);
    const office = sc.place === 'office';
    if (office && !this.office) this.scene.add((this.office = new Office()).root);
    if (this.office) this.office.root.visible = office;
    this.floor.visible = sc.floor || office;
    this.locked = !!sc.lockCamera;
    this.controls.enabled = !this.locked && !this.glide;
    if (this.camera.fov !== sc.fov) { this.camera.fov = sc.fov; this.camera.updateProjectionMatrix(); }
  }

  applyLighting(s) {
    const L = s.lighting;
    this.renderer.toneMappingExposure = L.exposure;
    this.ambient.color.set(L.ambientColor); this.ambient.intensity = L.ambientIntensity;
    this.hemi.color.set(L.skyColor); this.hemi.groundColor.set(L.groundColor); this.hemi.intensity = L.hemiIntensity;

    // Rebuild light objects only when the count/type changes; otherwise update in place.
    const sig = L.lights.map((l) => l.type).join(',');
    if (sig !== this._sig) {
      for (const o of this.lightObjs) { this.scene.remove(o.light); if (o.light.target) this.scene.remove(o.light.target); o.light.dispose?.(); }
      this.helpers.clear();
      this.lightObjs = L.lights.map((cfg) => {
        const light = cfg.type === 'point' ? new THREE.PointLight() : new THREE.DirectionalLight();
        if (cfg.type === 'point') light.decay = 0;
        else { light.target.position.set(0, 18, 0); this.scene.add(light.target); }
        light.shadow.mapSize.set(2048, 2048);
        light.shadow.bias = -0.0004;
        light.shadow.normalBias = 0.2;   // (less leaves stripes where a bent leg and the body lie in one plane)
        if (light.isDirectionalLight) { Object.assign(light.shadow.camera, { left: -30, right: 30, top: 40, bottom: -10, near: 1, far: 300 }); light.shadow.camera.updateProjectionMatrix(); }
        const gizmo = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
        this.helpers.add(gizmo);
        this.scene.add(light);
        return { light, gizmo };
      });
      this._sig = sig;
    }
    L.lights.forEach((cfg, i) => {
      const { light, gizmo } = this.lightObjs[i];
      light.color.set(cfg.color);
      light.intensity = cfg.enabled === false ? 0 : cfg.intensity;
      light.position.set(cfg.x, cfg.y, cfg.z);
      light.castShadow = L.shadows && !!cfg.castShadow;
      // How dark shadows get. Full strength turns the dips in the 3D outer layer (e.g. between
      // strands of hair) nearly black; a bit lighter keeps the depth without that.
      light.shadow.intensity = L.shadowStrength ?? 0.55;
      const size = s.perf.shadowSize;
      if (light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, size);
        light.shadow.map?.dispose();
        light.shadow.map = null;   // re-created at the new size on the next render
      }
      if (light.isPointLight) light.distance = cfg.range || 0;
      gizmo.position.copy(light.position);
      gizmo.material.color.set(cfg.color);
    });
    this.helpers.visible = L.showHelpers;
  }

  /**
   * Eases the camera back (and to the side) until a Box3 fits in the picture; null: back to the user's own view.
   * Only for drawing (render): the user's camera stays where it is, unless they move it (takeCamera).
   */
  frame(box, dt) {
    this.framed = !!box;
    this.framing.lerp(box ? fitView(box, this.camera) : NO_MOVE, 1 - Math.exp(-dt / 0.25));
    if (!box && this.framing.lengthSq() < 1e-4) this.framing.set(0, 0, 0);
  }

  /** The user moves the camera: they go on from what they see, and frame() isn't to be used any more until the next setCamera. */
  takeCamera() {
    if (this.framed) this.own = true;
    this.camera.position.add(_step.copy(this.framing).applyQuaternion(this.camera.quaternion));
    this.controls.target.add(_step.copy(this.framing).setZ(0).applyQuaternion(this.camera.quaternion));
    this.framing.set(0, 0, 0);
  }

  render() {
    this.controls.update();
    const { position, quaternion } = this.camera;
    _own.copy(position);
    position.add(_step.copy(this.framing).applyQuaternion(quaternion));
    this.office?.openTo(this.camera);
    this.renderer.render(this.scene, this.camera);
    position.copy(_own);
  }
}
