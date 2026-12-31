import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parseEpisode,splitCaption} from '../src/schema.ts';
const sample=()=>JSON.parse(readFileSync('episodes/nguoi-thua.json','utf8'));
test('sample is valid',()=>{const e=parseEpisode(sample());assert.ok(e.scenes.length>=8);assert.equal(e.language,'vi')});
test('rejects unknown cast and duplicate ids',()=>{let e=sample();e.scenes[0].actors[0].character='missing';assert.throws(()=>parseEpisode(e));e=sample();e.scenes[1].id=e.scenes[0].id;assert.throws(()=>parseEpisode(e))});
test('rejects unsafe slug and time intervals',()=>{let e=sample();e.slug='../oops';assert.throws(()=>parseEpisode(e));e=sample();e.scenes[0].actors[0].motionFrom=.9;e.scenes[0].actors[0].motionUntil=.2;assert.throws(()=>parseEpisode(e));});
test('caption splitting preserves the script',()=>{const t='Bạn có thấy chuyện rất lạ không? Tôi không thể tin nổi.';const x=splitCaption(t);assert.equal(x.join(' '),t);assert.ok(x.every(s=>s.split(' ').length<=6))});
test('a second story can use different sets and actions',()=>{const ep=parseEpisode(JSON.parse(readFileSync('tests/fixtures/second-story.json','utf8')));assert.deepEqual(ep.scenes.map(s=>s.set),['town','factory']);assert.equal(ep.scenes[1].props[0].action,'switch')});

test('ten mystery episodes validate and have unique slugs',()=>{const names=readdirSync('episodes/batch').filter(n=>n.endsWith('.json'));assert.equal(names.length,10);const episodes=names.map(n=>parseEpisode(JSON.parse(readFileSync('episodes/batch/'+n,'utf8'))));assert.equal(new Set(episodes.map(ep=>ep.slug)).size,10);assert.ok(episodes.some(ep=>ep.scenes.some(s=>s.props.some(p=>p.kind==='elevator'))));assert.ok(episodes.some(ep=>ep.scenes.some(s=>s.set==='station')));});

test('cinematic combat scenes accept costumes, timed FX and dissolution',()=>{
 const ep=parseEpisode(JSON.parse(readFileSync('episodes/demos/wakanda-cinematic.json','utf8')));
 assert.ok(ep.scenes.every(s=>s.look==='cinematic'&&s.set==='battlefield'));
 assert.ok(ep.scenes.some(s=>s.fx.some(f=>f.kind==='lightning')));
 assert.ok(ep.scenes.some(s=>s.actors.some(a=>a.dissolveFrom!==undefined)));
 assert.equal(parseEpisode(sample()).scenes[0].look,'classic');
});
test('cinematic timing guards reject invalid dissolve and effect duration',()=>{
 let ep=JSON.parse(readFileSync('episodes/demos/wakanda-cinematic.json','utf8'));
 ep.scenes[0].actors[0].dissolveFrom=.95;ep.scenes[0].actors[0].visibleUntil=.5;assert.throws(()=>parseEpisode(ep));
 ep=JSON.parse(readFileSync('episodes/demos/wakanda-cinematic.json','utf8'));ep.scenes[0].fx[0].duration=0;assert.throws(()=>parseEpisode(ep));
});
