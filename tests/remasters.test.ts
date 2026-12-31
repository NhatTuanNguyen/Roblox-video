import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {parseEpisode} from '../src/schema.ts';

test('remaining ten remasters preserve the exact audio script and scene identities',()=>{
 const originals=['episodes/nguoi-thua.json',...fs.readdirSync('episodes/batch').filter(f=>/^(0[2-9]|10)-.*\.json$/.test(f)).map(f=>path.join('episodes/batch',f))];
 assert.equal(originals.length,10);
 for(const source of originals){
  const old= parseEpisode(JSON.parse(fs.readFileSync(source,'utf8')));
  const revised=parseEpisode(JSON.parse(fs.readFileSync(path.join('episodes/remasters',path.basename(source)),'utf8')));
  assert.equal(revised.fps,old.fps);
  assert.equal(revised.music,old.music);
  assert.deepEqual(revised.scenes.map(s=>({id:s.id,narration:s.narration,sfx:s.sfx,voiceSeedOffsets:s.voiceSeedOffsets})),old.scenes.map(s=>({id:s.id,narration:s.narration,sfx:s.sfx,voiceSeedOffsets:s.voiceSeedOffsets})));
  assert.ok(revised.scenes.every(s=>s.look==='horror'));
  assert.ok(revised.scenes.filter(s=>s.rig==='articulated').length>=revised.scenes.length-1);
 }
});
