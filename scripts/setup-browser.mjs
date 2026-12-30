import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const env={...process.env,PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH??path.join(root,'.storyforge','browsers')};
const r=spawnSync(process.execPath,[path.join(root,'node_modules','playwright','cli.js'),'install','chromium'],{env,stdio:'inherit',cwd:root});process.exit(r.status??1);
