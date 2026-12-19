// On-screen mirror pictures for the driver's view. In a left-hand-drive car the right door mirror sits far to
// the driver's right, at the very edge of a screen (and partly behind the windscreen pillar), so its picture
// is also drawn at the right edge of the screen, where you would glance for it. Optionally all three mirrors.
// The pictures reuse the live mirror render targets; they are drawn on top of the 3D view after the main render.
// Checking a mirror for the rules still needs the Z / X / R keys: the game cannot see where your eyes look.
import * as THREE from 'three';

export class MirrorInsets {
  constructor(player) {
    this.player = player;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
    this.items = {};
    for (const key of ['right', 'left', 'rear']) {
      const geo = new THREE.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // mirror image
      const img = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: player.mirrorRT[key].texture, depthTest: false, depthWrite: false }));
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0d0f12, depthTest: false, depthWrite: false, toneMapped: false }));
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x5b636e, depthTest: false, depthWrite: false, toneMapped: false }));
      // small caption under the picture
      const c = document.createElement('canvas'); c.width = 256; c.height = 40; const ctx = c.getContext('2d');
      ctx.fillStyle = '#0d0f12'; ctx.fillRect(0, 0, 256, 40); ctx.fillStyle = '#cfd6de'; ctx.font = 'bold 22px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText({ right: 'RIGHT MIRROR', left: 'LEFT MIRROR', rear: 'REAR-VIEW MIRROR' }[key], 128, 21);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false, toneMapped: false }));
      edge.renderOrder = 0; frame.renderOrder = 1; img.renderOrder = 2; label.renderOrder = 3;
      this.scene.add(edge, frame, img, label);
      this.items[key] = { img, frame, edge, label };
    }
  }

  // mode: 'off' | 'right' | 'all'
  render(renderer, mode) {
    for (const it of Object.values(this.items)) it.img.visible = it.frame.visible = it.edge.visible = it.label.visible = false;
    if (!mode || mode === 'off') return;
    const size = renderer.getSize(this._v || (this._v = new THREE.Vector2()));
    const W = size.x, H = size.y;
    const c = this.cam; c.right = W; c.top = H; c.updateProjectionMatrix();
    const place = (key, cx, cyTop, w, h) => {
      const it = this.items[key], y = H - cyTop - h / 2;
      it.img.position.set(cx, y, 0); it.img.scale.set(w, h, 1);
      it.frame.position.set(cx, y, 0); it.frame.scale.set(w + 8, h + 8, 1);
      it.edge.position.set(cx, y - 8, 0); it.edge.scale.set(w + 11, h + 27, 1);
      it.frame.position.y = y - 8; it.frame.scale.y = h + 24;
      it.label.position.set(cx, y - h / 2 - 10, 0); it.label.scale.set(Math.min(w, 150), 16, 1);
      it.img.visible = it.frame.visible = it.edge.visible = it.label.visible = true;
    };
    // side mirrors: about a sixth of the screen wide, just above the dashboard line (below the minimap and
    // siren box, above the speedometer), where you would glance for the real one
    const sw = Math.max(150, Math.min(300, W * 0.17)), sh = sw / 1.55;
    const top = Math.max(350, Math.min(H * 0.53, H - 200 - sh - 40));
    place('right', W - 14 - sw / 2 - 6, top, sw, sh);
    if (mode === 'all') {
      place('left', 14 + sw / 2 + 6, top, sw, sh);
      const rw = Math.max(240, Math.min(460, W * 0.26)), rh = rw / 3.4;
      place('rear', W / 2, 14, rw, rh);
    }
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    renderer.autoClear = ac;
  }
}
