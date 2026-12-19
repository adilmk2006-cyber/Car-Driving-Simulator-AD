// Graphics quality: one place that decides how surfaces are shaded.
// Medium / High: physically based materials (MeshStandardMaterial) lit by the sun, the sky and reflections of the
// sky (an environment map made once at start-up from the sky shader).
// Low: the cheaper Lambert shading, no environment map.
import * as THREE from 'three';

export const GFX = { quality: 'medium', pbr: true, aniso: 8, high: false };

export function setGfxQuality(q) {
  GFX.quality = q;
  GFX.pbr = q !== 'low';
  GFX.high = q === 'high';
  GFX.aniso = q === 'high' ? 16 : q === 'medium' ? 8 : 2;
}

// Surface presets: roughness / metalness / how strongly the sky is reflected.
export const SURF = {
  matte: { roughness: 0.95, metalness: 0 },
  plaster: { roughness: 0.88, metalness: 0 },
  asphalt: { roughness: 0.92, metalness: 0 },
  paint: { roughness: 0.55, metalness: 0 },      // road paint, kerb paint
  plastic: { roughness: 0.6, metalness: 0 },
  metal: { roughness: 0.45, metalness: 0.75 },
  galv: { roughness: 0.5, metalness: 0.6 },      // galvanised poles
  sign: { roughness: 0.4, metalness: 0 },
  glass: { roughness: 0.08, metalness: 0.2 },
  leaf: { roughness: 0.75, metalness: 0 }
};

// Make a material: Standard (PBR) on medium/high, Lambert on low. `params` are the usual three.js material
// options (map, color, vertexColors, side, emissive, ...); `surf` adds roughness/metalness and PBR-only maps.
export function mat(params = {}, surf = SURF.matte) {
  if (!GFX.pbr) {
    const p = { ...params };
    return new THREE.MeshLambertMaterial(p);
  }
  const { roughnessMap, metalnessMap, normalMap, envMapIntensity, ...rest } = surf;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...rest, ...params });
  if (roughnessMap) m.roughnessMap = roughnessMap;
  if (metalnessMap) m.metalnessMap = metalnessMap;
  if (normalMap) { m.normalMap = normalMap; if (surf.normalScale) m.normalScale = new THREE.Vector2(surf.normalScale, surf.normalScale); }
  if (envMapIntensity != null) m.envMapIntensity = envMapIntensity;
  return m;
}

// Standard material whose roughness and metalness come from a per-vertex attribute `surf` (vec2), so one merged
// mesh (a car: paint, glass, chrome, rubber) needs one draw call but each part reflects differently.
// `extra(shader)` may patch the shader further (e.g. the traffic paint tint); `key` names that variant.
export function vertexSurfMaterial(params = {}, extra = null, key = '') {
  if (!GFX.pbr) {
    const l = new THREE.MeshLambertMaterial(params);
    if (extra) { l.onBeforeCompile = extra; l.customProgramCacheKey = () => 'lambert' + key; }
    return l;
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params });
  m.onBeforeCompile = (sh) => {
    if (extra) extra(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surf;\nvarying vec2 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;');
  };
  m.customProgramCacheKey = () => 'vertexSurf' + key;
  return m;
}

// Flat soft-shadow decals (instanced): one per vehicle / pedestrian, drawn just above the road.
export function blobShadowMesh(cap, opacity = 0.75) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8, toneMapped: false, fog: false });
  const im = new THREE.InstancedMesh(geo, m, cap);
  im.count = 0; im.frustumCulled = false; im.renderOrder = 1; im.name = 'contactShadows';
  return im;
}
// Soft round "contact shadow" texture (used under vehicles so they sit on the road at any distance).
let _blob = null;
export function blobShadowTexture() {
  if (_blob) return _blob;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.55, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  _blob = new THREE.CanvasTexture(c);
  return _blob;
}
