import fs from 'node:fs';import {parseEpisode} from '../src/schema.ts';
const file=process.argv[2]??'episodes/nguoi-thua.json';
try{const ep=parseEpisode(JSON.parse(fs.readFileSync(file,'utf8')));console.log(`Valid: ${ep.title}, ${ep.scenes.length} scenes`)}catch(e){console.error(e);process.exitCode=1}
