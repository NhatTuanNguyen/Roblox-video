import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseEpisode} from '../src/schema.ts';
import {legIK,gaitFoot,gaitProfile,motionSample,shortestYaw,CONTACT_PHASE} from '../src/motion.ts';
const demo=()=>JSON.parse(readFileSync('episodes/demos/wakanda-infinity-story.json','utf8'));
test('story uses articulated choreography, and all contact targets resolve',()=>{const e=parseEpisode(demo());assert.equal(e.scenes.length,14);assert.ok(e.scenes.every(s=>s.rig==='articulated'));assert.ok(e.scenes.some(s=>s.actors.some(a=>a.beats?.some(k=>k.target))));});
test('beats require increasing times, 0 and 1 endpoints and an existing target',()=>{let e=demo();e.scenes[0].actors[0].beats[0].at=.1;assert.throws(()=>parseEpisode(e));e=demo();e.scenes[3].actors[0].beats[2].target='nonexistent';assert.throws(()=>parseEpisode(e));e=demo();e.scenes[0].rig='classic';assert.throws(()=>parseEpisode(e));});
test('two-bone IK reaches a planted ankle without stretching',()=>{for(const [y,z] of [[-.72,.25],[-.62,-.25],[-.77,0]]){const {hip,knee,ankle}=legIK(y,z);assert.ok(Math.abs(-.43*Math.cos(hip)-.4*Math.cos(hip+knee)-y)<1e-6);assert.ok(Math.abs(-.43*Math.sin(hip)-.4*Math.sin(hip+knee)-z)<1e-6);assert.ok(Math.abs(hip+knee+ankle)<1e-8);}});
test('gait stance cancels linear root displacement and swing returns smoothly',()=>{const a=gaitFoot(.1,1,.2),b=gaitFoot(.2,1,.2);assert.ok(Math.abs(a.z-b.z-.2)<1e-9);assert.equal(a.lift,0);assert.equal(gaitFoot(.5,1,.2).lift,0);assert.ok(gaitFoot(.75,1,.2).lift>.19);assert.ok(Math.abs(gaitFoot(.999999,1,.2).z-gaitFoot(0,1,.2).z)<1e-5);});
test('motion samples preserve endpoints, reverse yaw shortest path, continued falls and contact phase',()=>{const e=parseEpisode(demo()),enemy=e.scenes[3].actors[1],cap=e.scenes[3].actors[0];assert.deepEqual(motionSample(cap,0,5).position,cap.beats![0].position);assert.deepEqual(motionSample(cap,1,5).position,cap.beats!.at(-1)!.position);assert.ok(motionSample(enemy,.91,5).phase>.6);assert.ok(motionSample(enemy,.91,5).phase>motionSample(enemy,.89,5).phase);const impact=motionSample(cap,.4+(.61-.4)*CONTACT_PHASE,5);assert.equal(impact.pose,'strike');assert.equal(impact.target,'enemy');assert.ok(Math.abs(impact.phase-CONTACT_PHASE)<1e-9);assert.ok(Math.abs(shortestYaw(3,-3,.5)-Math.PI)<1e-8);});
test('gait phase follows traveled distance rather than frame order or clock speed',()=>{const a=parseEpisode(demo()).scenes[2].actors[0];const m=motionSample(a,.4,5),n=motionSample(a,.5,5);assert.ok(n.distance!>m.distance!);assert.equal(m.pace,n.pace);const stride=.4,p=m.distance!/(stride*2),q=n.distance!/(stride*2);assert.ok(q>p);assert.deepEqual(m,motionSample(a,.4,5));});

test('the episode-one remaster retains every narration and uses the articulated horror rig',()=>{
 const original=parseEpisode(JSON.parse(readFileSync('episodes/batch/01-thang-may-tang-0.json','utf8'))),remaster=parseEpisode(JSON.parse(readFileSync('episodes/remasters/01-thang-may-tang-0.json','utf8')));
 assert.deepEqual(remaster.scenes.map(s=>[s.id,s.narration]),original.scenes.map(s=>[s.id,s.narration]));
 assert.ok(remaster.scenes.every(s=>s.look==='horror'&&s.rig==='articulated'));
 assert.ok(remaster.scenes.some(s=>s.screen?.kind==='cctv'&&s.screen.labelAfter));
 assert.ok(remaster.scenes.some(s=>s.actors.some(a=>a.beats?.some(b=>b.pose==='backstep'))));
 const t=JSON.parse(readFileSync('episodes/remasters/01-timeline.json','utf8'));assert.equal(t.reduce((n:number,s:{frames:number})=>n+s.frames,0),1267);
 assert.equal(t.at(-1).end,1267/24);
});
test('invalid overlay interval and missing floor label are rejected',()=>{
 const e=JSON.parse(readFileSync('episodes/remasters/01-thang-may-tang-0.json','utf8'));e.scenes[1].screen.until=0;assert.throws(()=>parseEpisode(e));
 e.scenes[1].screen.until=.49;delete e.scenes[0].props[1].text;assert.throws(()=>parseEpisode(e));
});

test('slow root motion uses walking mechanics and fast run has a flight phase',()=>{const slow=gaitProfile(true,.65),fast=gaitProfile(true,2.5);assert.equal(slow.effort,0);assert.equal(slow.duty,.5);assert.ok(fast.effort>.99&&fast.duty<.5);const a=gaitFoot(.44,fast.stride,fast.lift,fast.duty),b=gaitFoot(.94,fast.stride,fast.lift,fast.duty);assert.ok(a.lift>0&&b.lift>0);});
test('Nam sprints toward the exit instead of running at walking pace',()=>{const ep=parseEpisode(JSON.parse(readFileSync('episodes/remasters/01-thang-may-tang-0.json','utf8'))),a=ep.scenes[1].actors[0];const m=motionSample(a,.6,131/24);assert.equal(m.pose,'run');assert.ok(m.speed>2);assert.ok(m.pace!>1.65);assert.ok(a.visibleUntil<1);});
