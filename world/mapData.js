// Map layout: a 3x3 grid of main junctions forming four city blocks, with the south-west block divided
// into a small residential neighbourhood (handbook situations: left-hand rule, one-way street, humps, school).
// Everything else (lanes, junction geometry, connectors, markings, sidewalks, AI paths, minimap)
// is generated from this description by roadNetwork.js, so new roads/junctions can be added here.
//
//   A ──────── reem ──────── B ──────── reem ──────── C
//   │                        │(STOP)                  │
// manara                   waha                    bustan
//   │                        │                        │
//   D ══ nahda ══ P1 ══ nahda ══ E(signals) ══ nahda ══ F(2-lane roundabout) ── marsa ── K(cul-de-sac / car park)
//   │(GIVE WAY)   ↑ falah     │                        │
// manara          │ (ONE WAY) waha                   bustan
//   │             │           │                        │
//   P3 ─ yasmin ─ J ─ yasmin ─ P4 (no left turn out)    │
//   │   (hump)  (no signs:   │                        │
// manara        left-hand  waha                      bustan
//   │            rule)        │                        │
//   │             │ falah     │                        │
//   G ── qasr ─── P2(STOP) ── qasr ── H ──── qasr ───── I
//                       (school + zebra)
//
// Node types: corner (bend), tjunction (minorArm gives way: control 'stop' or 'giveway'), signal (traffic
// lights), uncontrolled (crossroads without signs or markings: give way to traffic from the LEFT,
// handbook §1.4.1), roundabout, culdesac. 'banned' lists movements a sign prohibits, per approach arm.

export const MAP = {
  laneWidth: 3.5,
  sidewalkWidth: 3.5,
  nodes: [
    { id: 'A', x: -250, z: -250, type: 'corner' },
    { id: 'B', x: 0, z: -250, type: 'tjunction', control: 'stop', minorArm: 'S' },
    { id: 'C', x: 250, z: -250, type: 'corner' },
    { id: 'D', x: -250, z: 0, type: 'tjunction', control: 'giveway', minorArm: 'E' },
    { id: 'P1', x: -125, z: 0, type: 'tjunction', control: 'giveway', minorArm: 'S' },
    { id: 'E', x: 0, z: 0, type: 'signal', yellowBox: true, name: { en: 'Al Nahda / Al Waha Junction', ar: 'تقاطع النهضة والواحة' } },
    { id: 'F', x: 250, z: 0, type: 'roundabout', islandRadius: 14, ringLanes: 2, ringLaneWidth: 4.5, name: { en: 'Al Dallah Roundabout', ar: 'دوار الدلة' } },
    { id: 'P3', x: -250, z: 125, type: 'tjunction', control: 'giveway', minorArm: 'E' },
    { id: 'J', x: -125, z: 125, type: 'uncontrolled', name: { en: 'Al Falah / Al Yasmin Crossroads', ar: 'تقاطع الفلاح والياسمين' } },
    // turning left out of Al Yasmin Street across the divided Al Waha Street is banned (No Left Turn sign);
    // U-turns through the median gap are banned too (No U-turn signs on Al Waha Street)
    { id: 'P4', x: 0, z: 125, type: 'tjunction', control: 'giveway', minorArm: 'W', banned: { W: ['left'], N: ['uturn'], S: ['uturn'] } },
    { id: 'G', x: -250, z: 250, type: 'corner' },
    { id: 'P2', x: -125, z: 250, type: 'tjunction', control: 'stop', minorArm: 'N' },
    { id: 'H', x: 0, z: 250, type: 'tjunction', control: 'giveway', minorArm: 'N' },
    { id: 'I', x: 250, z: 250, type: 'corner' },
    { id: 'K', x: 430, z: 0, type: 'culdesac', radius: 17 }
  ],
  // lanes = lanes per direction. median = width of central reservation in metres (0 = painted centre line).
  // oneway: lanes only run from a to b. humps: speed humps (fraction along the road from a).
  // noStopping: continuous yellow kerb line + No Stopping signs.
  roads: [
    { id: 'nahda_ww', a: 'D', b: 'P1', lanes: 2, median: 6, limit: 60, cls: 'urban_street', noStopping: true, name: { en: 'Al Nahda Street', ar: 'شارع النهضة' } },
    { id: 'nahda_w', a: 'P1', b: 'E', lanes: 2, median: 6, limit: 60, cls: 'urban_street', noStopping: true, name: { en: 'Al Nahda Street', ar: 'شارع النهضة' } },
    { id: 'nahda_e', a: 'E', b: 'F', lanes: 2, median: 6, limit: 60, cls: 'urban_street', noStopping: true, name: { en: 'Al Nahda Street', ar: 'شارع النهضة' } },
    { id: 'marsa', a: 'F', b: 'K', lanes: 2, median: 4, limit: 40, cls: 'residential', name: { en: 'Al Marsa Street', ar: 'شارع المرسى' } },
    { id: 'waha_n', a: 'B', b: 'E', lanes: 2, median: 2, limit: 60, cls: 'urban_street', name: { en: 'Al Waha Street', ar: 'شارع الواحة' } },
    { id: 'waha_s', a: 'E', b: 'P4', lanes: 2, median: 2, limit: 60, cls: 'urban_street', name: { en: 'Al Waha Street', ar: 'شارع الواحة' } },
    { id: 'waha_ss', a: 'P4', b: 'H', lanes: 2, median: 2, limit: 60, cls: 'urban_street', name: { en: 'Al Waha Street', ar: 'شارع الواحة' } },
    { id: 'reem_w', a: 'A', b: 'B', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Reem Road', ar: 'طريق الريم' } },
    { id: 'reem_e', a: 'B', b: 'C', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Reem Road', ar: 'طريق الريم' }, crossings: [{ t: 0.5, type: 'zebra' }] },
    { id: 'bustan_n', a: 'C', b: 'F', lanes: 1, median: 1, limit: 40, cls: 'residential', name: { en: 'Al Bustan Street', ar: 'شارع البستان' } },
    { id: 'bustan_s', a: 'F', b: 'I', lanes: 1, median: 1, limit: 40, cls: 'residential', name: { en: 'Al Bustan Street', ar: 'شارع البستان' } },
    { id: 'qasr_e', a: 'I', b: 'H', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Qasr Road', ar: 'طريق القصر' } },
    { id: 'qasr_w', a: 'H', b: 'P2', lanes: 1, median: 0, limit: 40, cls: 'residential', school: true, name: { en: 'Al Qasr Road', ar: 'طريق القصر' }, crossings: [{ t: 0.48, type: 'zebra', school: true }] },
    { id: 'qasr_ww', a: 'P2', b: 'G', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Qasr Road', ar: 'طريق القصر' } },
    { id: 'manara_ss', a: 'G', b: 'P3', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Manara Road', ar: 'طريق المنارة' } },
    { id: 'manara_s', a: 'P3', b: 'D', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Manara Road', ar: 'طريق المنارة' } },
    { id: 'manara_n', a: 'D', b: 'A', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Manara Road', ar: 'طريق المنارة' }, crossings: [{ t: 0.55, type: 'zebra' }] },
    // residential neighbourhood
    { id: 'falah_n', a: 'J', b: 'P1', lanes: 2, median: 0, oneway: true, limit: 40, cls: 'residential', name: { en: 'Al Falah Street', ar: 'شارع الفلاح' } },
    { id: 'falah_s', a: 'P2', b: 'J', lanes: 1, median: 0, limit: 40, cls: 'residential', school: true, humps: [0.45], name: { en: 'Al Falah Street', ar: 'شارع الفلاح' } },
    { id: 'yasmin_w', a: 'P3', b: 'J', lanes: 1, median: 0, limit: 40, cls: 'residential', humps: [0.5], name: { en: 'Al Yasmin Street', ar: 'شارع الياسمين' } },
    { id: 'yasmin_e', a: 'J', b: 'P4', lanes: 1, median: 0, limit: 40, cls: 'residential', name: { en: 'Al Yasmin Street', ar: 'شارع الياسمين' } }
  ],
  // Player start: road id, travel direction ('AB' = from road.a to road.b), lane index (0 = right-most), distance along lane.
  spawn: { road: 'nahda_ww', dir: 'AB', lane: 0, s: 22 },
  landmarks: [
    { type: 'mosque', block: 'NW' },
    { type: 'carpark', node: 'K' },
    { type: 'school', x: -64, z: 190 }
  ]
};
