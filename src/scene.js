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
/** The smallest zoom-out (1: none) and shift (in half pictures) that shows a whole Box3. */
export function fitView(box, camera) {
  const x = [Infinity, -Infinity], y = [Infinity, -Infinity], p = new THREE.Vector3();
  camera.updateMatrixWorld();
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    const d = Math.max(1, -p.z) * tan, u = p.x / d / camera.aspect, v = p.y / d;
    x[0] = Math.min(x[0], u); x[1] = Math.max(x[1], u); y[0] = Math.min(y[0], v); y[1] = Math.max(y[1], v);
  }
  const zoom = Math.max(1, (x[1] - x[0]) / 2 / FIT, (y[1] - y[0]) / 2 / FIT), shift = ([a, b]) => Math.max(b - FIT * zoom, Math.min(0, a + FIT * zoom));
  return { zoom, x: shift(x), y: shift(y) };
}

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
    this.controls.update();
  }

  getCamera() {
    return { pos: this.camera.position.toArray().map((v) => +v.toFixed(2)), target: this.controls.target.toArray().map((v) => +v.toFixed(2)) };
  }

  applyScene(s) {
    const sc = s.scene;
    // 'image': the page draws the picture behind a transparent canvas.
    if (sc.background === 'transparent' || sc.background === 'image') { this.scene.background = null; this.renderer.setClearColor(0x000000, 0); }
    else this.scene.background = new THREE.Color(sc.background === 'green' ? '#00ff00' : sc.bgColor);
    const office = sc.place === 'office';
    if (office && !this.office) this.scene.add((this.office = new Office()).root);
    if (this.office) this.office.root.visible = office;
    this.floor.visible = sc.floor || office;
    this.controls.enabled = !sc.lockCamera;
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
        light.shadow.normalBias = 0.05;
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
   * Eases the picture back (and to the side) until a Box3 fits in it; null: back to the user's own view.
   * Only the picture changes (the camera's view offset), not where the camera is.
   */
  frame(box, dt) {
    const cam = this.camera, f = (this._frame ||= { zoom: 1, x: 0, y: 0 }), to = box ? fitView(box, cam) : { zoom: 1, x: 0, y: 0 };
    const k = 1 - Math.exp(-dt / 0.25);
    for (const key in f) f[key] += (to[key] - f[key]) * k;
    if (!box && Math.abs(f.zoom - 1) + Math.abs(f.x) + Math.abs(f.y) < 0.002) {
      Object.assign(f, to);
      if (cam.view?.enabled) cam.clearViewOffset();
      return;
    }
    // In picture widths / heights from its top left corner. (setViewOffset also sets the aspect: w / h.)
    cam.setViewOffset(cam.aspect, 1, ((1 + f.x - f.zoom) / 2) * cam.aspect, (1 - f.y - f.zoom) / 2, f.zoom * cam.aspect, f.zoom);
  }

  render() {
    this.controls.update();
    this.office?.openTo(this.camera);
    this.renderer.render(this.scene, this.camera);
  }
}
