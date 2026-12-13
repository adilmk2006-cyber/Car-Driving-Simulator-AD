// Ground, sky, lighting, buildings, palms, street lights, mosque, car park.
// Static collision shapes are collected in `colliders` for the physics.
import * as THREE from 'three';
import { makeRng, add, scale, rightOf, leftOf, ringPoint, TAU } from '../core/math2d.js';
import { sandTexture, facadeTexture, paverTexture } from './textures.js';
import { SURF } from './roadNetwork.js';
import { GeoBuilder, Y } from './roadMeshes.js';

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
    const hemi = new THREE.HemisphereLight(0xdfeaf5, 0xb59a72, 1.15);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
    sun.position.set(-120, 220, 90);
    sun.target.position.set(0, 0, 0);
    this.scene.add(sun, sun.target);
    this.sun = sun; this.hemi = hemi;
    if (this.quality !== 'low') {
      sun.castShadow = true;
      const s = this.quality === 'high' ? 2048 : 1024;
      sun.shadow.mapSize.set(s, s);
      const d = 70;
      Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 10, far: 500 });
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.fog = new THREE.Fog(0xd9d2c3, 160, 900);
  }
  // keep the shadow camera centred on the player
  followSun(p) {
    const off = new THREE.Vector3(-120, 220, 90).normalize().multiplyScalar(260);
    this.sun.position.set(p.x + off.x, off.y, p.z + off.z);
    this.sun.target.position.set(p.x, 0, p.z);
    this.sun.target.updateMatrixWorld();
  }

  _sky() {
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

  _ground() {
    const tex = sandTexture().clone(); tex.needsUpdate = true; tex.repeat.set(160, 160);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ map: tex }));
    g.rotation.x = -Math.PI / 2; g.position.y = Y.ground; g.receiveShadow = true; g.name = 'ground';
    this.group.add(g);
    // paved plazas inside the city area (between the outer perimeter roads)
    const b = this.net.bounds;
    const pav = paverTexture().clone(); pav.needsUpdate = true; pav.repeat.set((b.maxX - b.minX) / 4, (b.maxZ - b.minZ) / 4);
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), new THREE.MeshLambertMaterial({ map: pav, color: 0xd8cfbf }));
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
    const white = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
    const g = new THREE.Group(); g.name = 'mosque';
    const base = new THREE.Mesh(new THREE.BoxGeometry(34, 9, 34), white); base.position.set(cx, 4.5, cz); g.add(base);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 4, 24), white); drum.position.set(cx, 11, cz); g.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.5, 24, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe8e2d5 })); dome.position.set(cx, 13, cz); g.add(dome);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3, 8), new THREE.MeshLambertMaterial({ color: 0xc9a227 })); fin.position.set(cx, 23, cz); g.add(fin);
    for (const [dx, dz] of [[-15, -15], [15, -15]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 34, 12), white); m.position.set(cx + dx, 17, cz + dz); g.add(m);
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 1, 12), white); bal.position.set(cx + dx, 27, cz + dz); g.add(bal);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4, 12), new THREE.MeshLambertMaterial({ color: 0xe8e2d5 })); top.position.set(cx + dx, 36, cz + dz); g.add(top);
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
    const wall = new THREE.MeshLambertMaterial({ color: 0xe9dcc0 }), trim = new THREE.MeshLambertMaterial({ color: 0x2f6db3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, 8, D), wall); body.position.set(cx, 4, cz); g.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(14, 8, 16), wall); wing.position.set(cx - W / 2 + 7, 4, cz - D / 2 - 8); g.add(wing);
    for (const y of [3.2, 6.6]) { const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.5, D + 0.2), trim); band.position.set(cx, y, cz); g.add(band); }
    // sign board facing the road (south)
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const ctx = c.getContext('2d');
    ctx.fillStyle = '#0a6e3f'; ctx.fillRect(0, 0, 512, 128); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Arial, Tahoma, sans-serif'; ctx.fillText('مدرسة الواحة', 256, 40); ctx.font = 'bold 34px Arial, sans-serif'; ctx.fillText('AL WAHA SCHOOL', 256, 94);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshLambertMaterial({ map: tex })); board.position.set(cx, 9.4, cz + D / 2 + 0.05); g.add(board);
    // low boundary wall with a gate towards the road
    const fence = new THREE.MeshLambertMaterial({ color: 0xd8cdb5 });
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
    const lot = new THREE.Mesh(gb.build(), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x555555 }));
    lot.receiveShadow = true; this.group.add(lot);
    // bay lines
    const lines = new GeoBuilder();
    for (let x = x0 + 2; x <= x1 - 2; x += 2.6) {
      for (const [za, zb] of [[z0 + 1, z0 + 6], [z1 - 6, z1 - 1]]) lines.ribbon([{ x, z: za }, { x, z: zb }], 0.07, 0.07, 0.07, 0, [0.95, 0.95, 0.95]);
    }
    this.group.add(new THREE.Mesh(lines.build(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 })));
    this.carParkBays = [];
    for (let x = x0 + 3.3; x <= x1 - 3; x += 2.6) { this.carParkBays.push({ x, z: z0 + 3.5, yaw: Math.PI }); this.carParkBays.push({ x, z: z1 - 3.5, yaw: 0 }); }
    this.carPark = { x0, z0, x1, z1 };
    // driveway with a dropped kerb from Al Marsa Street into the car park
    const road = this.net.roads.marsa;
    if (road) {
      const dz0 = K.z + road.hw - 0.2, dz1 = z0 + 0.6, dx = (x0 + x1) / 2;
      const dw = new GeoBuilder();
      dw.rect({ x: dx, z: (dz0 + dz1) / 2 }, { x: 0, z: 1 }, (dz1 - dz0) / 2, 3.6, 0.165, 1 / 7, [0.8, 0.8, 0.8]);
      const dm = new THREE.Mesh(dw.build(), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x5a5a5a }));
      dm.receiveShadow = true; this.group.add(dm);
      this.driveways.push({ x0: dx - 3.6, z0: dz0, x1: dx + 3.6, z1: dz1 });
      this.net.raster.fillOrientedRect({ x: dx, z: (dz0 + dz1) / 2 }, { x: 0, z: 1 }, (dz1 - dz0) / 2, 3.6, SURF.ROAD);
    }
  }

  _buildings() {
    const net = this.net, b = net.bounds, rng = this.rng;
    const styles = 5;
    const builders = Array.from({ length: styles }, () => new GeoBuilder());
    const roof = new GeoBuilder();
    const add3 = (gb, x0, z0, x1, z1, h, tint) => {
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
        const i0 = gb.v(a.x, 0, a.z, 0, 0, tint, ...n), i1 = gb.v(c.x, 0, c.z, u1, 0, tint, ...n);
        const i2 = gb.v(c.x, h, c.z, u1, v1, tint, ...n), i3 = gb.v(a.x, h, a.z, 0, v1, tint, ...n);
        gb.tri(i0, i1, i2); gb.tri(i0, i2, i3);
      }
      const r = roof;
      const rc = [0.75 * tint[0], 0.74 * tint[1], 0.72 * tint[2]];
      const ids = [r.v(x0, h, z0, 0, 0, rc), r.v(x1, h, z0, 0, 0, rc), r.v(x1, h, z1, 0, 0, rc), r.v(x0, h, z1, 0, 0, rc)];
      r.triUp(ids[0], ids[1], ids[2]); r.triUp(ids[0], ids[2], ids[3]);
      // rooftop AC unit / parapet block
      if (h > 10 && rng() > 0.4) {
        const cx = (x0 + x1) / 2 + (rng() - 0.5) * W * 0.3, cz = (z0 + z1) / 2 + (rng() - 0.5) * D * 0.3, s = 2 + rng() * 2;
        for (const [qa, qb, n] of [[{ x: cx - s, z: cz + s }, { x: cx + s, z: cz + s }, [0, 0, 1]], [{ x: cx + s, z: cz + s }, { x: cx + s, z: cz - s }, [1, 0, 0]], [{ x: cx + s, z: cz - s }, { x: cx - s, z: cz - s }, [0, 0, -1]], [{ x: cx - s, z: cz - s }, { x: cx - s, z: cz + s }, [-1, 0, 0]]]) {
          const j0 = r.v(qa.x, h, qa.z, 0, 0, rc, ...n), j1 = r.v(qb.x, h, qb.z, 0, 0, rc, ...n), j2 = r.v(qb.x, h + 2.5, qb.z, 0, 0, rc, ...n), j3 = r.v(qa.x, h + 2.5, qa.z, 0, 0, rc, ...n);
          r.tri(j0, j1, j2); r.tri(j0, j2, j3);
        }
        const k = [r.v(cx - s, h + 2.5, cz - s, 0, 0, rc), r.v(cx + s, h + 2.5, cz - s, 0, 0, rc), r.v(cx + s, h + 2.5, cz + s, 0, 0, rc), r.v(cx - s, h + 2.5, cz + s, 0, 0, rc)];
        r.triUp(k[0], k[1], k[2]); r.triUp(k[0], k[2], k[3]);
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
        add3(builders[style], x0, z0, x1, z1, h, [t, t, t]);
        this.colliders.boxes.push({ x0, z0, x1, z1, kind: 'building' });
        count++;
      }
    }
    builders.forEach((gb, i) => {
      if (!gb.n) return;
      const mat = new THREE.MeshLambertMaterial({ map: facadeTexture(i), vertexColors: true });
      const m = new THREE.Mesh(gb.build(), mat); m.castShadow = true; m.receiveShadow = true; m.name = 'buildings' + i;
      this.group.add(m);
    });
    const rm = new THREE.Mesh(roof.build(), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xcfc6b6 }));
    rm.castShadow = true; this.group.add(rm);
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
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const trunk = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x8b6a45 }), N);
    // crown: 9 drooping fronds merged
    const crownGeo = this._frondGeometry();
    const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0x3f7a2c, side: THREE.DoubleSide }), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    spots.forEach((p, i) => {
      const h = 6 + rng() * 4;
      m4.compose(new THREE.Vector3(p.x, 0, p.z), q.identity(), new THREE.Vector3(1, h, 1)); trunk.setMatrixAt(i, m4);
      e.set(0, rng() * TAU, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(p.x, h, p.z), q, new THREE.Vector3(1, 1, 1)); crown.setMatrixAt(i, m4);
      if (net.surfaceAt(p.x, p.z) === SURF.SIDEWALK) this.colliders.circles.push({ x: p.x, z: p.z, r: 0.35, kind: 'palm' });
    });
    trunk.castShadow = true; crown.castShadow = true;
    trunk.name = 'palmTrunks'; crown.name = 'palmCrowns';
    this.group.add(trunk, crown);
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
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 9, 6); poleGeo.translate(0, 4.5, 0);
    const armGeo = new THREE.BoxGeometry(0.1, 0.1, 2.2); armGeo.translate(0, 8.8, 1.1);
    const headGeo = new THREE.BoxGeometry(0.35, 0.15, 0.7); headGeo.translate(0, 8.7, 2.1);
    const mat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6 });
    const count = spots.reduce((s, x) => s + (x.double ? 2 : 1), 0);
    const pole = new THREE.InstancedMesh(poleGeo, mat, spots.length);
    const arm = new THREE.InstancedMesh(armGeo, mat, count);
    const head = new THREE.InstancedMesh(headGeo, new THREE.MeshLambertMaterial({ color: 0xeeeeee, emissive: 0x000000 }), count);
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
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xbfc4c8 }), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const a = rng() * TAU, r = 650 + rng() * 350;
      const w = 20 + rng() * 30, h = 30 + rng() * 140;
      m4.compose(new THREE.Vector3(80 + Math.cos(a) * r, 0, Math.sin(a) * r), q, new THREE.Vector3(w, h, w));
      mesh.setMatrixAt(i, m4);
    }
    this.group.add(mesh);
  }
}
