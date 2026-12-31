import test from "node:test";
import assert from "node:assert/strict";
import {parseEpisode} from "../src/schema.ts";
import {portraitFraming,widenFov,TIKTOK_SAFE} from "../src/framing.ts";
import {tiktokCaptionLayout} from "../scripts/caption-layout.ts";
const episode=(z:number)=>parseEpisode({
 title:"Framing",slug:"framing",targetSeconds:20,characters:{a:{name:"A"}},
 scenes:["shot","second"].map(id=>({id,set:"bedroom",narration:"Test.",camera:{from:{position:[0,1.55,z],lookAt:[0,1.55,0],fov:48}},actors:[{id:"a",character:"a",from:{position:[0,0,0]}}]})),
});
test("portrait framing expands a close shot without altering wide shots",()=>{
 const close=episode(4),wide=episode(12);
 const a=portraitFraming(close.scenes[0],close.characters,3);
 const b=portraitFraming(wide.scenes[0],wide.characters,3);
 assert.ok(a.factor>1.15);assert.equal(b.factor,1);
 assert.ok(widenFov(48,a.factor)>48);assert.ok(Math.abs(widenFov(48,1)-48)<1e-8);
 assert.ok(Number.isFinite(a.offsetX)&&Number.isFinite(a.offsetY));
 assert.ok(Math.abs(a.offsetX)<1e-8&&a.offsetY>0,"centered actors stay horizontally centered and move up only");
 assert.deepEqual(a,portraitFraming(close.scenes[0],close.characters,3));
 assert.equal(TIKTOK_SAFE.right,.82);assert.equal(TIKTOK_SAFE.left+TIKTOK_SAFE.right,1);
});
test("TikTok styling preserves absolute ASS timings and text",()=>{
 const old="Style: Main,Noto Sans,69,&H00FFFFFF,&H00FFFFFF,&H00161521,&H90000000,-1,0,0,0,100,100,0,0,1,7,3,2,85,85,328,1\nDialogue: 0,0:00:01.12,0:00:02.85,Main,,0,0,0,,hello\n";
 const changed=tiktokCaptionLayout(old);
 assert.match(changed,/Main,Noto Sans,64,/);assert.match(changed,/,2,216,216,672,1/);
 assert.equal(changed.split("\n")[1],old.split("\n")[1]);
 assert.equal(tiktokCaptionLayout(changed),changed);
});
