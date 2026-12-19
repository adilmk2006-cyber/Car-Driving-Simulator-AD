// Ground, sky, lighting, buildings, palms, street lights, mosque, car park.
// Static collision shapes are collected in `colliders` for the physics.
import * as THREE from 'three';
import { makeRng, add, scale, rightOf, leftOf, ringPoint, TAU } from '../core/math2d.js';
import { frondTexture, trunkTexture, sandTexture, facadeTexture, facadeSurface, shopTexture, shopSurface, SHOP_VARIANTS, roofTexture, skylineTexture, paverTexture, asphaltTexture, asphaltSurface } from './textures.js';
import { SURF } from './roadNetwork.js';
import { GeoBuilder, Y } from './roadMeshes.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { GFX, mat, SURF as MS } from '../core/gfx.js';

// sun direction (from the ground towards the sun): early afternoon, high in the south-west sky
const SUN_DIR = new THREE.Vector3(-120, 220, 90).normalize();

export class Scenery {
  constructor(net, scene, quality) {
    this.net = net; this.scene = scene; this.quality = quality;
    this.colliders = { boxes: [], circles: [] };
    this.driveways = [];
    this.carPark = null;
    this.group = new THREE.Group(); this.group.name = 'scenery';
    scene.add(this.group);
    this.rng = makeRng(2024);
    this._occupied = new Uint8Array(net.raster.w * net.raster.h);
    this._lights();
    this._sky();
    this._ground();
    this._mosque();
    this._school();
    this._carPark();
    this._buildings();
    this._palms();
    this._streetLights();
    this._skyline();
  }

  _lights() {
    // with physically based materials most of the ambient light comes from the sky environment map
    const hemi = GFX.pbr ? new THREE.HemisphereLight(0xd8e6f2, 0xa38b68, 0.0) : new THREE.HemisphereLight(0xdfeaf5, 0xb59a72, 1.15);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1dc, GFX.pbr ? 3.3 : 2.2);
    sun.position.set(-120, 220, 90);
    sun.target.position.set(0, 0, 0);
    this.scene.add(sun, sun.target);
    this.sun = sun; this.hemi = hemi;
    if (this.quality !== 'low') {
      sun.castShadow = true;
      const s = this.quality === 'high' ? 4096 : 2048;
      sun.shadow.mapSize.set(s, s);
      const d = this.quality === 'high' ? 85 : 70;
      Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 10, far: 500 });
      sun.shadow.camera.updateProjectionMatrix(); // without this the shadow box stays at the 10 m default
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.04;
      sun.shadow.radius = this.quality === 'high' ? 3 : 2; // softened edges (PCF)
    }
    // haze: the horizon of the sky fades into the same colour
    this.scene.fog = GFX.pbr ? new THREE.Fog(0xcdd3d4, 220, 1300) : new THREE.Fog(0xd9d2c3, 160, 900);
  }
  // keep the shadow camera centred on the player
  followSun(p) {
    const off = SUN_DIR.clone().multiplyScalar(260);
    // snap to shadow-map texels so shadow edges do not shimmer as the car moves
    const cam = this.sun.shadow.camera, tex = (cam.right - cam.left) / this.sun.shadow.mapSize.x;
    const x = Math.round(p.x / tex) * tex, z = Math.round(p.z / tex) * tex;
    this.sun.position.set(x + off.x, off.y, z + off.z);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
  }
  // per frame: slowly drifting clouds
  update(dt) { if (this.skyU) this.skyU.time.value += dt; }

  _sky() {
    if (GFX.pbr) return this._physicalSky();
    const geo = new THREE.SphereGeometry(1800, 32, 16);
    const cols = [];
    const top = new THREE.Color(0x6fa2d3), mid = new THREE.Color(0xc9d7e0), hor = new THREE.Color(0xe6dccb);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 1800;
      const c = y > 0.25 ? mid.clone().lerp(top, Math.min(1, (y - 0.25) / 0.6)) : hor.clone().lerp(mid, Math.max(0, y / 0.25));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -10; sky.name = 'sky';
    this.sky = sky; this.scene.add(sky);
  }

  // Preetham sky (three.js Sky addon) with a hazy desert atmosphere, sun disc and light clouds
  _physicalSky() {
    const sky = new Sky();
    sky.scale.setScalar(20000); sky.frustumCulled = false; sky.name = 'sky';
    const u = sky.material.uniforms;
    u.turbidity.value = 7.5; u.rayleigh.value = 1.15; u.mieCoefficient.value = 0.0055; u.mieDirectionalG.value = 0.82;
    u.cloudCoverage.value = 0.22; u.cloudDensity.value = 0.32; u.cloudElevation.value = 0.55; u.cloudScale.value = 0.00022; u.cloudSpeed.value = 0.00001;
    u.sunPosition.value.copy(SUN_DIR);
    u.skyGain = { value: 1.0 };
    sky.material.fragmentShader = sky.material.fragmentShader
      .replace('uniform float time;', 'uniform float time;\nuniform float skyGain;')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * skyGain, 1.0 );');
    sky.renderOrder = -10;
    this.sky = sky; this.skyU = u; this.scene.add(sky);
  }

  // Environment map for reflections and ambient light: a calibrated sky gradient (blue zenith, pale hazy horizon)
  // over a sunlit sand ground, pre-filtered once. Values are linear radiance, balanced against the sun so that
  // shade is about a third as bright as sunlight, as on a clear desert day.
  makeEnvironment(renderer) {
    if (!GFX.pbr) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 48, 24);
    const pos = geo.attributes.position, col = [];
    const zen = new THREE.Color(0.16, 0.29, 0.55), mid = new THREE.Color(0.36, 0.45, 0.6), hor = new THREE.Color(0.66, 0.66, 0.64), gnd = new THREE.Color(0.42, 0.35, 0.26);
    const sun = new THREE.Vector3().copy(SUN_DIR), v = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const y = v.y;
      if (y < -0.04) c.copy(gnd);
      else if (y < 0.02) c.copy(gnd).lerp(hor, (y + 0.04) / 0.06);
      else if (y < 0.3) c.copy(hor).lerp(mid, (y - 0.02) / 0.28);
      else c.copy(mid).lerp(zen, Math.min(1, (y - 0.3) / 0.6));
      // brighter haze around the sun
      const k = Math.max(0, v.dot(sun)); c.addScalar(Math.pow(k, 8) * 0.9);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const rt = pmrem.fromScene(env, 0.04, 0.1, 100);
    geo.dispose(); pmrem.dispose();
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 1.0;
    this.envRT = rt;
  }

  _ground() {
    const tex = sandTexture().clone(); tex.needsUpdate = true; tex.repeat.set(160, 160);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), mat({ map: tex }));
    g.rotation.x = -Math.PI / 2; g.position.y = Y.ground; g.receiveShadow = true; g.name = 'ground';
    this.group.add(g);
    // paved plazas inside the city area (between the outer perimeter roads)
    const b = this.net.bounds;
    const pav = paverTexture().clone(); pav.needsUpdate = true; pav.repeat.set((b.maxX - b.minX) / 4, (b.maxZ - b.minZ) / 4);
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), mat({ map: pav, color: 0xd8cfbf }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.set((b.minX + b.maxX) / 2, 0.01, (b.minZ + b.maxZ) / 2); plaza.receiveShadow = true;
    this.group.add(plaza);
  }

  // ---- occupancy helpers on the road raster ----
  _areaFree(x0, z0, x1, z1, margin = 2) {
    const R = this.net.raster;
    for (let z = z0 - margin; z <= z1 + margin; z += 1) for (let x = x0 - margin; x <= x1 + margin; x += 1) {
      const k = R.idx(x, z); if (k < 0) return false;
      if (R.data[k] !== SURF.NONE || this._occupied[k]) return false;
    }
    return true;
  }
  _occupy(x0, z0, x1, z1) {
    const R = this.net.raster;
    for (let z = z0; z <= z1; z += 0.5) for (let x = x0; x <= x1; x += 0.5) { const k = R.idx(x, z); if (k >= 0) this._occupied[k] = 1; }
  }

  _mosque() {
    // NW block centre
    const cx = -128, cz = -128;
    if (!this._areaFree(cx - 24, cz - 24, cx + 24, cz + 24, 1)) return;
    this._occupy(cx - 26, cz - 26, cx + 26, cz + 26);
    const white = mat({ color: 0xf4f1ea });
    const g = new THREE.Group(); g.name = 'mosque';
    const base = new THREE.Mesh(new THREE.BoxGeometry(34, 9, 34), white); base.position.set(cx, 4.5, cz); g.add(base);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 4, 24), white); drum.position.set(cx, 11, cz); g.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.5, 24, 12, 0, TAU, 0, Math.PI / 2), mat({ color: 0xe8e2d5 })); dome.position.set(cx, 13, cz); g.add(dome);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3, 8), mat({ color: 0xc9a227 }, { roughness: 0.3, metalness: 1 })); fin.position.set(cx, 23, cz); g.add(fin);
    for (const [dx, dz] of [[-15, -15], [15, -15]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 34, 12), white); m.position.set(cx + dx, 17, cz + dz); g.add(m);
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 1, 12), white); bal.position.set(cx + dx, 27, cz + dz); g.add(bal);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4, 12), mat({ color: 0xe8e2d5 })); top.position.set(cx + dx, 36, cz + dz); g.add(top);
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(g);
    this.colliders.boxes.push({ x0: cx - 17, z0: cz - 17, x1: cx + 17, z1: cz + 17, kind: 'building' });
    this.mosque = { x: cx, z: cz };
  }

  // school (handbook §2.5.3: children near schools; 'Children' warning signs and a zebra crossing outside)
  _school() {
    const lm = (this.net.map.landmarks || []).find((l) => l.type === 'school');
    if (!lm) return;
    const cx = lm.x, cz = lm.z, W = 46, D = 20;
    if (!this._areaFree(cx - W / 2 - 4, cz - D / 2 - 18, cx + W / 2 + 4, cz + D / 2 + 4, 1)) return;
    this._occupy(cx - W / 2 - 6, cz - D / 2 - 22, cx + W / 2 + 6, cz + D / 2 + 30);
    const g = new THREE.Group(); g.name = 'school';
    const wall = mat({ color: 0xe9dcc0 }), trim = mat({ color: 0x2f6db3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, 8, D), wall); body.position.set(cx, 4, cz); g.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 16), wall); wing.position.set(cx - W / 2 + 7, 4, cz - D / 2 - 8); g.add(wing);
    for (const y of [3.2, 6.6]) { const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.5, D + 0.2), trim); band.position.set(cx, y, cz); g.add(band); }
    // sign board facing the road (south)
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const ctx = c.getContext('2d');
    ctx.fillStyle = '#0a6e3f'; ctx.fillRect(0, 0, 512, 128); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Arial, Tahoma, sans-serif'; ctx.fillText('مدرسة الواحة', 256, 40); ctx.font = 'bold 34px Arial, sans-serif'; ctx.fillText('AL WAHA SCHOOL', 256, 94);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), mat({ map: tex }, MS.sign)); board.position.set(cx, 9.4, cz + D / 2 + 0.05); g.add(board);
    // low boundary wall with a gate towards the road
    const fence = mat({ color: 0xd8cdb5 });
    const fz = cz + D / 2 + 26;
    for (const [x0, x1] of [[cx - W / 2 - 4, cx - 4], [cx + 4, cx + W / 2 + 4]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 1.2, 0.3), fence); f.position.set((x0 + x1) / 2, 0.6, fz); g.add(f); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(g);
    this.colliders.boxes.push({ x0: cx - W / 2, z0: cz - D / 2, x1: cx + W / 2, z1: cz + D / 2, kind: 'building' });
    this.colliders.boxes.push({ x0: cx - W / 2, z0: cz - D / 2 - 16, x1: cx - W / 2 + 14, z1: cz - D / 2, kind: 'building' });
    this.school = { x: cx, z: cz };
  }

  isDriveway(x, z) { for (const d of this.driveways) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return true; return false; }
  // paved off-road areas (car park, driveways) where grip is normal
  isPaved(x, z) { const c = this.carPark; return this.isDriveway(x, z) || (c && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1); }

  _carPark() {
    const K = this.net.nodes.K; if (!K) return;
    const x0 = K.x - 70, x1 = K.x - 20, z0 = K.z + 22, z1 = K.z + 58;
    if (!this._areaFree(x0, z0, x1, z1, 0)) return;
    this._occupy(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
    const gb = new GeoBuilder();
    gb.rect({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, { x: 1, z: 0 }, (x1 - x0) / 2, (z1 - z0) / 2, 0.05, 1 / 7, [0.85, 0.85, 0.85]);
    const lot = new THREE.Mesh(gb.build(), mat({ vertexColors: true, color: 0xd0d0d0, map: asphaltTexture() }, asphaltSurface()));
    lot.receiveShadow = true; this.group.add(lot);
    // bay lines
    const lines = new GeoBuilder();
    for (let x = x0 + 2; x <= x1 - 2; x += 2.6) {
      for (const [za, zb] of [[z0 + 1, z0 + 6], [z1 - 6, z1 - 1]]) lines.ribbon([{ x, z: za }, { x, z: zb }], 0.07, 0.07, 0.07, 0, [0.95, 0.95, 0.95]);
    }
    this.group.add(new THREE.Mesh(lines.build(), mat({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }, MS.paint)));
    this.carParkBays = [];
    for (let x = x0 + 3.3; x <= x1 - 3; x += 2.6) { this.carParkBays.push({ x, z: z0 + 3.5, yaw: Math.PI }); this.carParkBays.push({ x, z: z1 - 3.5, yaw: 0 }); }
    this.carPark = { x0, z0, x1, z1 };
    // driveway with a dropped kerb from Al Marsa Street into the car park
    const road = this.net.roads.marsa;
    if (road) {
      const dz0 = K.z + road.hw - 0.2, dz1 = z0 + 0.6, dx = (x0 + x1) / 2;
      const dw = new GeoBuilder();
      dw.rect({ x: dx, z: (dz0 + dz1) / 2 }, { x: 0, z: 1 }, (dz1 - dz0) / 2, 3.6, 0.165, 1 / 7, [0.8, 0.8, 0.8]);
      const dm = new THREE.Mesh(dw.build(), mat({ vertexColors: true, color: 0x5a5a5a }));
      dm.receiveShadow = true; this.group.add(dm);
      this.driveways.push({ x0: dx - 3.6, z0: dz0, x1: dx + 3.6, z1: dz1 });
      this.net.raster.fillOrientedRect({ x: dx, z: (dz0 + dz1) / 2 }, { x: 0, z: 1 }, (dz1 - dz0) / 2, 3.6, SURF.ROAD);
    }
  }

  _buildings() {
    const net = this.net, b = net.bounds, rng = this.rng;
    const hiQ = GFX.pbr, vr = makeRng(555); // vr: visual-only randomness (the layout keeps using rng, unchanged)
    const styles = 5;
    const builders = Array.from({ length: styles }, () => new GeoBuilder());
    const roof = new GeoBuilder(), shops = new GeoBuilder();
    const GF = 3.5; // ground floor (shopfronts on the main streets)
    const TINTS = [[1, 1, 1], [1, 0.975, 0.93], [0.97, 0.975, 0.99], [1, 0.955, 0.89], [0.96, 0.96, 0.95]];
    const add3 = (gb, x0, z0, x1, z1, h, tint, withShops) => {
      const W = x1 - x0, D = z1 - z0;
      const faces = [
        // [p0, p1] bottom edge, outward normal
        [{ x: x0, z: z1 }, { x: x1, z: z1 }, [0, 0, 1], W],
        [{ x: x1, z: z1 }, { x: x1, z: z0 }, [1, 0, 0], D],
        [{ x: x1, z: z0 }, { x: x0, z: z0 }, [0, 0, -1], W],
        [{ x: x0, z: z0 }, { x: x0, z: z1 }, [-1, 0, 0], D]
      ];
      for (const [a, c, n, len] of faces) {
        const u1 = Math.max(1, Math.round(len / 4)), v1 = Math.max(1, Math.round(h / 3.5));
        const yBase = withShops ? GF : 0, vBase = withShops ? GF / 3.5 : 0;
        const i0 = gb.v(a.x, yBase, a.z, 0, vBase, tint, ...n), i1 = gb.v(c.x, yBase, c.z, u1, vBase, tint, ...n);
        const i2 = gb.v(c.x, h, c.z, u1, v1, tint, ...n), i3 = gb.v(a.x, h, a.z, 0, v1, tint, ...n);
        gb.tri(i0, i1, i2); gb.tri(i0, i2, i3);
        if (withShops) { // one shop (or lobby) per 4 m bay
          for (let k = 0; k < u1; k++) {
            const t0 = k / u1, t1 = (k + 1) / u1, vi = Math.floor(vr() * SHOP_VARIANTS);
            const pa = { x: a.x + (c.x - a.x) * t0, z: a.z + (c.z - a.z) * t0 }, pb = { x: a.x + (c.x - a.x) * t1, z: a.z + (c.z - a.z) * t1 };
            const ua = vi / SHOP_VARIANTS + 0.002, ub = (vi + 1) / SHOP_VARIANTS - 0.002, wc = [1, 1, 1];
            const j0 = shops.v(pa.x, 0, pa.z, ua, 0, wc, ...n), j1 = shops.v(pb.x, 0, pb.z, ub, 0, wc, ...n);
            const j2 = shops.v(pb.x, GF, pb.z, ub, 1, wc, ...n), j3 = shops.v(pa.x, GF, pa.z, ua, 1, wc, ...n);
            shops.tri(j0, j1, j2); shops.tri(j0, j2, j3);
          }
        }
      }
      const r = roof;
      const rc = [0.75 * tint[0], 0.74 * tint[1], 0.72 * tint[2]];
      const ids = [r.v(x0, h, z0, x0 / 8, z0 / 8, rc), r.v(x1, h, z0, x1 / 8, z0 / 8, rc), r.v(x1, h, z1, x1 / 8, z1 / 8, rc), r.v(x0, h, z1, x0 / 8, z1 / 8, rc)];
      r.triUp(ids[0], ids[1], ids[2]); r.triUp(ids[0], ids[2], ids[3]);
      // vertical box on the roof (walls + top), world-space UVs
      const block = (cx, cz, sx, sz, y0, y1, col) => {
        for (const [qa, qb, n] of [[{ x: cx - sx, z: cz + sz }, { x: cx + sx, z: cz + sz }, [0, 0, 1]], [{ x: cx + sx, z: cz + sz }, { x: cx + sx, z: cz - sz }, [1, 0, 0]], [{ x: cx + sx, z: cz - sz }, { x: cx - sx, z: cz - sz }, [0, 0, -1]], [{ x: cx - sx, z: cz - sz }, { x: cx - sx, z: cz + sz }, [-1, 0, 0]]]) {
          const L = Math.hypot(qb.x - qa.x, qb.z - qa.z) / 8;
          const j0 = r.v(qa.x, y0, qa.z, 0, y0 / 8, col, ...n), j1 = r.v(qb.x, y0, qb.z, L, y0 / 8, col, ...n), j2 = r.v(qb.x, y1, qb.z, L, y1 / 8, col, ...n), j3 = r.v(qa.x, y1, qa.z, 0, y1 / 8, col, ...n);
          r.tri(j0, j1, j2); r.tri(j0, j2, j3);
        }
        const k = [r.v(cx - sx, y1, cz - sz, 0, 0, col), r.v(cx + sx, y1, cz - sz, 0.3, 0, col), r.v(cx + sx, y1, cz + sz, 0.3, 0.3, col), r.v(cx - sx, y1, cz + sz, 0, 0.3, col)];
        r.triUp(k[0], k[1], k[2]); r.triUp(k[0], k[2], k[3]);
      };
      // rooftop AC unit / parapet block (same random draws as always, so the city layout never changes)
      if (h > 10 && rng() > 0.4) {
        const cx = (x0 + x1) / 2 + (rng() - 0.5) * W * 0.3, cz = (z0 + z1) / 2 + (rng() - 0.5) * D * 0.3, s = 2 + rng() * 2;
        block(cx, cz, s, s, h, h + 2.5, rc);
      }
      if (hiQ) {
        // parapet wall round the roof edge (outer face, inner face, coping)
        const pc = [0.9 * tint[0], 0.89 * tint[1], 0.86 * tint[2]], ph = 0.9, th = 0.3;
        const ring = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
        for (let i = 0; i < 4; i++) {
          const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % 4];
          const dx = Math.sign(bx - ax), dz = Math.sign(bz - az), nx = dz, nz = -dx; // outward normal (ring runs clockwise seen from above)
          const L = Math.hypot(bx - ax, bz - az) / 8;
          const o0 = r.v(ax, h, az, 0, 0, pc, nx, 0, nz), o1 = r.v(bx, h, bz, L, 0, pc, nx, 0, nz), o2 = r.v(bx, h + ph, bz, L, 0.1, pc, nx, 0, nz), o3 = r.v(ax, h + ph, az, 0, 0.1, pc, nx, 0, nz);
          r.tri(o0, o2, o1); r.tri(o0, o3, o2);
          const iax = ax - nx * th + dx * th, iaz = az - nz * th + dz * th, ibx = bx - nx * th - dx * th, ibz = bz - nz * th - dz * th;
          const n0 = r.v(iax, h, iaz, 0, 0, pc, -nx, 0, -nz), n1 = r.v(ibx, h, ibz, L, 0, pc, -nx, 0, -nz), n2 = r.v(ibx, h + ph, ibz, L, 0.1, pc, -nx, 0, -nz), n3 = r.v(iax, h + ph, iaz, 0, 0.1, pc, -nx, 0, -nz);
          r.tri(n0, n1, n2); r.tri(n0, n2, n3);
          const cc = [pc[0] * 1.04, pc[1] * 1.04, pc[2] * 1.04];
          const t0 = r.v(ax, h + ph, az, 0, 0, cc), t1 = r.v(bx, h + ph, bz, L, 0, cc), t2 = r.v(ibx, h + ph, ibz, L, 0.04, cc), t3 = r.v(iax, h + ph, iaz, 0, 0.04, cc);
          r.triUp(t0, t1, t2); r.triUp(t0, t2, t3);
        }
        // a couple of split-AC condensers and a water tank
        const n = 1 + Math.floor(vr() * 3);
        for (let k = 0; k < n; k++) {
          const cx = x0 + 2 + vr() * (W - 4), cz = z0 + 2 + vr() * (D - 4);
          block(cx, cz, 0.6, 0.45, h, h + 0.9, [0.72, 0.73, 0.74]);
        }
        if (vr() < 0.6) { const cx = x0 + 2.5 + vr() * (W - 5), cz = z0 + 2.5 + vr() * (D - 5); block(cx, cz, 0.9, 0.9, h + 1.2, h + 2.8, [0.93, 0.93, 0.92]); block(cx, cz, 0.6, 0.6, h, h + 1.2, [0.45, 0.46, 0.47]); }
      }
    };
    const step = 6;
    let count = 0;
    for (let z = b.minZ + 8; z < b.maxZ - 20; z += step) {
      for (let x = b.minX + 8; x < b.maxX - 20; x += step) {
        if (rng() < 0.25) continue;
        const nearMain = Math.abs(z) < 60 || Math.abs(x) < 50;
        const south = z > 120;
        let W, D, h, style;
        if (south) { W = 14 + rng() * 6; D = 14 + rng() * 6; h = 7 + Math.floor(rng() * 2) * 3.5; style = rng() > 0.5 ? 0 : 1; }
        else if (nearMain) { W = 18 + rng() * 14; D = 18 + rng() * 14; h = 3.5 * (6 + Math.floor(rng() * 18)); style = Math.floor(rng() * styles); }
        else { W = 16 + rng() * 14; D = 16 + rng() * 14; h = 3.5 * (3 + Math.floor(rng() * 8)); style = Math.floor(rng() * 4); }
        const x0 = x, z0 = z, x1 = x + W, z1 = z + D;
        if (!this._areaFree(x0, z0, x1, z1, 3)) continue;
        this._occupy(x0 - 3, z0 - 3, x1 + 3, z1 + 3);
        const t = 0.85 + rng() * 0.15;
        let tint = [t, t, t];
        if (hiQ) { const k = TINTS[Math.floor(vr() * TINTS.length)]; tint = [t * k[0], t * k[1], t * k[2]]; }
        add3(builders[style], x0, z0, x1, z1, h, tint, hiQ && nearMain && !south);
        this.colliders.boxes.push({ x0, z0, x1, z1, kind: 'building' });
        count++;
      }
    }
    builders.forEach((gb, i) => {
      if (!gb.n) return;
      const fm = mat({ map: facadeTexture(i), vertexColors: true }, facadeSurface(i));
      const m = new THREE.Mesh(gb.build(), fm); m.castShadow = true; m.receiveShadow = true; m.name = 'buildings' + i;
      this.group.add(m);
    });
    if (shops.n) {
      const sm = new THREE.Mesh(shops.build(), mat({ map: shopTexture(), vertexColors: true }, shopSurface()));
      sm.receiveShadow = true; sm.name = 'shopfronts'; this.group.add(sm);
    }
    const rm = new THREE.Mesh(roof.build(), mat({ vertexColors: true, color: hiQ ? 0xffffff : 0xcfc6b6, ...(hiQ ? { map: roofTexture() } : {}) }, { roughness: 0.92 }));
    rm.castShadow = true; rm.receiveShadow = hiQ; this.group.add(rm);
    this.buildingCount = count;
  }

  _palms() {
    const net = this.net, rng = makeRng(77);
    const spots = [];
    for (const m of net.medians) {
      if (m.halfW < 0.9) continue;
      const n = Math.floor(m.halfLen * 2 / 12);
      for (let i = 0; i <= n; i++) spots.push(add(m.center, scale(m.dir, -m.halfLen + 3 + i * 12 * ((m.halfLen * 2 - 6) / Math.max(1, n * 12)))));
    }
    for (const isl of net.islands) {
      if (isl.r > 8) { for (let k = 0; k < 7; k++) spots.push(ringPoint(isl.c, isl.r * 0.6, k / 7 * TAU)); spots.push({ x: isl.c.x + 2, z: isl.c.z + 1 }); }
      else spots.push(isl.c);
    }
    // along pavements (outer edge), skipping near junctions
    for (const r of Object.values(net.roads)) {
      const n = Math.floor(r.length / 18);
      for (let i = 1; i < n; i++) {
        const s = i * 18;
        for (const side of [-1, 1]) {
          const p = add(add(r.A.p, scale(r.dir, s)), scale(rightOf(r.dir), side * (r.hw + net.SW - 0.6)));
          if (net.surfaceAt(p.x, p.z) !== SURF.SIDEWALK) continue;
          // keep clear of crossings
          if (r.crossingsList.some((c) => Math.hypot(c.center.x - p.x, c.center.z - p.z) < r.hw + 6)) continue;
          spots.push(p);
        }
      }
    }
    const N = spots.length;
    const hiQ = GFX.pbr;
    const trunkGeo = hiQ ? new THREE.CylinderGeometry(0.17, 0.3, 1, 12, 4) : new THREE.CylinderGeometry(0.18, 0.3, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const trunk = new THREE.InstancedMesh(trunkGeo, hiQ ? mat({ map: trunkTexture() }, { roughness: 0.95 }) : mat({ color: 0x8b6a45 }), N);
    // crown: drooping fronds merged (with leaflets and a core on medium/high quality)
    const crownGeo = hiQ ? this._frondGeometryHi() : this._frondGeometry();
    const crown = new THREE.InstancedMesh(crownGeo, hiQ
      ? mat({ map: frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide }, MS.leaf)
      : mat({ color: 0x3f7a2c, side: THREE.DoubleSide }, MS.leaf), N);
    if (hiQ) crown.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);
    const vr = makeRng(78), tint = new THREE.Color();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((p, i) => {
      const h = 6 + rng() * 4;
      m4.compose(new THREE.Vector3(p.x, 0, p.z), q.identity(), new THREE.Vector3(1, h, 1)); trunk.setMatrixAt(i, m4);
      e.set(0, rng() * TAU, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(p.x, h, p.z), q, new THREE.Vector3(1, 1, 1)); crown.setMatrixAt(i, m4);
      if (hiQ) { const k = 0.85 + vr() * 0.3; crown.setColorAt(i, tint.setRGB(k * (0.95 + vr() * 0.1), k, k * (0.9 + vr() * 0.15))); }
      if (net.surfaceAt(p.x, p.z) === SURF.SIDEWALK) this.colliders.circles.push({ x: p.x, z: p.z, r: 0.35, kind: 'palm' });
    });
    trunk.castShadow = true; crown.castShadow = true;
    trunk.name = 'palmTrunks'; crown.name = 'palmCrowns';
    this.group.add(trunk, crown);
  }
  // fronds as folded strips textured with leaflets (two tiers: drooping old fronds and rising young ones) + a core
  _frondGeometryHi() {
    const gb = new GeoBuilder(), rng = makeRng(79);
    const U = 0.75; // frond part of the atlas (u 0..0.75)
    const tiers = [{ n: 10, L: 3.9, lift: 0.35, droop: 1.9, y0: 0 }, { n: 6, L: 2.9, lift: 0.9, droop: 0.9, y0: 0.15 }];
    for (const T of tiers) {
      for (let k = 0; k < T.n; k++) {
        const a = (k / T.n) * TAU + (T.y0 ? 0.3 : 0) + (rng() - 0.5) * 0.25;
        const d = { x: Math.cos(a), z: Math.sin(a) }, r = { x: -d.z, z: d.x };
        const seg = 7, L = T.L * (0.9 + rng() * 0.2), droop = T.droop * (0.85 + rng() * 0.3);
        let prev = null;
        for (let s = 0; s <= seg; s++) {
          const t = s / seg, dist = t * L;
          const y = T.y0 + T.lift * Math.sin(t * Math.PI * 0.7) - droop * t * t;
          const w = 0.62 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95));
          const cx = d.x * dist, cz = d.z * dist;
          const fold = 0.09 * (1 - t);
          const ids = [
            gb.v(cx + r.x * w, y - fold, cz + r.z * w, 0, t),
            gb.v(cx, y, cz, U / 2, t),
            gb.v(cx - r.x * w, y - fold, cz - r.z * w, U, t)
          ];
          if (prev) { gb.tri(prev[0], prev[1], ids[1]); gb.tri(prev[0], ids[1], ids[0]); gb.tri(prev[1], prev[2], ids[2]); gb.tri(prev[1], ids[2], ids[1]); }
          prev = ids;
        }
      }
    }
    // core (where the fronds meet the trunk), using the solid strip of the atlas
    const ring = (rad, y) => { const out = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * TAU; out.push(gb.v(Math.cos(a) * rad, y, Math.sin(a) * rad, 0.8 + (i / 8) * 0.18, y + 0.5)); } return out; };
    const r0 = ring(0.2, -0.45), r1 = ring(0.34, -0.05), r2 = ring(0.16, 0.3);
    for (const [A, B] of [[r0, r1], [r1, r2]]) for (let i = 0; i < 8; i++) { gb.tri(A[i], A[i + 1], B[i + 1]); gb.tri(A[i], B[i + 1], B[i]); }
    const g = gb.build(); g.computeVertexNormals(); return g;
  }
  _frondGeometry() {
    const gb = new GeoBuilder();
    const n = 9;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const d = { x: Math.cos(a), z: Math.sin(a) }, r = { x: -d.z, z: d.x };
      const seg = 5, L = 3.6;
      let prevL = null, prevR = null;
      for (let s = 0; s <= seg; s++) {
        const t = s / seg, dist = t * L, y = 0.4 * Math.sin(t * Math.PI * 0.8) - 1.6 * t * t, w = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05));
        const cx = d.x * dist, cz = d.z * dist;
        const l = gb.v(cx + r.x * w, y, cz + r.z * w, 0, 0), rr = gb.v(cx - r.x * w, y, cz - r.z * w, 0, 0);
        if (prevL !== null) { gb.tri(prevL, prevR, rr); gb.tri(prevL, rr, l); }
        prevL = l; prevR = rr;
      }
    }
    const g = gb.build(); g.computeVertexNormals(); return g;
  }

  _streetLights() {
    const net = this.net;
    const spots = [];
    for (const r of Object.values(net.roads)) {
      const n = Math.floor(r.length / 36);
      for (let i = 1; i < n; i++) {
        const s = i * 36 + 9;
        if (r.median >= 4) { spots.push({ p: add(r.A.p, scale(r.dir, s)), dir: rightOf(r.dir), double: true }); continue; }
        const side = i % 2 ? 1 : -1;
        const p = add(add(r.A.p, scale(r.dir, s)), scale(rightOf(r.dir), side * (r.hw + 0.7)));
        if (net.surfaceAt(p.x, p.z) !== SURF.SIDEWALK) continue;
        spots.push({ p, dir: scale(rightOf(r.dir), -side), double: false });
      }
    }
    let poleGeo, armGeo, headGeo;
    if (GFX.pbr) { // tapered round pole, arm rising slightly, streamlined luminaire
      poleGeo = new THREE.CylinderGeometry(0.07, 0.14, 9, 12); poleGeo.translate(0, 4.5, 0);
      armGeo = new THREE.CylinderGeometry(0.04, 0.055, 2.3, 8); armGeo.rotateX(Math.PI / 2 - 0.14); armGeo.translate(0, 8.85, 1.1);
      headGeo = new THREE.SphereGeometry(1, 16, 8); headGeo.scale(0.2, 0.085, 0.44); headGeo.translate(0, 9.02, 2.25);
    } else {
      poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 9, 6); poleGeo.translate(0, 4.5, 0);
      armGeo = new THREE.BoxGeometry(0.1, 0.1, 2.2); armGeo.translate(0, 8.8, 1.1);
      headGeo = new THREE.BoxGeometry(0.35, 0.15, 0.7); headGeo.translate(0, 8.7, 2.1);
    }
    const poleMat = mat({ color: 0x9aa0a6 }, MS.galv);
    const count = spots.reduce((s, x) => s + (x.double ? 2 : 1), 0);
    const pole = new THREE.InstancedMesh(poleGeo, poleMat, spots.length);
    const arm = new THREE.InstancedMesh(armGeo, poleMat, count);
    const head = new THREE.InstancedMesh(headGeo, mat({ color: 0xeeeeee, emissive: 0x000000 }, MS.plastic), count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    let k = 0;
    spots.forEach((s, i) => {
      m4.compose(new THREE.Vector3(s.p.x, 0, s.p.z), q.identity(), one); pole.setMatrixAt(i, m4);
      const dirs = s.double ? [s.dir, scale(s.dir, -1)] : [s.dir];
      for (const d of dirs) {
        e.set(0, Math.atan2(d.x, d.z), 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(s.p.x, 0, s.p.z), q, one); arm.setMatrixAt(k, m4); head.setMatrixAt(k, m4); k++;
      }
      if (!s.double) this.colliders.circles.push({ x: s.p.x, z: s.p.z, r: 0.25, kind: 'pole' });
    });
    pole.castShadow = true;
    this.group.add(pole, arm, head);
    this.lampHeads = head;
  }

  _skyline() {
    // cheap distant towers so the horizon looks like a city (no collisions)
    const rng = makeRng(99);
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const N = 70;
    const mesh = new THREE.InstancedMesh(geo, GFX.pbr ? mat({ map: skylineTexture() }, { roughness: 0.6, metalness: 0.2 }) : mat({ color: 0xbfc4c8 }), N);
    if (GFX.pbr) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    const tints = [0xffffff, 0xf3ead8, 0xdfe8ee, 0xe9e2d6, 0xc9d9e4], tc = new THREE.Color(), vr = makeRng(98);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const a = rng() * TAU, r = 650 + rng() * 350;
      const w = 20 + rng() * 30, h = 30 + rng() * 140;
      m4.compose(new THREE.Vector3(80 + Math.cos(a) * r, 0, Math.sin(a) * r), q, new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m4);
      if (GFX.pbr) mesh.setColorAt(i, tc.setHex(tints[Math.floor(vr() * tints.length)]));
    }
    this.group.add(mesh);
  }
}
