# Episode format

The actual schema is `src/schema.ts`; load the existing `episodes/nguoi-thua.json` as a runnable example. Edit episode data first; do not fork the renderer.

- `title`, safe lowercase `slug`, `language: "vi"`, `music` (vui, dien-anh, ky-bi and -2 variants, or none), `targetSeconds`, `fps: 24|30`.
- `characters`: an ID-to-character map. Customize skin/shirt/pants/hair hex colors, style (hoodie, shirt, uniform, coat), accessory (none, cap, scarf, glasses), scale. Optional costume: shield-hero, thunder-hero, gauntlet-villain, raider, panther-hero, vision-hero, witch-hero.
- `scenes`: ordered narration and camera compositions. Each scene's narration is spoken; keep directions and character instructions out of that field. Optional `voiceSeedOffsets` can retake specific sentences with a different deterministic voice seed; use only for a verified speech correction. Optional captions are for storyboard/preview; production captions are generated from the spoken sentence and measured duration.
- Scene set: town, house, bedroom, hallway, classroom, factory, forest, studio, station, train, battlefield, citadel, elevator-lobby. Lighting: day, sunset, night, suspense.
- Coordinates are Three.js world units: Y is up, +Z the front of a standard house or bedroom, yaw in radians. Actor position is its feet. Actor `from` / optional `to` include position, yaw, scale. Camera `from` / `to` include position, lookAt, fov. Use camera moves motivated by what changes on screen.
- Actor pose: idle, walk, run, point, gasp, wave, reach, hug, sneak, crouch, sit, charge, strike, block, leap, summon, snap, fall, stagger, land, kneel, guard, phone-ear, phone-read, backstep. Expression: neutral, happy, worried, shocked, angry, sad, smirk. Optional poseAfter/expressionAfter/changeAt switch an action; optional visibleFrom/visibleUntil and motionFrom/motionUntil use fractions 0..1 of scene time. Held props: none, phone, note, flashlight, shield, axe, gauntlet. Optional `dissolveFrom` starts a particle/disintegration reveal and ends at `visibleUntil`. Both normalized fractions must be ordered. For more complex action, use scene `rig: "articulated"` and actor `beats`; see [choreography](choreography.md). A gauntlet actor may specify `stones: 0..6` to show acquisition over multiple shots.
- Props: sign, counter, door, elevator (sliding panels), bed, closet, window, bench, desk, lamp, mirror, phone, cage, lever, crate, note, floor-display. Supply id, position, optional scale/yaw/color/text/textAfter. Actions: none, open, close, appear, pulse, switch; changeAt fraction. Mirror is a stylized static prop, not a realtime reflection; for a reflection plot, extend the engine or stage a separate shot.
- Sound effects: knock, beep, door, impact, whoosh, footstep, chime with a scene time fraction. Visual effect: none, blackout, flash. Opt-in `look: "cinematic"` adds sky, directional/rim lighting, atmospheric particles, vignette, title and animated captions. `fx` entries contain `kind` (lightning, shockwave, sparks, portal, dust, energy), position, normalized at/duration, hex color and scale; they drive deterministic 3D effects and impact camera shake. Avoid effects extending beyond the end of the shot. `look: "horror"` adds indoor cool/red lighting and a vignette. Optional `screen` has `kind: "phone"|"cctv"`, `label`, `text`, `at`/`until`, `labelAfter`/`changeAt` and optional `glitchAt`; the overlay is composited in the portrait frame, not a physical sign.

Example scene:

```json
{
  "id":"reveal",
  "set":"house","lighting":"night",
  "narration":"Cánh cửa mở ra. Người đứng đó giống hệt tôi!",
  "camera":{"from":{"position":[1.6,3,8],"lookAt":[0,1.5,0],"fov":50}},
  "actors":[
    {"id":"me","character":"nam","from":{"position":[1,0,2]},"pose":"gasp","expression":"shocked"},
    {"id":"double","character":"nam","from":{"position":[-0.9,0,-0.3]},"pose":"wave","expression":"smirk","visibleFrom":0.45}
  ],
  "props":[{"id":"door","kind":"door","position":[-0.97,0,0.1],"action":"open","changeAt":0.3}],
  "sfx":[{"kind":"door","at":0.3}]
}
```

Validate the full episode with the CLI. Use distinct scene and entity IDs; only refer to defined characters. No executable JavaScript or shell snippets in JSON.
