// The detective's office: a room of blocks around the model (scene.place = 'office'). Its light is part of its picture
// (scene-src/office/build.py), so it neither needs lights nor changes how the model looks.
import * as THREE from 'three';
import { GROUPS, QUADS, SHEET, SIDES } from './office-data.js';

// The camera has to be on the inner side of a wall to see it and what stands at it: [axis, where the wall is, inner side].
const WALLS = { back: ['z', -48, 1], front: ['z', 64, -1], left: ['x', -72, 1], right: ['x', 72, -1] };

export class Office {
  constructor() {
    this.root = new THREE.Group();
    this.root.position.y = -0.05;   // the floor is just below the soles, and below the model's shadow
    // Nothing to see until the picture is there: without it everything would be black.
    const sheet = new THREE.TextureLoader().load(new URL('./office.png', import.meta.url).href, () => { material.visible = true; });
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.magFilter = THREE.NearestFilter;
    sheet.minFilter = THREE.LinearFilter;
    sheet.generateMipmaps = false;
    const material = new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false, visible: false });
    this.groups = GROUPS.map((name, g) => {
      const mesh = new THREE.Mesh(surfaces(g), material);
      mesh.name = name;
      this.root.add(mesh);
      return mesh;
    });
  }

  /** Opens the room towards the camera, like a doll's house. */
  openTo(camera) {
    for (const mesh of this.groups) {
      const wall = WALLS[mesh.name];
      if (wall) mesh.visible = (camera.position[wall[0]] - wall[1]) * wall[2] > 1;
    }
  }
}

function surfaces(group) {
  const [W, H] = SHEET, at = [], uv = [], index = [];
  for (let k = 0; k < QUADS.length; k += 9) {
    if (QUADS[k] !== group) continue;
    const [, side, x, y, z, w, h, u, v] = QUADS.slice(k, k + 9), [, right, up] = SIDES[side], n = at.length / 3;
    for (const [i, j] of [[0, 0], [w, 0], [w, h], [0, h]]) {
      at.push(x + right[0] * i + up[0] * j, y + right[1] * i + up[1] * j, z + right[2] * i + up[2] * j);
      uv.push((u + i) / W, 1 - (v + h - j) / H);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
