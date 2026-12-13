# Training scenarios (Phase 3)

Scenario Training arrives in Phase 3. Each scenario will be one JSON file in this folder, loaded by the
game without any code change. This file records the planned format so the rules engine and the map
stay compatible with it.

```json
{
  "id": "rbt_right_lane_first_exit",
  "title": { "en": "Roundabout: first exit", "ar": "الدوار: المخرج الأول" },
  "category": "roundabouts",
  "difficulty": 1,
  "brief": "Take the first exit at Al Dallah Roundabout.",
  "start": { "road": "nahda_e", "dir": "AB", "lane": 0, "s": 60, "speed_kmh": 30 },
  "goal": { "type": "reach", "road": "bustan_s", "dir": "AB", "s": 40 },
  "time_limit_s": 90,
  "traffic": { "density": 0.6, "spawn": [] },
  "pedestrians": { "density": 0.3, "spawn": [] },
  "signals": { "E": { "t": 0 } },
  "checks": ["RBT_WRONG_ENTRY_LANE", "RBT_FAIL_GIVE_WAY", "NO_INDICATOR_ROUNDABOUT"],
  "fail_on": ["COLLISION_VEHICLE", "COLLISION_PEDESTRIAN", "RED_LIGHT"],
  "pass_score": 80,
  "debrief": "Right lane for the first exit; give way to traffic from the left; signal right before your exit."
}
```

- `road` / `dir` / `lane` / `s` use the same names as `world/mapData.js`. `dir` is `AB` or `BA`, lane 0 is
  the right-hand lane, and `s` is in metres from the start of the lane.
- `checks` names rule ids from `rules/uae_rules.json`. Every rule still runs, but these are the ones the
  scenario is scored on.
- Penalties always come from `rules/uae_rules.json`. Scenarios never contain fines or black points.
