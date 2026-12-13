// Learn library content: short lessons that summarise the EDC Light Vehicle Handbook v1.3 (Abu Dhabi).
// Text is paraphrased for learners; every lesson gives the handbook section (§) so you can read the original.
// 'signs' lists sign ids from world/signCatalog.js shown with the lesson; 'rules' links to rules in
// rules/uae_rules.json that the simulator checks; 'tool' adds an interactive widget.

export const CHAPTERS = [
  { id: 'c1', title: 'Regulating the roads', book: 'Chapter 1' },
  { id: 'c2', title: 'Inside the city', book: 'Chapter 2' },
  { id: 'c3', title: 'Outside the city and motorways', book: 'Chapter 3' },
  { id: 'c4', title: 'Difficult conditions', book: 'Chapter 4' },
  { id: 'c5', title: 'Critical situations and accidents', book: 'Chapter 5' },
  { id: 'c6', title: 'Behaviour and road courtesy', book: 'Chapter 6' },
  { id: 'c7', title: 'Your car and safety', book: 'Chapters 7-8' }
];

export const LESSONS = [
  // ------------------------------------------------------------------ chapter 1
  { id: 'sign-groups', ch: 'c1', title: 'Road signs: shapes and colours', ref: '§1.2', signs: ['w_roundabout', 'no_entry', 'roundabout', 'one_way', 'sup_distance', 't_construction'],
    points: [
      'Learn the groups first; it makes every single sign easier to remember.',
      'Warning signs: red triangle pointing up, black symbol. They warn of a hazard, usually 150-250 m ahead (closer in the city).',
      'Prohibitive signs: round with a red border. They forbid something until the next crossroads unless the sign says otherwise.',
      'Mandatory signs: round and blue. They tell you what you must do or which way you must go.',
      'Information signs: mostly blue rectangles. They guide you to places, services and routes.',
      'Supplementary plates: only together with another sign; they add a distance, time or vehicle type.',
      'Temporary signs: orange, used at road works. They take precedence over the normal signs and markings.',
      'Most signs stand on the RIGHT side of the road, because we drive on the right; some are repeated on the left.'
    ] },
  { id: 'markings', ch: 'c1', title: 'Road markings: the basics', ref: '§1.3, markings appendix', rules: ['SOLID_LINE_LANE_CHANGE'],
    points: [
      'A broken line is guidance or a warning. A continuous line is a prohibition: do not cross or straddle it, not even with one wheel.',
      'As a general rule: the more paint, the more important the message.',
      'Markings stay visible when signs are hidden by traffic, and they give a continuous message along the road.',
      'Where lanes are bordered by continuous lines near a junction, you must follow the lane arrows.',
      'See the Road markings tab for every marking in the handbook.'
    ] },
  { id: 'distance', ch: 'c1', title: 'Keep your distance: the three-second rule', ref: '§1.3.1, §3.1.2.7, §3.4.1', rules: ['TAILGATING', 'FOLLOWING_DISTANCE'], tool: 'gap',
    points: [
      'Pick a fixed point (a palm tree, a shadow). When the car ahead passes it, count "one hundred and one, one hundred and two, one hundred and three".',
      'If you reach the point before you finish, you are too close: take your foot off the accelerator.',
      'Your reaction takes about one second. In that second you travel 17 m at 60 km/h, 22 m at 80 km/h and 33 m at 120 km/h.',
      'On motorways leave at least one metre for each km/h of speed; where chevrons are painted, keep at least two chevrons to the car ahead.',
      'Look past the car in front at the brake lights further up the road, so you slow down early.',
      'If someone tailgates you, ease off gently to make your own gap ahead bigger.'
    ] },
  { id: 'rules-of-road', ch: 'c1', title: 'The rules of the road', ref: '§1.4', signs: ['w_junction', 'give_way', 'stop', 'priority_road', 'bus_stop'], rules: ['FAIL_GIVE_WAY_LEFT', 'FAIL_GIVE_WAY_JUNCTION', 'FAIL_GIVE_WAY_ONCOMING', 'ENTERING_ROAD_DANGEROUSLY', 'YELLOW_BOX'],
    points: [
      'LEFT-HAND RULE: at junctions without traffic lights, signs or markings, give way to vehicles approaching from your LEFT. It also applies in car parks.',
      'The left-hand rule does not apply where there is a Give Way or STOP sign.',
      'MAIN ROAD RULE: coming onto a main, priority or asphalt road (for example from a gravel road), give way to traffic from both left and right.',
      'EXIT AND ENTERING RULE: give way to all traffic when you come out of a car park, petrol station, residential area, pedestrian way, the hard shoulder or an off-road area.',
      'TURNING RULE: turning left, give way to oncoming vehicles and to pedestrians crossing your path.',
      'OBSTRUCTION RULE: in a traffic jam, never block a crossroads or a pedestrian walkway.',
      'BUS RULE: inside the city, a bus pulling away from a bus stop has priority.',
      'ZIPPER PRINCIPLE: where two lanes or roads merge (rush hour, road works), one car from each side goes in turn.'
    ] },
  { id: 'emergency', ch: 'c1', title: 'Emergency vehicles and convoys', ref: '§1.5', rules: ['EMERGENCY_VEHICLE'],
    points: [
      'Ambulances, fire engines and police on duty may break traffic rules (red lights, wrong side of an island) when it is safe; they warn with flashing lights and often a siren.',
      'Always give way: slow down, pull over to the side and stop completely if necessary.',
      'Blocking an emergency vehicle or forcing your way through is prohibited.',
      'Also give priority to military vehicles in convoy, official convoys and rescue convoys.',
      'If a police car behind you flashes blue and red lights, pull over and stop at once; follow its instructions.'
    ] },
  { id: 'pedestrians', ch: 'c1', title: 'Pedestrians and cyclists', ref: '§1.6, §2.5.1-2.5.3', signs: ['w_pedestrian', 'w_school', 'w_cyclists'], rules: ['PEDESTRIAN_CROSSING', 'OVERTAKE_STOPPED_FOR_PEDESTRIAN', 'PEDESTRIAN_TURNING'],
    points: [
      'Controlled crossings are run by a police officer or traffic lights; all others (even with a flashing amber light) are uncontrolled.',
      'At an uncontrolled crossing, give way when a pedestrian has stepped out or is about to. Slow down and stop if someone is waiting.',
      'Never overtake a vehicle that has stopped at a crossing: it has probably stopped for a pedestrian you cannot see.',
      'Common causes of pedestrian accidents: not noticing the person at the kerb, a door pillar blocking the view, driving too fast, overtaking a stopped car.',
      'Children are small, see only one thing at a time, act on impulse and cannot judge speed. Treat a child as a living warning sign.',
      'Give elderly and disabled people time; many disabilities are invisible.',
      'Do not overtake cyclists at junctions and give them plenty of room: they wobble.'
    ] },
  { id: 'precedence', ch: 'c1', title: 'Who has the last word? Order of precedence', ref: '§1.7', signs: ['stop', 'w_signals'],
    points: [
      '1. A police officer\'s signal beats everything, even a green light.',
      '2. Traffic lights beat signs: green light but a STOP sign? The light decides.',
      '3. Signs and markings beat the rules of the road: flashing amber light and a STOP sign? The sign decides.',
      '4. No officer, no light, no sign: the rules of the road apply (for example give way to the left).',
      'Police hand signals: one arm raised = all vehicles stop. Arm held out sideways = traffic from in front and behind stops; traffic from left and right may go. Beckoning = the traffic being waved may continue. Arm moving up and down = slow down.',
      'Also obey military police and anyone officially authorised to direct traffic.'
    ] },
  { id: 'signals', ch: 'c1', title: 'Indicators, horn, lights and hazard lights', ref: '§1.8-1.9', signs: ['no_horn'], rules: ['NO_INDICATOR_LANE_CHANGE', 'NO_INDICATOR_TURN', 'HORN_MISUSE', 'HAZARD_LIGHTS_MOVING'],
    points: [
      'Signal when you set off from the kerb, turn, turn onto a road or change lanes or position. Signal in good time, clearly, and cancel afterwards.',
      'A signal does not give you priority and does not remove your responsibility.',
      'Use the horn only to avert danger, never longer than necessary, never to a horse rider, and not in residential areas from midnight to 6:00 am.',
      'Flashing your headlights means the same as the horn, no more and no less. At night flash your lights instead of using the horn.',
      'Hazard lights are for emergencies and accidents. In a sudden jam you may switch them on briefly to warn drivers behind. They must never be used while driving in heavy rain.',
      'Tapping the brake pedal (stop lights) warns drivers behind that you are slowing, for example before a junction or a jam.'
    ] },
  { id: 'lights', ch: 'c1', title: 'Traffic lights', ref: '§1.10', signs: ['w_signals'], rules: ['RED_LIGHT', 'AMBER_COULD_STOP'],
    points: [
      'Steady RED: stop. Driving through a red light is prohibited.',
      'Steady GREEN: go, but only if the junction is clear. Many accidents happen on green.',
      'Steady AMBER: stop if you can do so safely; the light is about to turn red. Brake smoothly.',
      'FLASHING AMBER: a warning only; it does not control the traffic. Signs apply; without signs, the normal rules apply.',
      'Pedestrian lights may be green while you turn into a road: give way to the pedestrians.',
      'A red cross over a lane means that lane is closed. Alternately flashing red lights (fire station, etc.) mean stop.',
      'A light for your lane is usually on the right before the junction; a left-turn arrow is often on the left.'
    ] },
  { id: 'defensive', ch: 'c1', title: 'Defensive driving', ref: '§1.11, §5.5', rules: ['JAYWALKER_AWARENESS'],
    points: [
      'Think ahead and always position the car safely in the correct lane.',
      'Observe actively, recognise hazards early and drive at the correct speed for the conditions.',
      'Check the rear-view mirror frequently and keep a safe following distance.',
      'Brake in good time and check the road before setting off.',
      'Be considerate to road users who are less familiar with the road or less skilled than you.'
    ] },
  // ------------------------------------------------------------------ chapter 2
  { id: 'position', ch: 'c2', title: 'Basic position on the road', ref: '§2.1', rules: ['WRONG_WAY', 'KEEP_RIGHT'],
    points: [
      'On two-way roads drive close to the right side, leaving room for faster traffic on your left and for oncoming vehicles.',
      'Turning right: keep as close to the right edge as is appropriate, so nobody can creep up on your right.',
      'Turning left on a two-way road: position close to the centre line, and give way to all oncoming traffic.',
      'Narrow road with an obstacle on your side: you give way to vehicles coming the other way.',
      'Drivers tend to think the meeting point with an oncoming car is further away than it is.'
    ] },
  { id: 'lanes', ch: 'c2', title: 'Choosing lanes, lane arrows and one-way streets', ref: '§2.2.1-2.2.2', signs: ['one_way', 'no_entry', 'm_ahead_right', 'lane_directions'], rules: ['WRONG_LANE_FOR_TURN', 'NO_ENTRY'],
    points: [
      'Choose the lane for your direction in plenty of time; the lane arrows show which lane goes where.',
      'Avoid last-minute lane changes: think ahead.',
      'A one-way street is marked with the blue One-way sign; a No Entry sign stops traffic from entering the wrong way.',
      'To turn left from a one-way street, keep as far left as possible; to turn right, keep right.',
      'In the simulator: Al Falah Street (north of the crossroads) is one-way towards Al Nahda Street.'
    ] },
  { id: 'roundabouts', ch: 'c2', title: 'Roundabouts', ref: '§2.2.3, signs 37 and 212', signs: ['w_roundabout', 'roundabout', 'give_way', 'countdown_100'], rules: ['RBT_FAIL_GIVE_WAY', 'RBT_WRONG_ENTRY_LANE', 'RBT_LANE_CHANGE_INSIDE', 'RBT_EXIT_FROM_INNER_LANE', 'NO_INDICATOR_ROUNDABOUT'],
    points: [
      'Every approaching vehicle gives way to vehicles already on the roundabout, which come from the LEFT. Give Way sign + roundabout sign together show this.',
      'To turn right (1st exit) use the RIGHT-hand lane. To turn left (or U-turn) move over to the LEFT-hand lane. Straight on: either lane, as the arrows show.',
      'Keep the lane you entered in while you go round AND while you leave: right lane = outer lane = right-hand lane of the exit road; left lane = inner lane = left-hand lane of the exit road.',
      'Leaving from the inner lane crosses the outer lane: watch for vehicles coming up on your RIGHT (right mirror and shoulder check).',
      'Always signal RIGHT to leave the roundabout.',
      'Expect long vehicles to use more than one lane.',
      'Countdown markers (3, 2, 1 bars) show about 300, 200 and 100 m to the roundabout.'
    ] },
  { id: 'scanning', ch: 'c2', title: 'Using your eyes', ref: '§2.3', rules: ['NO_MIRROR_CHECK', 'NO_BLIND_SPOT_CHECK'],
    points: [
      'Only about 2% of what you see is sharp: keep moving your eyes to scan the whole road.',
      'Peripheral vision discovers things; your central vision recognises them. Both work together.',
      'Experienced drivers scan more widely and systematically; beginners stare at things close to the car.',
      'Your eyes give you about 90% of the information you need. Have your eyesight checked regularly, especially for night driving.'
    ] },
  { id: 'lane-change', ch: 'c2', title: 'Changing lanes and passing', ref: '§2.4', rules: ['NO_INDICATOR_LANE_CHANGE', 'NO_MIRROR_CHECK', 'NO_BLIND_SPOT_CHECK', 'OVERTAKE_FROM_RIGHT', 'SUDDEN_SWERVE'],
    points: [
      'Change lanes only when you can do it safely, without hindering anyone.',
      'Routine: check mirrors (rear and side), signal, glance over your shoulder into the blind spot, then move over smoothly, accelerating gently.',
      'A continuous line between lanes means: do not change lanes.',
      'If someone wants to enter your lane, help them: leave a bigger gap.',
      'Passing on the right is allowed only: in congested traffic where the right lane is moving; where overhead signs show the lanes go to different places; when the vehicle ahead has clearly signalled and positioned to turn left.',
      'Constant weaving from lane to lane is dangerous and confuses other drivers.'
    ] },
  { id: 'overtaking-city', ch: 'c2', title: 'Where you must not overtake', ref: '§2.5, §3.3.4', signs: ['no_overtaking', 'end_no_overtaking'], rules: ['OVERTAKE_PROHIBITED_PLACE', 'UNSAFE_OVERTAKE'],
    points: [
      'Just before or while crossing a junction.',
      'Where your view is blocked: the brow of a hill or a bend.',
      'At or near a pedestrian crossing, and never past a vehicle that has stopped at one.',
      'When the overtaking lane is blocked by oncoming traffic or an obstacle, or a solid line is on your side.',
      'When the vehicle ahead signals left or moves left, or a vehicle behind you has started to overtake you.',
      'When you could not get back into the right-hand lane afterwards.',
      'It is always allowed NOT to overtake.'
    ] },
  { id: 'slow-places', ch: 'c2', title: 'Where you must drive slowly', ref: '§2.5.3.1', signs: ['w_school', 'w_roadworks', 'w_bump'], rules: ['SCHOOL_BUS_STOP_ARM', 'HUMP_TOO_FAST'],
    points: [
      'In built-up areas and where visibility is poor (bad weather, poor light, a restricted view, risk of dazzle).',
      'At pedestrian crossings, crossroads and junctions, sharp bends and hill brows.',
      'Meeting oncoming traffic on a narrow road; on slippery roads.',
      'Near a bus or school bus that has stopped to let passengers on or off.',
      'Near children or animals by the road, at road works, at the scene of an accident, and where you could splash pedestrians.',
      'At speed humps: slow to a crawl before the hump.'
    ] },
  { id: 'stopping', ch: 'c2', title: 'Stopping, waiting and parking', ref: '§2.6.1-2.6.2', signs: ['no_stopping', 'no_parking', 'parking', 'bus_stop'], rules: ['STOP_NEAR_JUNCTION', 'NO_STOPPING_ZONE', 'STOPPING_ON_ROAD', 'DRIVING_ON_PAVEMENT'],
    points: [
      'Never stop abruptly without warning, and never cut across others to pick someone up. Signal and tap the brakes first.',
      'Stopped = you pulled up. Waiting = you stay at the wheel. Parked = you left the car.',
      'Stop or park on the right-hand side of the road. Stopping or parking on the pavement is strictly prohibited.',
      'No stopping or waiting: within 15 m of a junction, crossing or pedestrian crossing; where you hide a sign or light; in an underpass or tunnel; on or near a bend or hill brow; on pedestrian or cycle paths; in restricted areas; at T-junctions.',
      'No parking: where you block an entrance or exit; next to another parked vehicle; in front of a fire hydrant or a disabled / ambulance space; with a tyre on the bay lines; at a bus stop.',
      'No Stopping sign (red cross on blue): no stopping at all. No Parking sign (one red bar): you may stop briefly to let people in or out.',
      'Leaving the car: handbrake firmly on, key out, car locked. Parking downhill: wheels towards the kerb and reverse gear; uphill: wheels away from the kerb.'
    ] },
  { id: 'uturns', ch: 'c2', title: 'U-turns and turning round', ref: '§2.6.3-2.6.4', signs: ['m_uturn', 'no_uturn', 'w_uturn'], rules: ['PROHIBITED_TURN'],
    points: [
      'U-turns are made only from the LEFT lane and only where you can turn safely without bothering other road users.',
      'At a U-turn junction or a designated U-turn, give way to ALL oncoming traffic. At traffic lights where U-turns are allowed, the oncoming traffic usually has red.',
      'Where traffic is heavy and fast, use a designated U-turn or go on to a better place.',
      'If you must reverse to turn round, reverse into the minor road and watch for children.'
    ] },
  // ------------------------------------------------------------------ chapter 3
  { id: 'speed', ch: 'c3', title: 'Speed limits and adapting your speed', ref: '§3.1.2.1-3.1.2.4', signs: ['speed_60', 'end_speed_60', 'min_speed_60'], rules: ['SPEED_OVER_UP_TO_20'],
    points: [
      'Never drive faster than you can stop within the distance you can see to be clear.',
      'UAE major roads: maximum 140 km/h (some roads 160 km/h). Inside the city usually 80 km/h; outside built-up areas usually 100 km/h. Always obey the posted sign.',
      'Abu Dhabi has no speed buffer: the number on the sign is the limit.',
      'Adapt your speed to traffic, weather, visibility, load, the car and your own ability.',
      'Speed blindness: after fast driving, 60 km/h feels like 40. Keep checking the speedometer.',
      'Tunnel vision: the faster you go, the narrower your field of view. Keep scanning.',
      'Hitting something at 40 km/h is like falling from a height of 10 metres.'
    ] },
  { id: 'stopping-distance', ch: 'c3', title: 'Stopping distance', ref: '§8.2.1, §3.1.2.3', tool: 'stopping',
    points: [
      'Stopping distance = thinking distance + braking distance.',
      'Thinking distance: about one second of travel (12 m at 40 km/h, 24 m at 80 km/h). Beginners react more slowly.',
      'Braking distance grows with the SQUARE of speed: twice the speed = four times the braking distance; three times = nine times.',
      'A car at 60 km/h needs about 35 m to stop on a dry road; at 120 km/h about 110 m.',
      'Braking distance also depends on the road surface, gradient, brakes, tyres and your technique.',
      'In an emergency brake hard at once, but without locking the wheels (ABS helps you keep steering).'
    ] },
  { id: 'bends-skids', ch: 'c3', title: 'Bends and skids', ref: '§3.1.2.5-3.1.2.6, §4.5.4, §8.2.2', signs: ['w_bend_right', 'w_double_bend_left', 'chevrons'], rules: ['SUDDEN_SWERVE'],
    points: [
      'Slow down BEFORE the bend, not in it. Use just enough throttle to hold the speed through the bend and accelerate gently as you straighten up.',
      'Braking in a bend can make the car unstable; the sharper the bend, the worse it gets.',
      'Skids come from braking too hard, accelerating too hard or steering too sharply, usually a mix of these.',
      'In a skid: release the brake fully, release the accelerator, and let the steering follow the direction of the skid without over-steering.',
      'Understeer: the front slides straight on. Oversteer: the rear swings out (more common with rear-wheel drive and too much power).'
    ] },
  { id: 'major-road', ch: 'c3', title: 'Joining and leaving major roads', ref: '§3.3.1, §3.3.5', rules: ['FAIL_GIVE_WAY_JUNCTION', 'FAIL_GIVE_WAY_ONCOMING'],
    points: [
      'Give way to all vehicles on the main road, including any that are overtaking (and so on your side of the centre line).',
      'A car at 80 km/h covers 22 m per second; pulling out takes 5-6 s. Wait unless the oncoming car is at least about 300 m away.',
      'Do not trust an indicator: drivers forget to cancel them, and an indicating car can hide another behind it.',
      'To turn off a major road: mirror, signal and position some 300-400 m before the turn; check the speedometer (speed blindness).',
      'Turning left: wait a few metres before the junction with your wheels pointing straight ahead, so a crash from behind does not push you into oncoming traffic.'
    ] },
  { id: 'overtaking', ch: 'c3', title: 'Overtaking safely', ref: '§3.3.2-3.3.4', signs: ['no_overtaking'], rules: ['UNSAFE_OVERTAKE', 'OVERTAKE_PROHIBITED_PLACE', 'WRONG_WAY'],
    points: [
      'Ask yourself: what will I gain? How far can I see? How long will it take? How fast is the oncoming car? How fast can I accelerate?',
      'Stage 1: look far ahead, mirrors and blind spot, check nobody is overtaking you, check the driver ahead is not turning left, signal left.',
      'Stage 2: overtake as quickly as you can without exceeding the limit, with plenty of room to the side. In the slightest doubt, do not overtake.',
      'Stage 3: return to the right only when you can see the overtaken car in your rear-view mirror; avoid sudden swerves; do not stare at the other car.',
      'When someone overtakes you: keep right, do not speed up, help them if things get dangerous.',
      'Overtaking a lorry or bus: expect turbulence, and be careful of hidden oncoming traffic.'
    ] },
  { id: 'motorways', ch: 'c3', title: 'Motorways', ref: '§3.4', signs: ['motorway', 'end_motorway', 'min_speed_60', 'countdown_300'], rules: ['SLOW_IN_FAST_LANE', 'KEEP_RIGHT', 'HARD_SHOULDER', 'REVERSING_ON_HIGHWAY'],
    points: [
      'Prohibited on a motorway: driving below 60 km/h, stopping, parking, reversing, U-turns, walking and cycling.',
      'Joining: match your speed to the traffic on the slip road, give way to traffic already on the motorway and merge into a gap in the right-hand lane.',
      'Help others join: make space, do not race them, move left if it is safe.',
      'Keep right. The left lane is for overtaking only: return to the right as soon as it is safe; do not hog the overtaking lane.',
      'Leaving: get into the right lane in good time, signal, never cut across lanes at the last moment. If you miss the exit, take the next one.',
      'The hard shoulder is only for emergencies, never for queueing or driving.'
    ] },
  { id: 'roadworks', ch: 'c3', title: 'Road works', ref: '§3.2, temporary signs 500-517', signs: ['w_roadworks', 't_construction', 't_speed_30', 't_left_closed'],
    points: [
      'Slow down in good time and keep well clear of the workers and the site.',
      'Orange temporary signs and yellow/orange markings take precedence over the normal ones.',
      'Oncoming traffic may pass the works on your side unless a sign says otherwise.'
    ] },
  // ------------------------------------------------------------------ chapter 4
  { id: 'heat', ch: 'c4', title: 'Heat, sun and tiredness', ref: '§4.1', rules: [],
    points: [
      'Check tyre pressure when the tyres are cold, before the journey.',
      'Keep the windscreen clean and the washer full; wear good sunglasses and do not look into the sun.',
      'After a big midday meal you may get drowsy: rest first, drive slower and take extra care.',
      'Oil and water on a hot road after a long dry spell make it slippery.',
      'Never stop on the hard shoulder because you are tired: use a service area or leave the motorway.'
    ] },
  { id: 'night', ch: 'c4', title: 'Driving at night', ref: '§4.2', rules: ['HEADLIGHTS_OFF'],
    points: [
      'Many fatal crashes happen in the dark; at 120 km/h the risk can be six times higher than in daylight.',
      'Never drive so fast that you cannot stop within the range of your lights.',
      'Switch your lights on early at dusk; switch them off late at dawn.',
      'Dip your headlights for oncoming vehicles (including cyclists) and when you follow someone. Dip early for buses and lorries.',
      'Do not use full beam in built-up areas with good street lighting; use dipped headlights in the city.',
      'Being overtaken at night: keep full beam until the other car is just beside you, then dip.',
      'Parking at night: switch off the headlights and use parking lights. In an emergency stop use hazard lights and a warning triangle.'
    ] },
  { id: 'fog-wind', ch: 'c4', title: 'Fog, wind and sandstorms', ref: '§4.3-4.4', signs: ['w_crosswind'],
    points: [
      'In fog: dipped headlights and fog lights, slow down, leave plenty of room and do not drift into the middle of the road.',
      'Use rear fog lights only when visibility is seriously reduced, and switch them off when it improves.',
      'Overtaking in fog is very dangerous. Never park on the road in fog.',
      'Strong crosswinds push light and high vehicles about: hold the wheel firmly and do not stay alongside lorries.',
      'In a strong shamal (sandstorm) pull over and stop until visibility returns; afterwards watch for sand drifts on the road.'
    ] },
  { id: 'rain', ch: 'c4', title: 'Rain, aquaplaning and floods', ref: '§4.5', rules: ['HAZARD_LIGHTS_MOVING'],
    points: [
      'Light rain on a dusty road makes it very slippery. Slow down and keep further back.',
      'Hazard lights must not be used while driving in heavy rain.',
      'Aquaplaning: the tyres ride on water and the steering goes light. Ease off the accelerator; do not brake or steer.',
      'Floods: stop and judge the depth. If it is deep, turn back. If shallow, drive through slowly in first gear on the highest part (usually the centre), then test your brakes.'
    ] },
  // ------------------------------------------------------------------ chapter 5
  { id: 'accidents-causes', ch: 'c5', title: 'Why accidents happen', ref: '§5.1-5.3', rules: ['UNSAFE_OVERTAKE', 'TAILGATING', 'SPEED_OVER_UP_TO_20'],
    points: [
      'Speeding is the main cause of more than half of all accidents in the UAE; behind it is a lack of road courtesy.',
      'Nine out of ten people killed in Abu Dhabi traffic are men; most victims are young.',
      'Head-on crashes, often from misjudged overtaking, are the worst.',
      'Junction crashes: rules ignored, signs missed, too fast, assuming others obey, trusting a green light.',
      'Rear-end crashes: following too closely and sudden stops (often taxis).',
      'Motorcycles are small, fast and easy to miss: look twice.',
      'A well-designed roundabout is the safest type of junction.'
    ] },
  { id: 'animals', ch: 'c5', title: 'Camels and other animals', ref: '§5.4', signs: ['w_camel', 'w_horses'],
    points: [
      'Camels stray onto roads, especially at dawn and dusk and where a fence ends.',
      'When you see the camel warning sign, watch the roadsides and slow down.',
      'When animals are on the road, slow right down to a crawl and pass patiently; stay behind a camel that is on the road.',
      'Warning other drivers of livestock with your hazard lights is one of the few acceptable uses while moving.',
      'Do not swerve violently for small animals.'
    ] },
  { id: 'breakdown', ch: 'c5', title: 'Breakdowns and accidents', ref: '§5.5, §5.7', rules: ['COLLISION_VEHICLE', 'COLLISION_PEDESTRIAN', 'COLLISION_OBJECT'],
    points: [
      'Breakdown: move the car out of the way, hazard lights on, get everyone out and behind the barrier, parking lights in the dark, call 999.',
      'Accident: switch on hazard lights, set up the warning triangle, have someone warn other drivers.',
      'Call 999 (police) or 998 (ambulance) and give the exact location (yellow location signs along the road).',
      'Help the injured but move them only if they are in danger (traffic, fire). Do not remove a motorcyclist\'s helmet unless essential.',
      'Leaving the scene without giving your name and number is a serious offence. Do not accept blame on the spot.',
      'Damaged a sign or traffic light? Warn others and inform the police. Hit a parked car? Leave your details and inform the police.',
      'If the accident is on the other carriageway, do not slow down to look.'
    ] },
  // ------------------------------------------------------------------ chapter 6
  { id: 'behaviour', ch: 'c6', title: 'Maturity, attitude and group pressure', ref: '§6.1-6.5', rules: ['TAILGATING'],
    points: [
      'A safe driver is not irritated by other people\'s mistakes; he adapts to them.',
      'The road is not a racetrack and your car is not a way to show who you are.',
      'Do not jump the queue: it is against the law and dangerous; you only gain seconds.',
      'Do not let passengers push you into speed, "drifting" or risky overtaking.',
      'Acknowledge your own mistakes: that is how you become a better driver.',
      'Even after the test, consider yourself a beginner who still needs experience.'
    ] },
  { id: 'fitness', ch: 'c6', title: 'Fatigue, medicine, alcohol and drugs', ref: '§6.6',
    points: [
      'Tiredness creeps up in stages: slow thoughts, slow reactions, yawning, then sleep. Take regular breaks; a short nap is the best cure.',
      'Do not drive if you are ill. Check whether your medicines (even cough medicine) make you drowsy.',
      'Never drink and drive. Any blood alcohol means losing your licence, a fine and/or prison under UAE law.',
      'Alcohol leaves the body slowly (about 2 cl of spirit per hour): after a heavy night you are not fit to drive the next morning.',
      'Driving under the influence of drugs is an offence and extremely dangerous.'
    ] },
  { id: 'distractions', ch: 'c6', title: 'Distractions and the phone', ref: '§6.7-6.8', rules: ['PHONE_USE'],
    points: [
      'Federal law: you may not use a mobile phone while driving unless you use a hands-free set. Do not read or write messages.',
      'If the phone rings, let it ring; stop safely and call back.',
      'Set up the radio, GPS and music before you drive. Do not eat, drink or smoke while driving.',
      'Children must be seated and secured and never allowed to move around the car.',
      'Penalties exist for speeding, red lights, defective brakes or exhaust, no seat belt, crossing a prohibitory line, ignoring a No Overtaking sign, stopping where it is prohibited and parking at bus stops or disabled bays.'
    ] },
  // ------------------------------------------------------------------ chapters 7-8
  { id: 'car', ch: 'c7', title: 'Know your car', ref: '§7.1-7.4',
    points: [
      'Read the driver\'s manual and have the car serviced on time; listen, look, feel and smell for faults.',
      'Warning lamps: brakes, oil pressure (red), charging, temperature, fuel, high beam (blue), handbrake, rear fog, ABS, airbag, washer fluid, seat belt.',
      'Engine overheating: stop, let it cool to about 90 °C, open the radiator cap very carefully, never pour cold water into a hot engine.',
      'Tyres: replace them at 1.6 mm tread or when they are old (date code on the sidewall); check pressure cold; change tyres in pairs.',
      'Brakes: the main brake works on all four wheels; the handbrake is mechanical. Test your brakes when you borrow a car.',
      'Economical driving: smooth throttle, use the car\'s momentum, early gear changes, no long idling.'
    ] },
  { id: 'seatbelts', ch: 'c7', title: 'Seat belts, airbags and children', ref: '§8.1', rules: ['SEATBELT', 'CHILD_SEAT'],
    points: [
      'Seat belts are the most important safety item, in the front and the back. The driver must make sure everyone wears one; a loose rear passenger can kill the person in front.',
      'Wear the belt tight and untwisted: diagonal across chest and shoulder, lap belt low on the hips.',
      'Adjust the head restraint to the top of your head to prevent whiplash.',
      'An airbag works with the seat belt. A front passenger must be at least 145 cm tall to sit in front of an airbag.',
      'UAE law: children under ten sit in the rear seat, belted or in a child seat. Never hold a child on your lap.',
      'Babies travel in an infant seat or rear-facing seat (rear-facing is safest up to about 4 years); then a booster seat or cushion up to 10-12 years.',
      'Never put a rear-facing child seat in front of an airbag.',
      'Never leave a child in a parked car: a child heats up 3-5 times faster than an adult. The Federal Penal Code (art. 350) punishes endangering a child under seven.'
    ] },
  { id: 'physics', ch: 'c7', title: 'The laws of nature', ref: '§8.2-8.3', tool: 'stopping',
    points: [
      'A moving car wants to go straight on; in a bend the tyres must hold it. Too fast, and grip is lost.',
      'Slow down before a bend and accelerate gently out of it.',
      'On a steep downhill, use a lower gear (also with an automatic) and let the engine brake, so the brakes do not overheat.',
      'Before driving an unfamiliar car, think about its tyres, brakes, transmission, shock absorbers and load.'
    ] }
];

// Road markings appendix (markings 600-634). 'draw' is the illustration key used by ui/markingsArt.js.
export const MARKINGS = [
  { book: 600, name: 'Stop line', meaning: 'A continuous line across your lane: stop here at a STOP sign or a red traffic light.', draw: 'stop' },
  { book: 601, name: 'Give way line', meaning: 'A broken line across your lane (often with a triangle): traffic on the road you are entering, or already on the roundabout, has priority. Stop here if necessary for a final look.', draw: 'giveway' },
  { book: 602, name: 'Pedestrian crossing', meaning: 'Zebra stripes: give way to pedestrians on or about to step onto the crossing.', draw: 'zebra' },
  { book: 603, name: 'Cycle track crossing', meaning: 'Marks where a cycle track crosses the road.', draw: 'cycle' },
  { book: 604, name: 'Give way ahead triangle', meaning: 'A triangle painted on the road warns of a Give Way sign and line ahead.', draw: 'triangle' },
  { book: 605, name: 'Centre line', meaning: 'Broken line (3 m dash, 9 m gap on main roads) marking the middle of a two-way road. You may cross it to overtake when it is safe.', draw: 'centre' },
  { book: 606, name: 'Lane lines', meaning: 'Broken lines dividing lanes going the same way.', draw: 'lanes' },
  { book: 607, name: 'Prohibitory line', meaning: 'A continuous line: never cross or straddle it, not even with one wheel.', draw: 'solid' },
  { book: 608, name: 'Warning line', meaning: 'Long dashes (9 m) with short gaps (3 m): a prohibitory line or hazard is coming. Cross only if you are certain the road is clear.', draw: 'warning' },
  { book: 609, name: 'Double prohibitory line', meaning: 'Two continuous lines: crossing or straddling is always prohibited.', draw: 'double' },
  { book: 610, name: 'Direction line', meaning: 'Short dashes guiding you through a junction or roundabout so you keep your lane.', draw: 'direction' },
  { book: 611, name: 'Edge line (broken)', meaning: 'Broken edge line: you may cross it briefly onto the shoulder, for example to help someone overtake.', draw: 'edge_broken' },
  { book: 612, name: 'Continuous edge line', meaning: 'Used on motorways: never straddle or cross it (except in an emergency).', draw: 'edge_solid' },
  { book: 613, name: 'Restricted area', meaning: 'Solid white or hatched area: do not drive on it.', draw: 'restricted' },
  { book: 614, name: 'Centre line + prohibitory line', meaning: 'Broken line on one side, solid on the other: visibility is restricted. Only the side with the broken line next to you may cross.', draw: 'combo_solid' },
  { book: 615, name: 'Warning line + centre line', meaning: 'Cross only if you can see the road is clear and you can cross in safety.', draw: 'combo_warning' },
  { book: 616, name: 'Warning line + prohibitory line', meaning: 'Warns of a prohibitory line or hazard ahead.', draw: 'combo_warn_solid' },
  { book: 617, name: 'Reflective studs (cat\'s eyes)', meaning: 'White studs mark lanes and the centre; flashing amber studs warn of a pedestrian crossing; at road works they show the lanes in use.', draw: 'studs' },
  { book: 618, name: 'Reserved lane line', meaning: 'Separates a bus lane. Only buses may use it at the times shown (24 h if no times).', draw: 'bus' },
  { book: 619, name: 'Cycle lane line', meaning: 'Separates a cycle lane. Do not drive or park in a cycle lane with a solid line.', draw: 'cycle_lane' },
  { book: 620, name: 'Words on the road', meaning: 'STOP, SLOW, KEEP CLEAR, U-TURN ONLY or destinations, to back up a line or sign.', draw: 'text' },
  { book: 621, name: 'Lane arrows', meaning: 'Show which lane to take for your direction. If prohibitory lines border the lane, you must follow the arrows.', draw: 'arrows' },
  { book: 626, name: 'Lane change arrow', meaning: 'Get into lane in time: your lane ends or traffic merges ahead.', draw: 'merge_arrow' },
  { book: 627, name: 'Speed reduction lines', meaning: 'Raised yellow lines across the road before humps, roundabouts or hazards: check your speed and slow down.', draw: 'speed_lines' },
  { book: 628, name: 'Temporary markings', meaning: 'Orange or yellow lines and studs at road works. They take precedence over the normal white markings.', draw: 'temporary' },
  { book: 629, name: 'Parking bays', meaning: 'Park completely inside the lines.', draw: 'bays' },
  { book: 630, name: 'Disabled parking', meaning: 'Only for holders of a disabled parking permit.', draw: 'disabled' },
  { book: 631, name: 'Parking prohibited (broken yellow kerb line)', meaning: 'No parking, for example at bus stops and junction corners.', draw: 'yellow_broken' },
  { book: 633, name: 'No stopping (continuous yellow line)', meaning: 'No stopping at all; sometimes with a zigzag or yellow cross-hatching.', draw: 'yellow_solid' },
  { book: 634, name: 'Box junction', meaning: 'Yellow criss-cross lines: do not enter unless your exit is clear. You may wait in it only to turn left when oncoming traffic stops you.', draw: 'box' }
];

// Multiple-choice questions written from the handbook chapters (and its end-of-chapter questions).
export const QUIZ = [
  { q: 'At a junction with no traffic lights, signs or road markings, who has priority?', a: ['The vehicle approaching from your LEFT', 'The vehicle approaching from your right', 'Whoever arrives first', 'The bigger vehicle'], ok: 0, ref: '§1.4.1', why: 'The left-hand rule: give way to vehicles approaching from the left. It also applies in car parks.' },
  { q: 'You come out of a petrol station onto the road. Who has priority?', a: ['All traffic already on the road', 'You, because you are turning right', 'Traffic from the left only', 'Nobody, it is first come first served'], ok: 0, ref: '§1.4.3', why: 'Exit and Entering rule: give way to all other traffic when leaving a car park, petrol station, residential area, pedestrian way, hard shoulder or off-road area.' },
  { q: 'What is the Turning rule?', a: ['When turning left, give way to oncoming traffic and pedestrians crossing your path', 'When turning right, give way to everyone', 'Turning vehicles always have priority', 'Signal for three seconds before every turn'], ok: 0, ref: '§1.4.4', why: 'Turning left you cross oncoming traffic and the pedestrians on the road you enter: give way to both.' },
  { q: 'What does the Obstruction rule say?', a: ['Never block a crossroads or a pedestrian walkway in a traffic jam', 'Do not park on a pavement', 'Obstacles on your side mean you give way', 'Do not stop on a motorway'], ok: 0, ref: '§1.4.5', why: 'In queues, wait so that the junction and pedestrian crossings stay clear.' },
  { q: 'Inside the city, a bus is pulling away from a bus stop. What should you do?', a: ['Let it go: it has priority (Bus rule)', 'Overtake it quickly', 'Sound your horn', 'Flash your headlights to stop it'], ok: 0, ref: '§1.4.6', why: 'The Bus rule gives buses leaving a stop priority inside the city.' },
  { q: 'The traffic light is green but a police officer signals you to stop. What do you do?', a: ['Stop: the police officer\'s signal comes first', 'Go: green means go', 'Slow down and go carefully', 'Sound the horn and continue'], ok: 0, ref: '§1.7', why: 'Order of precedence: police officer, then traffic lights, then signs and markings, then the rules of the road.' },
  { q: 'The traffic light is flashing amber and there is a STOP sign. What applies?', a: ['The STOP sign', 'The flashing amber light: go with care', 'The left-hand rule', 'Nothing: you may go'], ok: 0, ref: '§1.7, §1.10', why: 'Flashing amber does not control traffic, so the sign takes precedence.' },
  { q: 'What does a steady amber light mean?', a: ['Stop, unless you are so close that stopping would be unsafe', 'Speed up before it turns red', 'Get ready to go', 'The lights are out of order'], ok: 0, ref: '§1.10', why: 'Amber means stop if you can do so safely; brake smoothly.' },
  { q: 'When may you use the horn?', a: ['Only to avert danger', 'To greet friends', 'When the car in front is slow to move off', 'At any time in the day'], ok: 0, ref: '§1.9.2', why: 'The horn is only for warning of danger; not in residential areas from midnight to 6:00 am.' },
  { q: 'May you use hazard lights while driving in heavy rain?', a: ['No, it is prohibited', 'Yes, always', 'Yes, but only above 80 km/h', 'Only on motorways'], ok: 0, ref: '§1.9.2, §4.5.2', why: 'Hazard lights are for emergencies or a brief warning in a sudden jam, never as an excuse to drive on in heavy rain.' },
  { q: 'What does the three-second rule measure?', a: ['A safe following distance to the vehicle ahead', 'How long to signal before turning', 'How long to wait at a STOP sign', 'How long the amber light lasts'], ok: 0, ref: '§3.1.2.7', why: 'When the car ahead passes a fixed point, you should not reach it before you have counted three seconds.' },
  { q: 'Approaching a two-lane roundabout, you want to turn LEFT. Which lane?', a: ['The left-hand lane', 'The right-hand lane', 'Either lane', 'Whichever is free'], ok: 0, ref: '§2.2.3', why: 'To turn right use the right lane; to turn left move over into the left lane.' },
  { q: 'On a two-lane roundabout you entered in the left lane. How do you leave?', a: ['Stay in the inner lane, signal right, check right for the outer lane and leave into the left lane of the exit road', 'Move to the outer lane straight after entering', 'Leave from the inner lane without looking: the outer lane must stop', 'Stop on the roundabout and wait for a gap'], ok: 0, ref: '§2.2.3', why: 'Keep your lane inside and while exiting; when leaving from the inner lane, watch for vehicles coming up on your right.' },
  { q: 'Who has priority at a roundabout?', a: ['Vehicles already on the roundabout (coming from your left)', 'Vehicles entering from the right', 'The bigger road', 'Whoever is faster'], ok: 0, ref: '§2.2.3, sign 37', why: 'All approaching vehicles give way to those already on the roundabout.' },
  { q: 'Which indicator do you use to leave a roundabout?', a: ['Right', 'Left', 'Hazard lights', 'None'], ok: 0, ref: '§2.2.3', why: 'Always signal your intention to leave the roundabout with the right-hand indicator.' },
  { q: 'When is passing on the RIGHT allowed?', a: ['When the vehicle ahead clearly signals and positions to turn left', 'Whenever the right lane is empty', 'When the car ahead is driving at the limit', 'Never'], ok: 0, ref: '§2.4.3, §2.5', why: 'Also in congested traffic when the right lane is moving, or when overhead signs show the lanes go to different destinations.' },
  { q: 'A car ahead has stopped at a zebra crossing in the next lane. What should you do?', a: ['Slow down and stop too: someone is probably crossing', 'Overtake it carefully', 'Sound the horn', 'Flash your lights and pass'], ok: 0, ref: '§1.6.1, §5.2.7', why: 'Overtaking a vehicle that has stopped for a pedestrian is a common cause of pedestrian deaths.' },
  { q: 'How close to a junction or pedestrian crossing may you stop or wait?', a: ['Not within 15 metres', 'Not within 5 metres', 'Anywhere if your hazard lights are on', 'Not within 50 metres'], ok: 0, ref: '§2.6.2', why: 'Stopping and waiting is prohibited within 15 m of a junction, crossing or pedestrian crossing.' },
  { q: 'What is the difference between stopping, waiting and parking?', a: ['Stopping = pulling up; waiting = staying at the wheel; parking = leaving the car', 'They mean the same', 'Parking is under 5 minutes', 'Waiting is only at traffic lights'], ok: 0, ref: '§2.6.2', why: 'As soon as you pull up you have stopped; behind the wheel you are waiting; out of the car you have parked.' },
  { q: 'From which lane may you make a U-turn?', a: ['The left lane only', 'Any lane', 'The right lane', 'The hard shoulder'], ok: 0, ref: '§2.6.3', why: 'U-turns only from the left lane, giving way to all oncoming traffic.' },
  { q: 'What is the maximum speed limit on major UAE roads according to the handbook?', a: ['140 km/h (some roads 160 km/h)', '120 km/h everywhere', '180 km/h', '100 km/h'], ok: 0, ref: '§3.1.2.1', why: 'Inside cities it is usually 80 km/h and outside built-up areas usually 100 km/h; always obey the posted sign.' },
  { q: 'About how far does a car need to stop from 60 km/h on a dry road?', a: ['About 35 m', 'About 15 m', 'About 70 m', 'About 110 m'], ok: 0, ref: '§3.1.2.3', why: 'About 35 m from 60 km/h and about 110 m from 120 km/h.' },
  { q: 'If you double your speed, the braking distance becomes...', a: ['Four times as long', 'Twice as long', 'The same', 'Three times as long'], ok: 0, ref: '§8.2.1', why: 'Braking distance grows with the square of the speed.' },
  { q: 'Where should you brake for a bend?', a: ['Before the bend, then drive through it with gentle throttle', 'In the middle of the bend', 'At the exit of the bend', 'Braking is not needed with ABS'], ok: 0, ref: '§3.1.2.5', why: 'Braking in a bend makes the car unstable.' },
  { q: 'You are in a skid. What do you do first?', a: ['Release the brake and the accelerator and let the wheels grip again', 'Brake harder', 'Steer sharply the other way', 'Pull the handbrake'], ok: 0, ref: '§4.5.4', why: 'Keep off the brakes, ease off the accelerator and let the steering follow the skid without over-steering.' },
  { q: 'What is speed blindness?', a: ['Losing your sense of speed after driving fast for a while', 'Being dazzled by the sun', 'Not seeing speed signs at night', 'A defect of the speedometer'], ok: 0, ref: '§3.1.2.3', why: 'After motorway speeds, 60 km/h feels like 40. Check your speedometer.' },
  { q: 'Which of these is NOT allowed on a motorway?', a: ['Reversing', 'Overtaking on the left', 'Driving at 100 km/h', 'Using the right-hand lane'], ok: 0, ref: '§3.4.1', why: 'On a motorway you must not drive below 60 km/h, stop, park, reverse, U-turn, walk or cycle.' },
  { q: 'What is the left lane of a motorway for?', a: ['Overtaking', 'Fast cruising', 'Lorries', 'Exiting'], ok: 0, ref: '§3.4.2', why: 'After overtaking return to the right as soon as it is safe; do not hog the overtaking lane.' },
  { q: 'You missed your motorway exit. What do you do?', a: ['Carry on to the next exit', 'Stop on the hard shoulder and reverse', 'Make a U-turn through the central reservation', 'Cut across the lanes at the last moment'], ok: 0, ref: '§3.4.4', why: 'Never reverse or cut across on a motorway.' },
  { q: 'Before overtaking on a two-way road, when may you return to the right lane?', a: ['When you can see the overtaken car in your rear-view mirror', 'As soon as your front is ahead of it', 'After counting to two', 'When the oncoming car flashes its lights'], ok: 0, ref: '§3.3.3', why: 'Return only when you see the overtaken vehicle in your centre mirror, and avoid sudden swerves.' },
  { q: 'Someone is overtaking you. What should you do?', a: ['Keep right and do not speed up', 'Speed up so they cannot pass', 'Move to the centre of the road', 'Brake hard'], ok: 0, ref: '§3.3.3', why: 'Speeding up makes the overtaking longer and more dangerous.' },
  { q: 'Pulling out onto a main road with oncoming traffic at 80 km/h, roughly how far away should that traffic be?', a: ['At least about 300 m', 'About 50 m', 'About 100 m', 'It does not matter if you accelerate hard'], ok: 0, ref: '§3.3.1', why: 'At 80 km/h a car covers 22 m per second and pulling out takes 5-6 seconds.' },
  { q: 'An emergency vehicle with flashing lights is behind you. What do you do?', a: ['Slow down, pull over to the side and stop if necessary', 'Speed up to stay ahead of it', 'Keep your lane and speed', 'Brake hard in your lane'], ok: 0, ref: '§1.5.1', why: 'Always give way to emergency vehicles; blocking them is prohibited.' },
  { q: 'At night an oncoming car approaches. What do you do with your headlights?', a: ['Dip them so you do not dazzle the other driver', 'Switch to full beam', 'Switch them off', 'Flash them repeatedly'], ok: 0, ref: '§4.2.4', why: 'Dip for oncoming vehicles (including bicycles) and when you follow someone.' },
  { q: 'Is full beam allowed in a well-lit built-up area?', a: ['No', 'Yes, always', 'Only after midnight', 'Only on two-way roads'], ok: 0, ref: '§4.2.10', why: 'Use dipped headlights in built-up areas with adequate street lighting.' },
  { q: 'What should you do in a strong sandstorm (shamal) with very poor visibility?', a: ['Pull over and stop until visibility is clear', 'Drive on with hazard lights', 'Speed up to get out of it', 'Follow the car in front closely'], ok: 0, ref: '§4.4', why: 'Then watch out for sand drifts on the road when you drive off.' },
  { q: 'You see camels on the road. What do you do?', a: ['Slow down to a crawl and pass patiently; stay behind a camel on the road', 'Sound the horn to scare them', 'Drive through quickly', 'Swerve around them at speed'], ok: 0, ref: '§5.4', why: 'Animals have no sense of danger; dawn and dusk are the most dangerous times.' },
  { q: 'Which number do you call in an emergency in the UAE?', a: ['999 (police); 998 for an ambulance', '911', '112', '100'], ok: 0, ref: '§5.5, §5.7.1', why: '999 is the police / emergency number; 998 is the ambulance.' },
  { q: 'After a crash, what do you do first to warn other traffic?', a: ['Hazard lights on and set up the warning triangle', 'Move the injured into your car', 'Leave to find help', 'Argue about who is to blame'], ok: 0, ref: '§5.7.1', why: 'Further collisions can happen; warn other drivers and call 999.' },
  { q: 'Under federal law, may you hold your phone while driving?', a: ['No, only a hands-free set is allowed', 'Yes, at traffic lights', 'Yes, for short calls', 'Yes, to read messages'], ok: 0, ref: '§6.7', why: 'Do not answer calls or read messages; stop safely and call back.' },
  { q: 'Where must children under ten sit?', a: ['In the rear seat, with a seat belt or child seat', 'In the front if belted', 'On an adult\'s lap', 'Anywhere'], ok: 0, ref: '§8.1.5', why: 'UAE law requires children under ten to sit in the back. Never hold a child on your lap.' },
  { q: 'How tall must a passenger be to sit safely in front of an airbag?', a: ['At least 145 cm', 'At least 120 cm', 'At least 160 cm', 'Height does not matter'], ok: 0, ref: '§8.1.4', why: 'And they must wear a seat belt.' },
  { q: 'At what tread depth do tyres start to lose grip and need replacing?', a: ['About 1.6 mm', 'About 5 mm', 'About 0.5 mm', 'When they are bald'], ok: 0, ref: '§7.2.12', why: 'A new tyre has about 9 mm of tread; age matters too (date code on the sidewall).' },
  { q: 'Your engine overheats. What should you avoid?', a: ['Pouring cold water into the hot radiator', 'Stopping the car', 'Waiting for the engine to cool down', 'Checking the drive belt'], ok: 0, ref: '§7.2.3', why: 'Cold water in a hot engine can crack the cylinder block; open the cap very carefully.' },
  { q: 'What colour are prohibitive signs?', a: ['Round with a red border', 'Blue circles', 'Red triangles', 'Orange diamonds'], ok: 0, ref: '§1.2.1', why: 'Warning = red triangle, mandatory = blue circle, temporary = orange.' },
  { q: 'What colour are road-works (temporary) signs?', a: ['Orange', 'Blue', 'Green', 'Brown'], ok: 0, ref: '§1.2.1', why: 'Temporary signs and markings take precedence over the normal ones.' },
  { q: 'You may enter a yellow box junction when...', a: ['Your exit is clear (or you are turning left and only oncoming traffic stops you)', 'Your light is green', 'The car in front has entered', 'You are in a hurry'], ok: 0, ref: 'Marking 634', why: 'The box keeps the junction clear for crossing traffic.' },
  { q: 'What does a continuous white line between lanes mean?', a: ['Do not change lanes across it', 'Lanes merge ahead', 'Overtaking lane', 'Bus lane'], ok: 0, ref: '§2.4.1, marking 607', why: 'Crossing or straddling a prohibitory line is forbidden, even with one wheel.' }
];

// lesson that best explains a rule (for "Learn more" links from violation messages)
export function lessonForRule(ruleId) {
  return LESSONS.find((l) => (l.rules || []).includes(ruleId)) || null;
}
