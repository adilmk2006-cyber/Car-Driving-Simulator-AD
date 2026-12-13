// Map layout (Phase 1): a 3x3 grid of junctions forming four city blocks.
// Everything else (lanes, junction geometry, connectors, markings, sidewalks, AI paths, minimap)
// is generated from this description by roadNetwork.js, so new roads/junctions can be added here.
//
//   A ──── reem ──── B ──── reem ──── C
//   │                │(STOP)          │
// manara           waha             bustan
//   │                │                │
//   D ════ nahda ═══ E(signals) ═════ F(2-lane roundabout) ── marsa ── K(cul-de-sac / car park)
//   │(GIVE WAY)      │                │
// manara           waha             bustan
//   │                │(GIVE WAY)      │
//   G ──── qasr ──── H ──── qasr ──── I

export const MAP = {
  laneWidth: 3.5,
  sidewalkWidth: 3.5,
  nodes: [
    { id: 'A', x: -250, z: -250, type: 'corner' },
    { id: 'B', x: 0, z: -250, type: 'tjunction', control: 'stop', minorArm: 'S' },
    { id: 'C', x: 250, z: -250, type: 'corner' },
    { id: 'D', x: -250, z: 0, type: 'tjunction', control: 'giveway', minorArm: 'E' },
    { id: 'E', x: 0, z: 0, type: 'signal', yellowBox: true, name: { en: 'Al Nahda / Al Waha Junction', ar: 'تقاطع النهضة والواحة' } },
    { id: 'F', x: 250, z: 0, type: 'roundabout', islandRadius: 14, ringLanes: 2, ringLaneWidth: 4.5, name: { en: 'Al Dallah Roundabout', ar: 'دوار الدلة' } },
    { id: 'G', x: -250, z: 250, type: 'corner' },
    { id: 'H', x: 0, z: 250, type: 'tjunction', control: 'giveway', minorArm: 'N' },
    { id: 'I', x: 250, z: 250, type: 'corner' },
    { id: 'K', x: 430, z: 0, type: 'culdesac', radius: 17 }
  ],
  // lanes = lanes per direction. median = width of central reservation in metres (0 = painted centre line).
  roads: [
    { id: 'nahda_w', a: 'D', b: 'E', lanes: 2, median: 6, limit: 60, cls: 'urban_street', name: { en: 'Al Nahda Street', ar: 'شارع النهضة' }, crossings: [] },
    { id: 'nahda_e', a: 'E', b: 'F', lanes: 2, median: 6, limit: 60, cls: 'urban_street', name: { en: 'Al Nahda Street', ar: 'شارع النهضة' } },
    { id: 'marsa', a: 'F', b: 'K', lanes: 2, median: 4, limit: 40, cls: 'residential', name: { en: 'Al Marsa Street', ar: 'شارع المرسى' } },
    { id: 'waha_n', a: 'B', b: 'E', lanes: 2, median: 2, limit: 60, cls: 'urban_street', name: { en: 'Al Waha Street', ar: 'شارع الواحة' } },
    { id: 'waha_s', a: 'E', b: 'H', lanes: 2, median: 2, limit: 60, cls: 'urban_street', name: { en: 'Al Waha Street', ar: 'شارع الواحة' } },
    { id: 'reem_w', a: 'A', b: 'B', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Reem Road', ar: 'طريق الريم' } },
    { id: 'reem_e', a: 'B', b: 'C', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Reem Road', ar: 'طريق الريم' }, crossings: [{ t: 0.5, type: 'zebra' }] },
    { id: 'bustan_n', a: 'C', b: 'F', lanes: 1, median: 1, limit: 40, cls: 'residential', name: { en: 'Al Bustan Street', ar: 'شارع البستان' } },
    { id: 'bustan_s', a: 'F', b: 'I', lanes: 1, median: 1, limit: 40, cls: 'residential', name: { en: 'Al Bustan Street', ar: 'شارع البستان' } },
    { id: 'qasr_e', a: 'I', b: 'H', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Qasr Road', ar: 'طريق القصر' } },
    { id: 'qasr_w', a: 'H', b: 'G', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Qasr Road', ar: 'طريق القصر' }, crossings: [{ t: 0.45, type: 'zebra' }] },
    { id: 'manara_s', a: 'G', b: 'D', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Manara Road', ar: 'طريق المنارة' } },
    { id: 'manara_n', a: 'D', b: 'A', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Manara Road', ar: 'طريق المنارة' }, crossings: [{ t: 0.55, type: 'zebra' }] }
  ],
  // Player start: road id, travel direction ('AB' = from road.a to road.b), lane index (0 = right-most), distance along lane.
  spawn: { road: 'nahda_w', dir: 'AB', lane: 0, s: 25 },
  landmarks: [
    { type: 'mosque', block: 'NW' },
    { type: 'carpark', node: 'K' }
  ]
};
