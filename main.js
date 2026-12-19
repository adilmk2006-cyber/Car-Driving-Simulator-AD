// Abu Dhabi Driving School Simulator: entry point and game loop.
import * as THREE from 'three';
import { MAP } from './world/mapData.js';
import { RoadNetwork, SURF } from './world/roadNetwork.js';
import { buildRoadMeshes } from './world/roadMeshes.js';
import { buildSigns } from './world/signs.js';
import { SignalSystem } from './world/signals.js';
import { Scenery } from './world/scenery.js';
import { PlayerCar } from './vehicles/playerCar.js';
import { CameraRig } from './core/cameraRig.js';
import { Input } from './core/input.js';
import { loadSettings, saveSettings, recordDrive } from './core/settings.js';
import { Recorder } from './core/recorder.js';
import { obb, aabbAsObb, obbOverlap, obbCircle } from './core/collisions.js';
import { Sfx } from './core/audio.js';
import { dirToHeading, clamp } from './core/math2d.js';
import { TrafficManager } from './ai-traffic/trafficManager.js';
import { Pedestrians } from './ai-traffic/pedestrians.js';
import { RulesDb } from './rules/rulesDb.js';
import { RulesEngine } from './rules/rulesEngine.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { Toasts } from './ui/toasts.js';
import { Menus } from './ui/menus.js';
import { ReplayViewer } from './ui/replay.js';
import { buildMapImage } from './ui/mapRender.js';
import { fmtTime } from './ui/report.js';
import { GFX, setGfxQuality } from './core/gfx.js';
import { MirrorInsets } from './ui/mirrorInsets.js';

const loadingMsg = document.getElementById('loading-msg');
const setMsg = (t) => { loadingMsg.textContent = t; };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

window.addEventListener('error', (e) => { setMsg('Error: ' + (e.message || e)); console.error(e); });

const BASE_TRAFFIC = 26, BASE_PEDS = 44;

async function boot() {
  const settings = loadSettings();
  setMsg('Loading road rules (rules/uae_rules.json)…');
  const db = await RulesDb.load();
  await nextFrame();

  // ---------------------------------------------------------------- renderer & scene
  const canvas = document.getElementById('gl');
  setGfxQuality(settings.quality); // materials and lighting are chosen once, when the page loads
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low', powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (GFX.pbr) {
    // filmic tone mapping: bright sky and sunlit concrete without washed-out colours
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
  }
  renderer.shadowMap.enabled = settings.shadows && settings.quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const applyPixelRatio = () => renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.quality === 'high' ? 2 : settings.quality === 'medium' ? 1.5 : 1));
  applyPixelRatio();
  const scene = new THREE.Scene();

  setMsg('Building the road network…'); await nextFrame();
  const net = new RoadNetwork(MAP);
  scene.add(buildRoadMeshes(net, settings.quality));
  setMsg('Placing signs and traffic lights…'); await nextFrame();
  const signsGroup = buildSigns(net);
  scene.add(signsGroup);
  const signals = new SignalSystem(net, scene);
  setMsg('Building the city…'); await nextFrame();
  const scenery = new Scenery(net, scene, settings.quality);
  scenery.makeEnvironment(renderer);

  setMsg('Preparing your car…'); await nextFrame();
  const player = new PlayerCar(scene, settings);
  const spawn = net.spawnPose(MAP.spawn);
  player.reset(spawn);
  const rig = new CameraRig(renderer, player, settings);
  const mirrorInsets = new MirrorInsets(player);
  const input = new Input(canvas);
  const sfx = new Sfx();

  setMsg('Adding traffic and pedestrians…'); await nextFrame();
  const traffic = new TrafficManager(net, scene, signals, { count: Math.round(BASE_TRAFFIC * settings.trafficDensity), emergency: false });
  const peds = new Pedestrians(net, scene, signals, { count: Math.round(BASE_PEDS * settings.pedestrianDensity) });
  const playerProxy = { isPlayer: true, x: 0, z: 0, yaw: 0, v: 0, dir: { x: 0, z: -1 }, halfLen: player.phys.length / 2, halfW: player.phys.width / 2, path: null };
  traffic.player = playerProxy; traffic.pedestrians = peds;
  peds.vehicles = () => (state.mode === 'driving' ? [...traffic.vehicles, playerProxy] : traffic.vehicles);
  peds.player = playerProxy;

  const recorder = new Recorder({ player, traffic, peds, signals });
  const engine = new RulesEngine({ net, db, player, traffic, peds, signals, settings, recorder, scenery });
  engine.signPlan = signsGroup.userData.plan; // "sign ahead" learning aid on the HUD

  // ---------------------------------------------------------------- UI
  const overlay = document.getElementById('overlay');
  const hud = new Hud();
  const mapImg = buildMapImage(net, scenery);
  const minimap = new Minimap(document.getElementById('hud-minimap'), net, mapImg, signals);
  const toasts = new Toasts(document.getElementById('toasts'), db, settings);
  const replay = new ReplayViewer(overlay, net, mapImg);
  // the in-car navigation screen shows the mini-map
  const navTex = new THREE.CanvasTexture(document.getElementById('hud-minimap'));
  navTex.colorSpace = THREE.SRGBColorSpace;
  player.cockpit.setNavTexture(navTex);

  const state = { mode: 'menu', paused: false, now: 0, t0: 0, lastBlink: false, attractT: 0 };

  const menus = new Menus(overlay, db, settings, {
    onStartFree: (cl) => startDrive(cl),
    onResume: () => resume(),
    onEndDrive: () => endDrive(),
    onQuit: () => { state.mode = 'menu'; state.paused = false; hud.show(false); toasts.clear(); menus.main(); },
    onDriveAgain: () => menus.checklist(),
    onBack: () => { if (state.mode === 'driving' && state.paused) { menus.hide(); resume(); } else menus.main(); },
    onReplay: (v, back) => openReplay(v.replay, `Replay: ${v.rule.title}`, v.what, back),
    onSettingsChanged: (k) => applySettings(k)
  });

  function applySettings(k) {
    saveSettings(settings);
    if (k === 'quality' || k === 'shadows' || k === '*') {
      const want = settings.shadows && settings.quality !== 'low';
      if (renderer.shadowMap.enabled !== want) {
        renderer.shadowMap.enabled = want;
        scenery.sun.castShadow = want;
        scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); });
      }
      applyPixelRatio(); resize();
    }
    if (k === 'fov' || k === '*') rig.setMode(rig.mode);
    document.getElementById('hud-minimap-wrap').style.display = settings.minimap ? '' : 'none';
    document.documentElement.className = 'ts-' + (settings.textSize || 'large');
    hud.showSigns = settings.signFeed !== false;
    hud.showSignal = settings.signalRepeater !== false;
  }
  applySettings('init');

  // Mistakes: a message card, or (setting "Stop and explain my mistakes") a pause with a big explanation card.
  // Violations that arrive together (e.g. no indicator + no mirror check) are explained on one card.
  const explainQueue = [];
  const wantsExplain = (v) => settings.explainMistakes === 'all' || (settings.explainMistakes !== 'off' && (v.severity === 'severe' || v.severity === 'major'));
  engine.onViolation((v) => {
    sfx.chime(v.severity === 'severe' ? 'severe' : 'bad');
    if (wantsExplain(v) || (explainQueue.length && state.now - explainQueue[0].t < 1.5)) explainQueue.push(v);
    else toasts.show(v);
  });
  function flushExplain() {
    if (!explainQueue.length || state.mode !== 'driving' || state.paused || replay.isOpen) return;
    if (state.now - explainQueue[explainQueue.length - 1].t < 0.6) return; // let related reports arrive first
    const list = explainQueue.splice(0, explainQueue.length);
    state.paused = true; input.enabled = false; sfx.horn(false);
    menus.explain(list, { onContinue: () => resume(), onReplay: (v, back) => openReplay(v.replay, `Replay: ${v.rule.title}`, v.what, back) });
  }
  engine.onGood((text) => { toasts.good(text); sfx.chime('good'); });
  engine.onInfo((text) => toasts.info(text));
  toasts.onReplay = (v) => openReplay(v.replay, `Replay: ${v.rule.title}`, v.what, null);
  toasts.onLearn = (v) => { if (state.mode === 'driving' && !state.paused) { pause(); menus.learnRule(v); } };

  function openReplay(rep, title, note, back) {
    if (!rep || !rep.frames || rep.frames.length < 3) return;
    const wasDriving = state.mode === 'driving' && !state.paused;
    if (wasDriving) state.paused = true;
    input.enabled = false;
    replay.open(rep, {
      title, note, onClose: () => {
        if (back) back();
        else if (wasDriving) resume();
      }
    });
  }

  // ---------------------------------------------------------------- drive lifecycle
  function startDrive(checklist) {
    sfx.init();
    if (menus.isOpen) menus.hide();
    traffic.target = Math.round(BASE_TRAFFIC * settings.trafficDensity);
    peds.count = Math.round(BASE_PEDS * settings.pedestrianDensity);
    player.reset(spawn);
    player.phys.autoHold = true;
    player.checks = { leftMirror: -99, rightMirror: -99, rearMirror: -99, leftShoulder: -99, rightShoulder: -99 };
    // clear the area around the start position
    traffic.vehicles = traffic.vehicles.filter((v) => Math.hypot(v.x - spawn.x, v.z - spawn.z) > 45);
    engine.reset(state.now);
    engine.setChecklist(checklist);
    recorder.reset();
    toasts.clear(); explainQueue.length = 0; colCooldown.clear();
    traffic.vehicles = traffic.vehicles.filter((v) => !v.emergency);
    traffic.nextEmergencyAt = traffic.time + 70 + Math.random() * 40; // first ambulance after about 70-110 s
    state.t0 = state.now; state.mode = 'driving'; state.paused = false;
    rig.setMode('cockpit');
    hud.show(true); hud.setMode('FREE DRIVE');
    input.enabled = true;
    canvas.focus();
  }
  function pause() {
    if (state.mode !== 'driving' || state.paused) return;
    state.paused = true; input.enabled = false; sfx.horn(false);
    menus.stack = []; menus.current = null;
    menus.pause(engine.violations, state.t0);
  }
  function resume() {
    state.paused = false; input.enabled = true;
    if (menus.isOpen) menus.hide();
  }
  function endDrive() {
    const sum = engine.summary();
    recordDrive(sum, 'free');
    state.mode = 'menu'; state.paused = false; hud.show(false); toasts.clear(); sfx.horn(false);
    menus.report(sum, { duration: fmtTime(state.now - state.t0), t0: state.t0, modeLabel: 'Free Drive' });
  }
  function recover() {
    if (state.mode !== 'driving' || state.paused) return;
    const L = net.localize(player.x, player.z, player.yaw, null);
    let best = null;
    for (const lane of net.lanes) {
      const pr = lane.poly.project(player.x, player.z);
      if (!best || pr.d2 < best.d2) best = { lane, s: clamp(pr.s, 5, lane.poly.length - 5), d2: pr.d2 };
    }
    void L;
    if (!best) return;
    const p = best.lane.poly.pointAt(best.s);
    player.reset({ x: p.x, z: p.z, yaw: dirToHeading(best.lane.dir) });
  }

  // ---------------------------------------------------------------- input actions
  input.on('indicatorLeft', () => { if (state.mode === 'driving' && !state.paused) player.setIndicator('left', state.now); });
  input.on('indicatorRight', () => { if (state.mode === 'driving' && !state.paused) player.setIndicator('right', state.now); });
  input.on('hazard', () => { if (state.mode === 'driving' && !state.paused) player.toggleHazard(state.now); });
  input.on('camera', () => { if (state.mode === 'driving' && !state.paused) rig.cycle(); });
  input.on('headlights', () => { player.headlights = !player.headlights; });
  input.on('recover', () => recover());
  input.on('gamepad', (id) => toasts.good(`Gamepad connected: ${id.slice(0, 40)}`));
  input.on('replay', () => {
    if (state.mode !== 'driving' || state.paused || replay.isOpen) return;
    const last = engine.violations[engine.violations.length - 1];
    const correct = last && state.now - last.t < 10 ? last.correct : null;
    openReplay(recorder.capture(state.now, correct), 'Replay: last 10 seconds', correct && last ? `Includes: ${last.rule.title}` : 'Your last 10 seconds of driving, seen from above.', null);
  });
  input.on('help', () => { if (state.mode === 'driving' && !state.paused) { pause(); menus.help(); } });
  input.on('pause', () => {
    if (replay.isOpen) return;
    if (state.mode === 'driving') {
      if (!state.paused) pause();
      else if (menus.isOpen) menus.back();
    } else if (menus.isOpen && menus.stack.length) menus.back();
  });

  // ---------------------------------------------------------------- resize
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------------------------------------------------------------- collisions
  const colCooldown = new Map();
  function collide(dt) {
    const ph = player.phys;
    const A = obb(ph.x, ph.z, ph.yaw, ph.length / 2, ph.width / 2);
    const push = (m, factor = 1) => { ph.x += m.x * m.depth * factor; ph.z += m.z * m.depth * factor; A.x = ph.x; A.z = ph.z; };
    const impact = (m) => { // speed component into the obstacle
      const vx = -Math.sin(ph.yaw) * ph.v, vz = -Math.cos(ph.yaw) * ph.v;
      return -(vx * m.x + vz * m.z);
    };
    const hit = (m, kind, info, minImpact) => {
      const imp = impact(m);
      push(m);
      if (imp > 0.05) ph.v *= imp > 3 ? -0.15 : 0.2;
      const key = kind + ':' + (info.id ?? info.what);
      if (imp > minImpact && (colCooldown.get(key) || 0) < state.now) { colCooldown.set(key, state.now + 8); engine.reportCollision(kind, info); }
    };
    // AI vehicles
    for (const v of traffic.vehicles) {
      if (Math.abs(v.x - ph.x) > 15 || Math.abs(v.z - ph.z) > 15) continue;
      const B = obb(v.x, v.z, v.yaw, v.halfLen, v.halfW);
      const m = obbOverlap(A, B);
      if (m) {
        // who drove into whom? closing speeds along the contact normal (m points from the other car to us)
        const pApp = -((-Math.sin(ph.yaw) * ph.v) * m.x + (-Math.cos(ph.yaw) * ph.v) * m.z);
        const aApp = v.dir.x * v.v * m.x + v.dir.z * v.v * m.z;
        push(m); ph.v *= 0.3;
        if (pApp > 0.8 || aApp > 0.8) {
          traffic.onCollision(v);
          if ((colCooldown.get('v' + v.id) || 0) < state.now) {
            colCooldown.set('v' + v.id, state.now + 10);
            if (pApp >= 0.3 && pApp >= aApp * 0.5) engine.reportCollision('vehicle', { id: v.id });
            else engine.info('Another vehicle ran into you: not counted against you. In real life: stop safely, hazard lights on, check for injuries (999 police / 998 ambulance), and report minor crashes through the Abu Dhabi Police / MOI UAE app.');
          }
        }
      }
    }
    // pedestrians
    for (const p of peds.list) {
      if (p.hit || Math.abs(p.x - ph.x) > 6 || Math.abs(p.z - ph.z) > 6) continue;
      const m = obbCircle(A, p, 0.32);
      if (m) {
        if (Math.abs(ph.v) > 0.6) { p.hit = true; p.hitT = 0; ph.v *= 0.6; engine.reportCollision('pedestrian', { id: p.id }); }
        else { push(m); ph.v = 0; }
      }
    }
    // buildings and street furniture
    for (const b of scenery.colliders.boxes) {
      if (ph.x < b.x0 - 4 || ph.x > b.x1 + 4 || ph.z < b.z0 - 4 || ph.z > b.z1 + 4) continue;
      const m = obbOverlap(A, aabbAsObb(b));
      if (m) hit(m, 'object', { what: 'a building wall', id: 'b' }, 1.0);
    }
    for (const c of scenery.colliders.circles) {
      if (Math.abs(c.x - ph.x) > 4 || Math.abs(c.z - ph.z) > 4) continue;
      const m = obbCircle(A, c, c.r);
      if (m) hit(m, 'object', { what: c.kind === 'palm' ? 'a palm tree' : 'a lamp post', id: c.kind }, 1.0);
    }
    void dt;
    player._sync();
  }

  // ---------------------------------------------------------------- loop
  let last = performance.now(), frameN = 0;
  const attractCam = new THREE.PerspectiveCamera(55, 1, 0.5, 2200);
  const PHYS_DT = 1 / 120;

  function stepDriving(dt) {
    const now = state.now;
    let inp = input.poll(dt);
    if (window.__autopilot) inp = { ...inp, ...window.__autopilot(dt) }; // test hook (automated tests only)
    player.updateHead(dt, inp, now, rig.mode);
    // Physics runs in fixed sub-steps of at most 1/120 s whatever the frame rate. Grip, kerb and sand drag,
    // speed humps and collisions are all evaluated inside each sub-step, so a crash or a kerb strike behaves
    // the same at 20 fps as at 144 fps.
    const ph = player.phys, wb = ph.wheelbase || 2.7;
    const hy = (x, z) => { const h = net.humpAt(x, z); if (!h) return 0; const L2 = h.hump.len / 2; return h.hump.height * clamp((L2 - Math.abs(h.a)) / (L2 * 0.55), 0, 1); };
    const n = Math.max(1, Math.ceil(dt / PHYS_DT)), h = dt / n;
    let yF = 0, yR = 0;
    for (let i = 0; i < n; i++) {
      const sf = net.surfaceAt(ph.x, ph.z);
      const offroad = sf === SURF.NONE && !scenery.isPaved(ph.x, ph.z);
      const kerb = sf === SURF.SIDEWALK || sf === SURF.ISLAND;
      player.update(h, inp, { mu: offroad ? 0.6 : 0.95, autoHoldEnabled: settings.autoHold }, now);
      // kerbs / sand slow the car
      if (offroad || kerb) ph.v *= Math.exp(-(kerb ? 0.9 : 0.5) * h);
      // speed humps: a fast crossing scrubs speed
      const fx = -Math.sin(ph.yaw), fz = -Math.cos(ph.yaw);
      yF = hy(ph.x + fx * wb / 2, ph.z + fz * wb / 2); yR = hy(ph.x - fx * wb / 2, ph.z - fz * wb / 2);
      if ((yF > 0 || yR > 0) && Math.abs(ph.v) > 7) ph.v *= Math.exp(-0.6 * h);
      collide(h);
    }
    // speed humps lift the axles: body heave and pitch (exaggerated with speed so a fast crossing is felt)
    const kb = 1 + Math.min(2.5, Math.abs(ph.v) * 3.6 / 20);
    player.bump = { heave: (yF + yR) / 2 * kb, pitch: Math.atan2(yF - yR, wb) * kb };
    player._sync();
    playerProxy.x = player.x; playerProxy.z = player.z; playerProxy.yaw = player.yaw; playerProxy.v = player.phys.v;
    playerProxy.dir = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
    // where the player is on the network, so AI give-way decisions account for the player too
    const loc = engine.loc;
    playerProxy.path = loc && loc.align > 0.3 ? loc.path : null; playerProxy.s = loc ? loc.s : 0;
    if (inp.horn !== state.horn) { state.horn = inp.horn; sfx.horn(inp.horn); }
    sfx.engine(Math.abs(player.phys.v), inp.throttle, true);
    const em = traffic.emergencyNear(player.x, player.z);
    sfx.siren(em ? Math.max(0, 1 - em.d / 170) : 0);
    if ((player.indicator !== 'off' || player.hazard) && player.blink !== state.lastBlink) sfx.tick(player.blink);
    state.lastBlink = player.blink;
    return inp;
  }

  // advance the simulation (no rendering)
  function simulate(dt) {
    const driving = state.mode === 'driving' && !state.paused;
    if (driving || state.mode === 'menu') {
      state.now += dt;
      let inp = null;
      if (driving) inp = stepDriving(dt);
      signals.update(dt);
      signsGroup.userData.update(dt);
      scenery.update(dt);
      traffic.emergencyEnabled = driving && settings.emergencyVehicles !== false;
      traffic.update(dt, state.now);
      peds.update(dt);
      if (driving) {
        engine.update(dt, state.now, inp);
        recorder.update(dt, state.now);
        const cl = { speed: Math.round(player.speedKmh), over: Math.round(player.speedKmh) > engine.limit, gear: player.phys.gear, indicator: player.indicator, hazard: player.hazard, blink: player.blink, limit: engine.limit, autoHold: player.phys.autoHold, handbrake: player.handbrake, seatbelt: !engine.checklist || engine.checklist.seatbelt, headlights: player.headlights, odo: Math.round(engine.distance / 100) * 100 };
        const key = JSON.stringify(cl);
        if (key !== state.clusterKey && rig.mode === 'cockpit') { state.clusterKey = key; player.cockpit.drawCluster(cl); }
      }
    } else { sfx.engine(0, 0, false); sfx.siren(0); }
    if (state.paused || state.mode !== 'driving') sfx.siren(0);
  }

  // Advance the game by one displayed frame. On a slow computer (under 30 fps) the frame is simulated in
  // several steps of at most 1/30 s, so the game keeps real time down to 10 fps instead of slowing down.
  function advance(frameDt) {
    let rem = frameDt;
    while (rem > 1e-6) { const h = Math.min(1 / 30, rem); simulate(h); rem -= h; }
  }
  function frame(ts) {
    const dt = Math.min(0.1, Math.max(0.0001, (ts - last) / 1000));
    last = ts; frameN++;
    advance(dt);
    // camera & render
    let cam;
    if (state.mode === 'driving') {
      rig.update(dt);
      cam = rig.camera;
      scenery.followSun(player);
      player.renderMirrors(renderer, scene, settings.mirrors && rig.mode === 'cockpit' && !state.paused);
      hud.setCamMode(rig.mode);
      hud.update(player, engine, state.now);
      if (frameN % 2 === 0) { minimap.draw(player, traffic, peds); if (rig.mode === 'cockpit') navTex.needsUpdate = true; }
      toasts.update(state.paused ? 0 : dt);
      flushExplain();
    } else {
      // attract mode: slow orbit over the roundabout and the signalised junction
      state.attractT += dt * 0.05;
      const cx = 125, cz = 0, r = 230;
      attractCam.position.set(cx + Math.cos(state.attractT) * r, 95, cz + Math.sin(state.attractT) * r);
      attractCam.aspect = window.innerWidth / window.innerHeight; attractCam.updateProjectionMatrix();
      attractCam.lookAt(cx, 0, cz);
      cam = attractCam;
      scenery.followSun({ x: cx, z: cz });
    }
    renderer.render(scene, cam);
    // on-screen mirror pictures in the driver's view (the right door mirror is at the very edge of the screen)
    if (state.mode === 'driving' && rig.mode === 'cockpit' && settings.mirrors) mirrorInsets.render(renderer, settings.mirrorInsets || 'right');
    requestAnimationFrame(frame);
  }

  document.getElementById('loading').classList.add('hidden');
  menus.main();
  requestAnimationFrame(frame);
  // expose for debugging / automated tests
  window.__sim = { state, player, traffic, peds, engine, net, signals, menus, startDrive, endDrive, simulate, advance, renderer, scene, rig, settings, db, recorder, input };
}

boot().catch((e) => { console.error(e); setMsg('Could not start: ' + e.message + (location.protocol === 'file:' ? ' — open the simulator through a local web server (see README).' : '')); });
