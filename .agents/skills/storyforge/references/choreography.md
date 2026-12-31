# Grounded action choreography

Use `look: "cinematic"`, `rig: "articulated"` for action where body mechanics matter. This uses modeled elbows, knees, ankles, torso pivot, prop attachment, two-bone leg IK, root-distance gait and deterministic motion. It is stylized procedural animation, not motion capture, physics simulation or photorealistic CGI.

## Author motion in beats

Each actor can have `beats`, ordered strictly from `at: 0` to `at: 1` (fractions of actual spoken scene duration). A beat's pose/target/ease applies until the next beat; the next position and yaw are the destination. Use `ease: "linear"` for traveling gait, `"out"` for recoil, `"smooth"` for controlled changes. Angles are radians, +Z forward. `from` still provides the actor's initial transform/scale. Do not assign beats on a classic rig.

```json
{
  "id": "fighter", "character": "hero", "from": {"position": [-2, 0, 0], "yaw": 1.57},
  "held": "shield", "beats": [
    {"at": 0, "position": [-2, 0, 0], "yaw": 1.57, "pose": "charge", "ease": "linear"},
    {"at": 0.25, "position": [-0.7, 0, 0], "yaw": 1.57, "pose": "strike", "target": "opponent"},
    {"at": 0.65, "position": [-0.5, 0, 0], "yaw": 1.57, "pose": "guard"},
    {"at": 1, "position": [-0.5, 0, 0], "yaw": 1.57, "pose": "guard"}
  ]
}
```

The strike contact phase is 0.48 of the strike interval: in the example, impact is at `0.25 + (0.65 - 0.25)*0.48 = 0.442`. Put opponent `stagger` and impact SFX/FX at that beat. Have the victim react *after* contact, then settle in `fall` or `kneel`. Adjacent identical pose beats do not restart the pose. `target` aims the arm at the target's chest surface within its physical reach; author appropriate distance and yaw instead of depending on pose aiming alone. The code does not test or resolve physical collisions. Keep large props out of faces.

- Let runners actually travel; gait follows root distance, and knees flex with the swing foot. Avoid using `run` without root motion.
- A fast action needs a visible preparation and recovery. Use several angles in long action scenes, not constant zoom or flashing lights. Keep both fighters, their bodies and contact inside the portrait frame. Preview exact contact times, not only a random midshot. Do not replace a clear action with an opaque effect.
- Plan the story before animating. A 60–90s retelling can establish motivation, introduce who/what is at stake, show consequences and resolve the conflict. Short natural sentences make speech verification more robust.
- Use `episodes/demos/wakanda-infinity-story.json` as a complete 14-shot example. New stories can reuse these motion primitives, not the same scene layout.

## Beyond the current procedural rig

When convincing body mechanics require more complexity than these poses permit, consider an articulated skinned GLTF rig, original or properly licensed animation clips, a shared skeleton and clip retargeting, with feet/root motion preserved. Check license and test one representative running, hitting and recovery sequence before changing the whole engine. Prefer a reusable library of motions over hardcoding each story. Avoid claiming cinematic character realism until actual frame sequences have been inspected.
