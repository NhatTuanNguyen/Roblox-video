# StoryForge / Roblox-video

A reusable, local-first production engine for original vertical 3D block-character stories, inspired by the workflow taught by [Weekend Build](https://www.youtube.com/watch?v=ThZRZJluiHo).

**Request a topic, get an MP4:** tell a coding agent to use the [StoryForge skill](.agents/skills/storyforge/SKILL.md), e.g.:

> Dùng StoryForge làm video 45 giây về một thị trấn nơi đồng hồ đếm số người trong nhà. Giọng Boxy, nhạc kỳ bí.

The agent writes the original story and episode JSON. The engine does the repeatable work: rig and set creation, deterministic GSAP-eased camera and actor animation in Three.js, local Vietnamese narration, measured shot timings, music ducking, effects, captions, frame export and FFmpeg validation. This project intentionally does **not** require a paid LLM or TTS API. AI story authoring happens in the agent, not a hardcoded CLI pretending to generate arbitrary plots.

## Quick start for local development

Requirements: Node.js 22+, Python 3.10+, FFmpeg and ffprobe on PATH. Git is useful for source management.

```bash
npm ci
npm run setup-browser
python -m venv .venv
```

Activate that virtual environment and install the voice dependencies:

```bash
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
python -m pip install -r requirements-voice.txt
python scripts/import-assets.py /path/to/giong-va-nhac.zip
```

The provided bundle is **not** in this public repository. Import a copy that you are authorized to use. The importer copies only expected audio and preset files; it does not run the archive's scripts. The first local generation downloads ZeroTTS model weights (~1 GB) and a local multilingual Whisper small speech-check model (~0.5 GB). The supplied Boxy metadata controls speaking speed and EQ. No API key is required. If you use a different Python binary, set `STORYFORGE_PYTHON` to its path. A locally saved, user-approved exact voice take may be supplied as `--approved-take scene-id=path/to/take`; it must match the scene text and contain validated word timing. No approval audio is checked into this public repository.

The renderer uses Playwright-managed Chromium or an explicit `CHROMIUM_PATH`. On compatible Linux systems it can fall back to the optional packaged Chromium when the managed browser is missing. Windows/macOS use the Playwright download or your local Chrome.

```bash
npm run validate -- episodes/nguoi-thua.json
npm run preview-frames -- episodes/nguoi-thua.json
npm run render -- episodes/nguoi-thua.json --assets assets/private
```

Output: `output/nguoi-thua/nguoi-thua.mp4` is the 1080×1920 local master. `output/nguoi-thua/nguoi-thua-final.mp4` is the default delivery file: preserve the original 1080×1920 master video and original FPS, with independently encoded AAC LC copied unchanged at mux time. The lower-resolution `--compatible` option is available only if specifically requested. The user prefers original resolution; the actual stutter fix is detached-speech-fragment removal, not downscaling. For existing frame sequences that need punctuation timing, `python scripts/repair-pacing.py output/EPISODE --assets assets/private [--retake scene-id=output/verified-retake]` rebuilds audio, captions, and uses the original picture frames. For older renders, `python scripts/repair-detached-tails.py output/nguoi-thua --assets assets/private` rebuilds clean audio without changing existing picture timing; pass `--audio output/nguoi-thua/mix-clean.wav` to the delivery exporter. Re-export an existing verified master without re-rendering the visuals: `npm run export:delivery -- output/nguoi-thua/nguoi-thua.mp4`. Use `--width 1080 --full-quality` for native 1080p rendering and CRF 18, with longer render times and potentially larger files. Default settings target a chat-friendly file; verify the resulting size. `--preview` creates stills only. `--silent` is for testing without private audio, never a final narrated film.

```bash
npm run dev        # interactive visual-only demo
npm test
npm run build
```

The spoken timeline is measured from actual audio. The renderer synthesizes each complete scene with a temporary spoken continuation so the intended final syllable is not at model EOA. It cuts off the continuation only at an ASR-aligned quiet valley, requires an audible final-word duration, and checks the transcript and sentence endings with local multilingual ASR, retries incomplete or extra speech, and removes detached decoder fragments only after a verified ending followed by at least 75 ms of near-silence. It preserves the continuous final phoneme and never treats extra decoder frames as the tail pause. It also checks full stops/questions/exclamations in the ASR-aligned speech, inserts a short natural pause (220–240 ms) at a quiet acoustic valley when required, and retakes clauses rather than cutting voiced material. Only when a whole scene cannot be verified or no quiet pause boundary exists does it use shorter guarded natural sentences. The speech rate is around 1.0, and sentence breaks are 220–240 ms. Cut timing waits 380–430 ms after the last measured sound (650 ms on the final scene), without stacking individual sentence pauses. Caption timing follows aligned ASR words with interpolation for unmatched short phrases; ASR is not a substitute for listening. Running again with identical spoken content/asset fingerprints reuses the matching audio, and frame checkpoints resume an interrupted render when the visual inputs are unchanged.

## Project layout

| Path | Role |
|------|------|
| `.agents/skills/storyforge/` | Agent production workflow and guidance |
| `src/schema.ts` | Episode schema and validation |
| `src/models.ts` | Reusable beveled block rigs and animated props |
| `src/sets.ts` | Eleven reusable environments, including a battlefield |
| `src/cinematic.ts` | Optional cinematic costumes, atmosphere, lighting, energy effects, ash dissolution |
| `src/motion.ts` and `src/articulated.ts` | Opt-in deterministic layered joint animation, gait IK and timed choreography |
| `src/engine.ts` | Deterministic camera/actor animation and renderer |
| `scripts/voice.py` | Boxy speech, timestamps, local music ducking and captions |
| `scripts/render.mjs` | Preview, render, mux, verify |
| `episodes/` | Original authored story JSON, including a ten-episode mystery series |

The classic visual style remains the default for existing episodes. For a cinematic action test, use the optional scene look, combat poses, costumes, timed particle/lightning/shockwave effects, and disintegration:

```bash
npm run preview-frames -- episodes/demos/wakanda-cinematic.json
npm run render -- episodes/demos/wakanda-cinematic.json --width 1080
```

The demo is an original stylized fan recreation using code-generated models, new Vietnamese narration and the user's authorized local music. It does not use movie footage or the original soundtrack. Native 1080p capture costs more render time. The narration QA pipeline is unchanged.

Initial scope: Vietnamese Boxy narration, eleven visual sets, eighteen poses, editable props, camera tracks and portrait video. A wholly new visual scenario may require adding reusable models/actions. Other narration languages require a suitable authorized speech provider.

Audio assets, model caches, render outputs and credentials are excluded from Git. Use only audio you have permission to use; possessing the bundle does not establish redistribution or commercial rights. The video is rendered locally and never published automatically.

When a narration changes but the underlying scene visuals and cast are identical, `scripts/reuse-frames.py OLD_OUTPUT NEW_OUTPUT` can encode the new verified timeline from the original complete frame sequence rather than rendering the geometry again.

### Articulated action stories

`rig: "articulated"` is an opt-in scene setting. Use ordered `beats` to coordinate approach, guard, strike, hit reaction and fall. The engine preserves legacy scenes and the existing verified speech pipeline. The longer Wakanda example is a block-character retelling with 14 shots.

```sh
npm run preview-frames -- episodes/demos/wakanda-infinity-story.json
npm run render -- episodes/demos/wakanda-infinity-story.json --width 1080 --full-quality --workers 2
```

`--workers 2` renders independent frame ranges in separate browser instances (default 1, maximum 3); only use multiple workers on a computer with enough memory. Frame checkpoints and the full output validation still apply. See the [choreography guide](.agents/skills/storyforge/references/choreography.md).

### Remaster a previously approved episode

The horror look (`look: "horror"`) adds indoor lighting, a readable red floor display, and optional phone/CCTV overlays. Articulated scenes can use `phone-ear`, `phone-read`, `wave` and `backstep` with timed beats. `elevator-lobby` is a reusable enclosed doorway/location.

If the previous MP4 has unchanged narration/music, reuse the original AAC only after an audit of the beginning and ending of each scene; packet equality alone does not establish clean speech. Import the original local music bundle before reuse so the audit can estimate the voice residual. The timing file supplies exact scene boundaries in frames; the ASS file supplies matching subtitle timings. Episode one has a new visual remaster and matching timing/captions, without the original MP4 or any private audio in Git.

```sh
npm run render -- episodes/remasters/01-thang-may-tang-0.json --width 1080 --workers 2 --reuse-audio PATH_TO_APPROVED_V4.mp4 --timeline-file episodes/remasters/01-timeline.json --captions-file episodes/remasters/01-captions.ass
```

This path audits the mixed audio against the original local music and verifies the supplied MP4's duration, FPS and frame count against the authored timeline, renders only new visual frames, then copies the original AAC stream. Final packet hashes must match the input exactly. Caption timings for this remaster were read from the prior on-screen captions at 8 samples/sec, not newly ASR-aligned. Timing metadata describes shot bounds, not measured speech endpoints. The standard guarded speech path remains the default for new or changed narration.

For motion, author fast root travel for a true sprint. The articulated gait adapts to pace: slow movement uses walking mechanics; fast running has shorter ground contact and a brief flight phase.

### Continuous limb preview

Articulated rigs use one flexible sleeve/trouser mesh per limb; existing IK, prop grip and pose timing still drive the joints. Preview the approved character shape without generating speech or a full film:

```sh
npm run preview-frames -- episodes/demos/continuous-rig-preview.json --width 720
```

### TikTok framing (default)

StoryForge defaults to native 9:16 at 1080×1920 (`--width 1080`). The default
`--framing tiktok` computes one fixed lens expansion and offset per shot
from the authored actor motion and key signs/counters. It keeps lead actors and
story clues away from the top, bottom and right-hand social UI; it does not
resize the rig or alter world positions, speech timing or motion. The
conservative composition target in this project is x = 12–88%, y = 17.5–75.5% of
the vertical frame. Subtitles sit near y = 79% with centered symmetric margins, slightly above the approved Wakanda reference; verify against actual social overlays. Important faces and clues are centered
on the horizontal center of the full frame, rather than shifting left to avoid UI or shrinking every
actor merely to keep background or feet out of UI regions.
This is a project-specific preview target, not a guarantee for every TikTok
device, caption or UI variant. Render a contact sheet on representative scenes
and review against simulated UI before batch export. Use
`--framing original` only to preserve an explicitly approved earlier composition.
The subtitle layout is applied after audio verification, so caption timestamps
and the approved audio remain unchanged.
