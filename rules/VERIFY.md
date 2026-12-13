# Verifying fines, black points and impoundment

The simulator never invents penalty numbers. Every rule in [`uae_rules.json`](uae_rules.json) has two
separate penalty blocks:

| Block | Meaning | Shown in game as |
| --- | --- | --- |
| `penalty` | **Official** values, confirmed against an official source. `null` + `"status": "VERIFY"` until confirmed. | the value, or **VERIFY** |
| `reported_penalty` | Figures reported by reputable UAE newspapers (usually quoting police), with the article links. **Not** confirmed. | "Press-reported, unverified" (can be hidden in Settings) |

When this file was written, the official sites could not be reached from the build environment. As a
result, **every official field is `null` / `VERIFY`**.

### The EDC handbook is not a penalty source

Since Phase 2 the rules text follows the **Emirates Driving Company Light Vehicle Handbook v1.3**. Each
rule's `handbook` entry gives the section and the point it teaches. The handbook explains rules and safe
practice but lists **no fines or black points**. It was therefore not used to fill in any `penalty`
field. The new Phase 2 rules (for example FAIL_GIVE_WAY_LEFT, NO_ENTRY, STOP_NEAR_JUNCTION,
UNSAFE_OVERTAKE) are `null` + `VERIFY` like the rest. Rules that are safe practice rather than a listed
offence (for example FOLLOWING_DISTANCE) are marked `NO_SPECIFIC_FINE`.

## Accepted official sources

Fill in `penalty` **only** from one of these:

- **Abu Dhabi Police**: adpolice.gov.ae (traffic violations, announcements).
- **Abu Dhabi Mobility** (Integrated Transport Centre): itc.gov.ae.
- **UAE Ministry of Interior**: moi.gov.ae, and the MOI UAE app's violations schedule.
- **Federal Decree-Law No. 14 of 2024 on Traffic Regulation** and its executive regulations / violations
  schedule (UAE legislation portal, uaelegislation.gov.ae, or the official gazette).
- The UAE government portal u.ae, where it quotes the official schedule.

Newspapers, blogs, driving-school sites and AI answers are **not** official sources. They may go in
`reported_penalty` only, with a link.

## How to update a rule

1. Find the rule by `id` in `uae_rules.json` (the in-game **Rules Library** shows every rule with its id
   and current status).
2. Check the violation description in the official schedule. Make sure it is the **same offence**;
   for example, speeding bands are split by km/h over the limit.
3. Fill in the official block and record where it came from:

   ```json
   "penalty": {
     "fine_aed": 400,
     "black_points": 4,
     "impound_days": 0,
     "status": "CONFIRMED",
     "source_url": "https://…official page or PDF…",
     "source_title": "Abu Dhabi Police – traffic violations schedule",
     "checked": "YYYY-MM-DD"
   },
   "last_verified": "YYYY-MM-DD"
   ```

   - Use `0` only when the official schedule says there are no points / no impoundment.
     If it is silent, leave `null`.
   - If the schedule gives a range or depends on the court, keep `fine_aed: null`, set `status` to
     `"VERIFY"`, and explain it in a `"note"`.
4. Leave `reported_penalty` as it is (it is a history of what the press said), or remove it once the
   official values are in.
5. Reload the game. The toast, the report and the Rules Library pick up the change straight away. There
   is no build step.

## Other values to check

- `meta.black_points_suspension_threshold` (24 points within 12 months, widely reported): confirm with MOI.
- `meta.speed_buffer_kmh` = 0 for Abu Dhabi (no buffer, as reported since 2018): confirm with Abu Dhabi
  Police.
- `parameters.*` are **training thresholds** used by the rules engine, not legal values: for example
  the 2-second gap, the indicator lead time, the minimum give-way gap. Tune them freely.
- `speed_limits.*` are the posted limits on the simulator's fictional map, not claims about real roads.

The game shows a reminder that it is a training tool and not legal advice. Keep it.
