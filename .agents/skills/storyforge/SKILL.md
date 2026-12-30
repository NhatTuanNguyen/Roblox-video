---
name: storyforge
description: Create original vertical 3D block-character story videos from a short topic or script using the Roblox-video repository, the Boxy Vietnamese voice and authorized local music. Use for StoryForge, strange-rule-town stories, Roblox-style mystery, comedy and plot twists; not for unrelated web apps or editing an existing video.
---

# Produce a StoryForge video

Treat a one-sentence topic as a complete production request. The repository is a reusable engine, not a collection of hardcoded episode renderers.

1. Establish the topic, language, target duration and mood from the request. Default to Vietnamese Boxy narration, 45 seconds, vertical 9:16, 30 FPS. Use a supplied exact script as given. Otherwise write an original story with a concrete rule or problem in the first breath, visual proof, escalating conflict, planted clue and an earned reveal. Use conversational Vietnamese and short sentences. Avoid a generic scary intro, a long title, a predictable jump scare or a copied story. The audience should understand the rule without explanation beyond the first few seconds.
2. If the user asked to approve the script, stop after showing the draft. Otherwise continue without waiting. Store the story as an episode JSON in `episodes/` following [episode format](references/episode-format.md); reuse rigs, sets, poses, props and cameras. Add an original reusable model or action only when this story genuinely needs one.
3. Use `npm ci` and the prerequisites from the repository README if this is a fresh checkout. Import only the user's authorized local audio pack with `python scripts/import-assets.py PATH_TO_ZIP`; this keeps voice latents and music outside Git. If access is missing, retrieve the user's saved attachment when authorized. If unavailable, ask for it instead of inventing access or downloading third-party recordings. Do not publish the source audio pack, use paid services, install unrelated configuration or upload a film publicly without separate authorization.
4. Run `npm run validate -- episodes/EPISODE.json`, then `npm run preview-frames -- episodes/EPISODE.json`. Inspect the first, middle and last frames of each scene. Correct camera framing, occlusion, character consistency, visible cause/effect and readable captions. Make motion advance the story rather than simply zooming a static image. Shorter shots are better than a scene that does not change.
5. Run `npm run render -- episodes/EPISODE.json --assets assets/private`. This generates speech per sentence with the Boxy preset, uses the measured voice duration to build shot boundaries, mixes authorized music and sound effects, renders deterministic Three.js frames, adds Vietnamese captions and verifies H.264/AAC MP4. If actual length differs materially from the target, shorten or revise narration and rerender rather than cutting words. Preview mode is not a finished video.
6. Follow [quality checks](references/quality.md). Deliver the verified MP4 in the requesting conversation; normally only the video and a short caption. Keep code and source assets in their appropriate locations. Never claim to have listened to a voice or verified subjective naturalness unless actually evaluated.

A typical request: "Dùng StoryForge làm phim bí ẩn 45 giây về cây ATM trả lời câu hỏi, giọng Boxy, nhạc kỳ bí." The person should not need to write JSON or run commands.
